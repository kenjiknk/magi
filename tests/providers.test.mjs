// @vitest-environment node
import { EventEmitter } from 'node:events'
import { existsSync } from 'node:fs'
import { PassThrough } from 'node:stream'
import { expect, it, vi } from 'vitest'
import { claudeModels, isClaudeModel, runClaude } from '../desktop/claude.mjs'
import { localModels, localServer } from '../desktop/local.mjs'
import { onDevice } from '../desktop/council.mjs'

function cli(lines, failure) {
  return vi.fn(() => {
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
    })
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
  expect(await localModels(request)).toEqual(['gemma'])
  expect(await localServer('gemma', request)).toBe('http://127.0.0.1:1234/v1')
  await expect(localServer('llama', request)).rejects.toThrow(/offers llama/)
  expect(request.mock.calls.every(([url]) => url.startsWith('http://127.0.0.1:'))).toBe(true)
  await expect(localModels(async () => Promise.reject(Error()))).rejects.toThrow(/LM Studio/)
  expect(
    ['ollama', 'local', 'claude', 'codex', 'openrouter'].map((provider) => onDevice({ provider })),
  ).toEqual([true, true, false, false, false])
})
