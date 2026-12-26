import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { createInterface } from 'node:readline'

const levels = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max']
const exec = promisify(execFile)
const modelId = /^[a-z0-9][a-z0-9.-]{0,79}$/i
export const isCodexModel = (model) => typeof model === 'string' && modelId.test(model)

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
    const args = [
      'exec',
      '--ignore-user-config',
      '--ephemeral',
      '--sandbox',
      'read-only',
      '--skip-git-repo-check',
      '--no-subagents',
      '--disable',
      'shell_tool',
      '--disable',
      'plugins',
      '--disable',
      'multi_agent_v2',
      '--disable',
      'request_permissions_tool',
      '-c',
      'approval_policy="never"',
      '-c',
      'mcp_servers={}',
      '-c',
      'web_search="disabled"',
      '-c',
      'model_reasoning_effort=' + JSON.stringify(effort),
      '-c',
      'developer_instructions=' + JSON.stringify(system),
      '--model',
      model,
      '--cd',
      sandboxDir,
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
      cwd: sandboxDir,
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
