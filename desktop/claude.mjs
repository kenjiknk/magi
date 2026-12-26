import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { createInterface } from 'node:readline'

// The CLI has no command that lists models. These names always point to the latest of each family.
const aliases = ['haiku', 'sonnet', 'opus', 'fable']
const efforts = ['low', 'medium', 'high', 'xhigh', 'max']
export const isClaudeModel = (model) =>
  typeof model === 'string' && /^[a-z0-9][a-z0-9.[\]-]{0,79}$/i.test(model)

// Its installer uses a folder that desktop launchers often leave out of the path.
const env = () => ({
  ...process.env,
  PATH: [process.env.PATH, join(homedir(), '.local/bin')].filter(Boolean).join(delimiter),
})
const missing = 'Claude CLI was not found. Install Claude Code and sign in with it.'

export function claudeModels(launch = spawn) {
  return new Promise((resolve, reject) => {
    const child = launch('claude', ['--version'], { env: env(), stdio: 'ignore', timeout: 10000 })
    child.on('error', () => reject(Error(missing)))
    child.on('close', (code) =>
      code === 0 ? resolve(aliases.map((id) => ({ id, efforts }))) : reject(Error(missing)),
    )
  })
}

// One answer from the signed-in CLI, without its tools, saved sessions or the operator's own setup.
export async function runClaude({
  model,
  effort = 'low',
  system,
  input,
  schema,
  signal,
  onText,
  launch = spawn,
}) {
  if (!isClaudeModel(model)) throw Error('Enter a valid Claude CLI model name.')
  signal.throwIfAborted()
  const folder = await mkdtemp(join(tmpdir(), 'magi-claude-'))
  const args = [
    '--print',
    '--model',
    model,
    '--safe-mode',
    '--restricted',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--no-session-persistence',
    '--tools',
    '',
    '--effort',
    effort,
    '--system-prompt',
    system,
    '--json-schema',
    JSON.stringify(schema),
    '--output-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
  ]
  try {
    const child = launch('claude', args, {
      cwd: folder,
      env: env(),
      signal,
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    const closed = new Promise((resolve, reject) => {
      child.on('error', reject)
      child.on('close', resolve)
    })
    // Handled below. This keeps an early failure from being reported as unhandled.
    closed.catch(() => {})
    child.stdin.on('error', () => {
      // An early exit is reported when the process closes.
    })
    child.stdin.end(input)
    let answer
    let raw = ''
    for await (const line of createInterface({ input: child.stdout })) {
      let message
      try {
        message = JSON.parse(line)
      } catch {
        continue
      }
      if (message.type === 'result' && !message.is_error) answer = message.structured_output
      const event = message.type === 'stream_event' ? message.event : undefined
      if (event?.type === 'content_block_start') raw = ''
      if (event?.delta?.type === 'input_json_delta') {
        raw += event.delta.partial_json
        onText?.(raw)
      }
    }
    await closed
    if (!answer) throw Error('No answer')
    return JSON.stringify(answer)
  } catch (error) {
    signal.throwIfAborted()
    if (error.code === 'ENOENT') throw Error(missing)
    throw Error('Claude CLI did not return a report. Check its login, model access and usage limits.')
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}
