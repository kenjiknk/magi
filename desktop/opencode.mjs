import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { rmSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { createInterface } from 'node:readline'

export const isOpencodeModel = (model) =>
  typeof model === 'string' && /^[a-z0-9][\w.-]{0,60}\/[\w.:/@+-]{1,120}$/i.test(model)

const missing = 'OpenCode was not found. Install it and connect an account with it.'
const deny = [{ action: '*', resource: '*', effect: 'deny' }]

// Every tool is refused, and the operator's own instructions, plugins and servers are left out.
// The accounts connected in OpenCode still work, because it keeps them in its database.
function env(folder, system) {
  const config = {
    update: 'disable',
    share: 'disabled',
    permissions: deny,
    default_agent: 'magi',
    agents: { magi: { mode: 'primary', system, permissions: deny } },
  }
  return {
    ...process.env,
    OPENCODE_CONFIG: undefined,
    PATH: [process.env.PATH, join(homedir(), '.opencode/bin'), join(homedir(), '.local/bin')]
      .filter(Boolean)
      .join(delimiter),
    OPENCODE_CONFIG_DIR: folder,
    OPENCODE_CONFIG_CONTENT: JSON.stringify(config),
    OPENCODE_CONFIG_PROJECT_DISABLE: '1',
    OPENCODE_DISABLE_CLAUDE_CODE: '1',
    OPENCODE_DISABLE_AUTOUPDATE: '1',
  }
}

async function inFolder(action) {
  const folder = await mkdtemp(join(tmpdir(), 'magi-opencode-'))
  const running = new Set()
  // Closing the window in the middle must leave neither a process nor the folder behind.
  const quit = () => {
    for (const child of running) child.kill()
    rmSync(folder, { recursive: true, force: true })
  }
  process.once('exit', quit)
  const watch = (child) => {
    running.add(child)
    const ended = () => running.delete(child)
    child.on('error', ended)
    child.on('close', ended)
    return child
  }
  try {
    return await action(folder, watch)
  } finally {
    process.off('exit', quit)
    await rm(folder, { recursive: true, force: true, maxRetries: 3 })
  }
}

const pause = (time) => new Promise((resolve) => setTimeout(resolve, time))

// The list with effort levels is only offered by its server, so one runs for a few seconds.
export function opencodeModels(launch = spawn, request = fetch, wait = pause) {
  return inFolder(async (folder, watch) => {
    const password = randomUUID()
    const child = watch(
      launch('opencode', ['serve', '--hostname', '127.0.0.1', '--port', '0'], {
        cwd: folder,
        env: { ...env(folder, ''), OPENCODE_SERVER_PASSWORD: password },
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 25000,
      }),
    )
    const ended = new Promise((resolve) => {
      child.on('error', resolve)
      child.on('close', resolve)
    })
    try {
      const address = await new Promise((resolve, reject) => {
        child.on('error', () => reject(Error(missing)))
        child.on('close', () => reject(Error('OpenCode did not list its models.')))
        createInterface({ input: child.stdout }).on('line', (line) => {
          const found = line.match(/http:\/\/127\.0\.0\.1:\d+/)
          if (found) resolve(found[0])
        })
      })
      // Providers arrive one after the other, so the list is ready once it stops growing.
      let last = 0
      let still = 0
      for (let turn = 0; turn < 24; turn++) {
        await wait(500)
        const response = await request(address + '/api/model', {
          headers: { Authorization: 'Basic ' + btoa('opencode:' + password) },
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
        })
        const { data } = await response.json()
        still = data.length && data.length === last ? still + 1 : 0
        last = data.length
        if (still === 3 || (turn === 23 && last))
          return (
            data
              .map(({ providerID, modelID, id, variants }) => ({
                id: providerID + '/' + (id ?? modelID),
                efforts: (variants ?? []).map((variant) => variant.id),
              }))
              // Ollama is already listed on its own, without a program in between.
              .filter(({ id }) => isOpencodeModel(id) && !id.startsWith('ollama/'))
          )
      }
      return []
    } finally {
      child.kill()
      // It may still write to the folder until it is gone.
      await ended
    }
  })
}

// The CLI cannot enforce a schema, so the answer is cut out of the text around it.
function report(text) {
  const raw = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
  JSON.parse(raw)
  return raw
}

export async function runOpencode({
  model,
  effort,
  system,
  input,
  schema,
  signal,
  onText,
  launch = spawn,
}) {
  if (!isOpencodeModel(model)) throw Error('Enter an OpenCode model as provider/model.')
  signal.throwIfAborted()
  return inFolder(async (folder, watch) => {
    const options = {
      cwd: folder,
      env: env(
        folder,
        system +
          ' Your whole answer is one JSON object, without Markdown or any other text, that follows this JSON Schema: ' +
          JSON.stringify(schema),
      ),
    }
    let session, refusal
    let text = ''
    try {
      const child = watch(
        launch(
          'opencode',
          [
            'run',
            '--standalone',
            '--archived',
            '--title',
            'MAGI',
            '--agent',
            'magi',
            '--format',
            'json',
            '--model',
            model + (effort ? '#' + effort : ''),
          ],
          { ...options, signal, stdio: ['pipe', 'pipe', 'ignore'] },
        ),
      )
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
      for await (const line of createInterface({ input: child.stdout })) {
        let event
        try {
          event = JSON.parse(line)
        } catch {
          continue
        }
        session ??= event.sessionID
        if (event.type === 'text' && typeof event.part?.text === 'string') {
          text += event.part.text
          onText?.(text)
        }
        if (event.type === 'error') refusal = event.error?.message
      }
      await closed
      return report(text)
    } catch (error) {
      signal.throwIfAborted()
      if (error.code === 'ENOENT') throw Error(missing)
      if (typeof refusal === 'string') throw Error('OpenCode: ' + refusal.slice(0, 200))
      throw Error('OpenCode did not return a report. Try another model or check its account.')
    } finally {
      if (/^ses_\w+$/.test(session)) await forget(session, options, launch)
    }
  })
}

// It saves every conversation. A vote belongs in the log of MAGI only.
function forget(session, options, launch) {
  return new Promise((resolve) => {
    const child = launch('opencode', ['session', 'delete', '--standalone', session], {
      ...options,
      stdio: 'ignore',
      timeout: 10000,
    })
    child.on('error', resolve)
    child.on('close', resolve)
  })
}
