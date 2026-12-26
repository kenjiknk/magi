// @vitest-environment node
import { EventEmitter } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { expect, it, vi } from 'vitest'
import { claudeModels, isClaudeModel, runClaude } from '../desktop/claude.mjs'
import { lockdown, privateHome } from '../desktop/codex.mjs'
import { customModels, localModels, localServer, serverAddress } from '../desktop/local.mjs'
import { consult, onDevice, validate } from '../desktop/council.mjs'
import { opencodeModels, runOpencode } from '../desktop/opencode.mjs'

function cli(lines, failure) {
  return vi.fn((_command, _args, options) => {
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      kill() {},
    })
    // Without a pipe nobody reads the output, and the child ends at once.
    if (options?.stdio === 'ignore') child.stdout.resume()
    process.nextTick(() => {
      if (failure) child.emit('error', failure)
      child.stdout.end(lines.map((line) => JSON.stringify(line) + '\n').join(''))
      child.stdout.on('close', () => child.emit('close', failure ? 1 : 0))
    })
    return child
  })
}
const event = (event) => ({ type: 'stream_event', event })
const spec = () => ({
  model: 'opus',
  system: 'You are CASPER-3.',
  input: 'Stay?',
  schema: { type: 'object' },
  signal: new AbortController().signal,
})

it('reads the structured answer of Claude CLI and streams only its fields', async () => {
  const onText = vi.fn()
  const launch = cli([
    event({ type: 'content_block_start' }),
    event({ delta: { type: 'thinking_delta', thinking: 'PRIVATE' } }),
    event({ type: 'content_block_start' }),
    event({ delta: { type: 'input_json_delta', partial_json: '{"rationale":"I ' } }),
    event({ delta: { type: 'input_json_delta', partial_json: 'stay."}' } }),
    { type: 'result', is_error: false, structured_output: { rationale: 'I stay.' } },
  ])
  expect(await runClaude({ ...spec(), onText, launch })).toBe('{"rationale":"I stay."}')
  expect(onText.mock.calls.flat()).toEqual(['{"rationale":"I ', '{"rationale":"I stay."}'])
  const [command, args, options] = launch.mock.calls[0]
  expect(command).toBe('claude')
  // No tools, no operator setup, no saved session, and an empty folder that is gone afterwards.
  expect(args[args.indexOf('--tools') + 1]).toBe('')
  for (const flag of ['--safe-mode', '--restricted', '--strict-mcp-config', '--no-session-persistence'])
    expect(args).toContain(flag)
  expect(existsSync(options.cwd)).toBe(false)
})
it('explains a missing or failing Claude CLI', async () => {
  const absent = Object.assign(Error('spawn'), { code: 'ENOENT' })
  await expect(runClaude({ ...spec(), launch: cli([], absent) })).rejects.toThrow(/not found/)
  await expect(claudeModels(cli([], absent))).rejects.toThrow(/not found/)
  const refused = cli([{ type: 'result', is_error: true, result: 'limit' }])
  await expect(runClaude({ ...spec(), launch: refused })).rejects.toThrow(/usage limits/)
  expect(['opus', 'claude-opus-5-6'].every(isClaudeModel)).toBe(true)
  expect(isClaudeModel('--dangerously-skip-permissions')).toBe(false)
})

it('finds models on local servers and never asks another computer', async () => {
  const request = vi.fn(async (url) => {
    if (url.includes(':1234/')) return Response.json({ data: [{ id: 'gemma' }, { id: 'text-embed' }] })
    if (url.includes(':8080/')) return new Response('<html>')
    throw Error('Connection refused')
  })
  expect(await localModels(request)).toEqual([{ id: 'gemma', efforts: [] }])
  expect(await localServer('gemma', request)).toBe('http://127.0.0.1:1234/v1')
  await expect(localServer('llama', request)).rejects.toThrow(/offers llama/)
  expect(request.mock.calls.every(([url]) => url.startsWith('http://127.0.0.1:'))).toBe(true)
  await expect(localModels(async () => Promise.reject(Error()))).rejects.toThrow(/LM Studio/)
  expect(
    ['ollama', 'local', 'claude', 'codex', 'openrouter'].map((provider) => onDevice({ provider })),
  ).toEqual([true, true, false, false, false])
})

