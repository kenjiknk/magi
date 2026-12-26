import { execFile } from 'node:child_process'
import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { createInterface } from 'node:readline'

const levels = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max']
const exec = promisify(execFile)
const modelId = /^[a-z0-9][a-z0-9.-]{0,79}$/i
export const isCodexModel = (model) => typeof model === 'string' && modelId.test(model)

// Everything that could act outside a vote. `apps` alone reaches every service connected to the
// account, such as Jira, and an attached text could ask for them.
const tools = [
  'apps',
  'shell_tool',
  'unified_exec',
  'view_image',
  'plugins',
  'remote_plugin',
  'multi_agent',
  'multi_agent_v2',
  'request_permissions_tool',
  'image_generation',
  'browser_use',
  'browser_use_external',
  'computer_use',
  'in_app_browser',
  'in_app_local_automation',
  'goals',
  'hooks',
  'memories',
  'tool_suggest',
  'sleep_tool',
]
// Codex refuses to start with a name it does not know, and the names differ between versions.
export function lockdown(features) {
  const known = new Set(features.split('\n').map((line) => line.trim().split(/\s+/)[0]))
  if (!known.has('shell_tool')) throw Error('Unexpected feature list')
  return tools.filter((name) => known.has(name)).flatMap((name) => ['--disable', name])
}

// A home of its own keeps the operator's AGENTS.md and skills out of a vote. The login is linked and
// not copied, so that a renewed one, and the lock that guards it, still reach the real home.
export async function privateHome(folder, home = process.env.CODEX_HOME || join(homedir(), '.codex')) {
  try {
    await access(join(home, 'auth.json'))
  } catch {
    // The login is in the keyring, which only the real home can find.
    return home
  }
  await mkdir(folder)
  for (const name of ['auth.json', 'auth.lock']) await symlink(join(home, name), join(folder, name))
  return folder
}

export async function codexModels() {
  try {
    const { stdout } = await exec('codex', ['debug', 'models', '--bundled'], {
      timeout: 10000,
      maxBuffer: 2_000_000,
    })
    const catalog = JSON.parse(stdout)
    return catalog.models
      .filter((row) => row.visibility === 'list' && isCodexModel(row.slug))
      .map((row) => ({
        id: row.slug,
        // The other levels hand work to more agents, which a vote does not allow.
        efforts: (row.supported_reasoning_levels ?? [])
          .map((level) => level.effort)
          .filter((effort) => levels.includes(effort)),
      }))
  } catch {
    throw Error('The Codex CLI model catalog could not be loaded. Check that Codex CLI is installed.')
  }
}

export async function runCodex({ model, effort = 'low', system, input, schema, signal, onText }) {
  if (!isCodexModel(model)) throw Error('Enter a valid Codex CLI model ID.')
  const sandboxDir = await mkdtemp(join(tmpdir(), 'magi-codex-'))
  try {
    const outputSchema = join(sandboxDir, 'report.schema.json')
    const reportFile = join(sandboxDir, 'report.json')
    await writeFile(outputSchema, JSON.stringify(schema), { mode: 0o600 })
    const work = join(sandboxDir, 'work')
    await mkdir(work)
    const env = { ...process.env, CODEX_HOME: await privateHome(join(sandboxDir, 'home')) }
    const features = await exec('codex', ['features', 'list'], { env, signal, timeout: 10000 })
    const args = [
      'exec',
      '--ignore-user-config',
      '--ephemeral',
      '--sandbox',
      'read-only',
      '--skip-git-repo-check',
      '--no-subagents',
      ...lockdown(features.stdout),
      '-c',
      'approval_policy="never"',
      '-c',
      'mcp_servers={}',
      '-c',
      'skills.include_instructions=false',
      '-c',
      'web_search="disabled"',
      '-c',
      'model_reasoning_effort=' + JSON.stringify(effort),
      '-c',
      'developer_instructions=' + JSON.stringify(system),
      '--model',
      model,
      '--cd',
      work,
      '--output-schema',
      outputSchema,
      '--output-last-message',
      reportFile,
      '--color',
      'never',
      ...(onText ? ['--json'] : []),
      '-',
    ]
    const subprocess = exec('codex', args, {
      cwd: work,
      env,
      signal,
      maxBuffer: 262144,
    })
    subprocess.child.stdin.on('error', () => {
      // The child result reports early exits, including a missing CLI.
    })
    if (onText) {
      const output = createInterface({ input: subprocess.child.stdout })
      output.on('line', (line) => {
        try {
          const event = JSON.parse(line)
          if (
            event.type === 'item.completed' &&
            event.item?.type === 'agent_message' &&
            typeof event.item.text === 'string'
          )
            onText(event.item.text)
        } catch {
          // Ignore non-JSON event lines.
        }
      })
    }
    subprocess.child.stdin.end(input)
    await subprocess
    return await readFile(reportFile, 'utf8')
  } catch (error) {
    signal.throwIfAborted()
    if (error.code === 'ENOENT') throw Error('Codex CLI or its response file is unavailable.')
    throw Error(
      'Codex CLI did not return a report. Check the Codex login, model access and usage limits.',
    )
  } finally {
    await rm(sandboxDir, { recursive: true, force: true })
  }
}