const text = (text) => ({ type: 'text', sessionID: 'ses_1', part: { text } })
it('runs OpenCode without tools or saved sessions and cuts out its answer', async () => {
  const launch = cli([text('Here it is: {"rationale":'), text('"I stay."} Done.')])
  const model = 'opencode/pickle'
  const raw = await runOpencode({ ...spec(), model, effort: 'high', launch })
  expect(raw).toBe('{"rationale":"I stay."}')
  const [, args, options] = launch.mock.calls[0]
  expect(args.at(-1)).toBe('opencode/pickle#high')
  // The proposal travels through the input, never as an argument.
  expect(args.join(' ')).not.toContain('Stay?')
  const config = JSON.parse(options.env.OPENCODE_CONFIG_CONTENT)
  const deny = [{ action: '*', resource: '*', effect: 'deny' }]
  expect(config).toMatchObject({ share: 'disabled', permissions: deny })
  expect(config.agents.magi.permissions).toEqual(deny)
  expect(options.env.OPENCODE_CONFIG_DIR).toBe(options.cwd)
  expect(existsSync(options.cwd)).toBe(false)
  expect(launch.mock.calls[1][1]).toEqual(['session', 'delete', '--standalone', 'ses_1'])
})
it('explains why OpenCode gave no answer', async () => {
  const model = 'opencode/pickle'
  const limited = cli([{ type: 'error', error: { message: 'Free usage limit reached.' } }])
  await expect(runOpencode({ ...spec(), model, launch: limited })).rejects.toThrow(/Free usage limit/)
  const absent = cli([], Object.assign(Error('spawn'), { code: 'ENOENT' }))
  await expect(runOpencode({ ...spec(), model, launch: absent })).rejects.toThrow(/not found/)
  await expect(opencodeModels(absent)).rejects.toThrow(/not found/)
  await expect(runOpencode({ ...spec(), model: '--auto' })).rejects.toThrow(/provider\/model/)
})
it('waits until OpenCode has listed every provider and stops its server', async () => {
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough() })
  child.kill = vi.fn(() => child.emit('close'))
  child.stdout.write('server listening on http://127.0.0.1:4096\n')
  const row = (providerID, id, ...variants) => ({
    providerID,
    id,
    variants: variants.map((id) => ({ id })),
    settings: { apiKey: 'SECRET' },
  })
  const all = [row('opencode', 'pickle', 'low', 'max'), row('ollama', 'small')]
  const answers = [[], all.slice(0, 1), all]
  const request = vi.fn(async () =>
    Response.json({ data: answers.length > 1 ? answers.shift() : answers[0] }),
  )
  const found = await opencodeModels(
    () => child,
    request,
    async () => {},
  )
  expect(found).toEqual([{ id: 'opencode/pickle', efforts: ['low', 'max'] }])
  expect(child.kill).toHaveBeenCalled()
})

it('reads a typed server and asks for consent unless it is on this computer', async () => {
  expect(serverAddress(' http://10.0.0.2:9000 ')).toBe('http://10.0.0.2:9000/v1')
  expect(serverAddress('https://host/api/v1/')).toBe('https://host/api/v1')
  for (const bad of ['', 'host:80', 'file:///etc/passwd', 'http://user:key@host/v1'])
    expect(() => serverAddress(bad)).toThrow()
  const request = vi.fn(async () => Response.json({ data: [{ id: 'gemma' }] }))
  expect(await customModels('http://10.0.0.2:9000', request)).toEqual([{ id: 'gemma', efforts: [] }])
  const unit = (address) => ({ provider: 'custom', model: 'gemma', address })
  expect(onDevice(unit('http://localhost:9000/v1'))).toBe(true)
  expect(onDevice(unit('http://localhost.example.com/v1'))).toBe(false)
  expect(onDevice(unit(undefined))).toBe(false)
  expect(() => validate('x', Array(3).fill(unit('http://10.0.0.2/v1')), 1024)).toThrow(/Confirm/)
})

it('sends the chosen effort in the form each provider expects', async () => {
  const answer = JSON.stringify({
    rationale: 'I stay.',
    risk: 'Time.',
    condition: 'None.',
    verdict: 'character_takes_option',
  })
  const sent = async (target) => {
    const request = vi.fn(async () =>
      Response.json({ message: { content: answer }, choices: [{ message: { content: answer } }] }),
    )
    const { signal } = new AbortController()
    await consult({ target, index: 0, proposal: 'Stay?', limit: 1024, signal, request })
    return { url: request.mock.calls[0][0], ...JSON.parse(request.mock.calls[0][1].body) }
  }
  const ollama = { provider: 'ollama', model: 'small' }
  expect(await sent(ollama)).not.toHaveProperty('think')
  expect(await sent({ ...ollama, effort: 'off' })).toMatchObject({ think: false })
  const thinking = await sent({ ...ollama, effort: 'on' })
  expect(thinking.think).toBe(true)
  // Thoughts must not use up the room of the answer.
  expect(thinking.options.num_predict).toBeGreaterThan(1024)
  expect(await sent({ provider: 'openrouter', model: 'a/b', effort: 'high' })).toMatchObject({
    reasoning: { effort: 'high' },
  })
  const custom = { provider: 'custom', model: 'gemma', address: 'http://10.0.0.2:9000/v1' }
  expect((await sent(custom)).url).toBe('http://10.0.0.2:9000/v1/chat/completions')
  const launch = cli([{ type: 'result', structured_output: {} }])
  await runClaude({ ...spec(), effort: 'max', launch })
  const args = launch.mock.calls[0][1]
  expect(args[args.indexOf('--effort') + 1]).toBe('max')
})

it('switches off every Codex tool that the installed version has', () => {
  const list =
    'apps   stable  true\nshell_tool  stable  true\nview_image  stable  true\nfast_mode  stable  true'
  expect(lockdown(list)).toEqual([
    '--disable',
    'apps',
    '--disable',
    'shell_tool',
    '--disable',
    'view_image',
  ])
  // Without a list nothing is known to be off, so there is no vote.
  expect(() => lockdown('')).toThrow()
})

it('gives Codex the login of the operator and nothing else from their home', async () => {
  const root = mkdtempSync(join(tmpdir(), 'magi-test-'))
  try {
    // Without a login file the keyring is used, and that needs the real home.
    expect(await privateHome(join(root, 'none'), root)).toBe(root)
    writeFileSync(join(root, 'auth.json'), 'old')
    writeFileSync(join(root, 'AGENTS.md'), 'PRIVATE')
    const home = await privateHome(join(root, 'home'), root)
    expect(readdirSync(home)).toEqual(['auth.json', 'auth.lock'])
    writeFileSync(join(home, 'auth.json'), 'renewed')
    expect(readFileSync(join(root, 'auth.json'), 'utf8')).toBe('renewed')
    rmSync(home, { recursive: true })
    expect(existsSync(join(root, 'auth.json'))).toBe(true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
