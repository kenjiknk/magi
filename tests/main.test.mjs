import { it, vi, expect, afterAll } from 'vitest'
import { statSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const bridge = vi.hoisted(() => ({ handlers: {}, frame: {}, quit: null }))
vi.mock('electron', () => ({
  app: {
    setName() {},
    whenReady: () =>
      new Promise((resolve) => {
        bridge.ready = resolve
      }),
    getPath: () => bridge.dir,
    on: (key, fn) => {
      if (key === 'before-quit') bridge.quit = fn
    },
  },
  BrowserWindow: class {
    webContents = {
      mainFrame: bridge.frame,
      setWindowOpenHandler() {},
      on() {},
      session: { setPermissionRequestHandler() {} },
      send: vi.fn(),
    }
    isDestroyed() {
      return false
    }
    loadFile() {}
  },
  dialog: { showOpenDialog: async () => ({ filePaths: [join(bridge.dir, 'sample.wav')] }) },
  safeStorage: { isEncryptionAvailable: () => false },
  ipcMain: {
    handle: (name, fn) => {
      bridge.handlers[name] = fn
    },
  },
  Menu: { setApplicationMenu() {} },
}))
bridge.dir = mkdtempSync(join(tmpdir(), 'magi-test-'))
const imported = import('../desktop/main.mjs')
const first = await Promise.race([
  imported.then(() => 'loaded'),
  new Promise((resolve) => setTimeout(() => resolve('blocked'), 500)),
])
bridge.ready()
await imported
it('finishes loading the ESM entry before Electron emits ready', () => expect(first).toBe('loaded'))
afterAll(() => {
  bridge.quit()
  rmSync(bridge.dir, { recursive: true, force: true })
  vi.unstubAllGlobals()
})
const invoke = (name, ...args) => bridge.handlers[name]({ senderFrame: bridge.frame }, ...args)
const config = [0, 1, 2].map(() => ({ provider: 'ollama', model: 'test' }))
it('rejects outside frames and never saves a plaintext key', () => {
  expect(() => bridge.handlers.load({ senderFrame: {} })).toThrow()
  const profile = invoke(
    'save',
    { config, limit: 512, volume: 10, crt: true, motion: false },
    'example-secret',
  )
  expect(profile.key).toBe(true)
  expect(readFileSync(join(bridge.dir, 'settings.json'), 'utf8')).not.toContain('example-secret')
})
it('limits imported sound effects to named slots and supports removal', async () => {
  writeFileSync(join(bridge.dir, 'sample.wav'), 'RIFF----WAVE')
  await expect(invoke('importSound', '../invalid')).rejects.toThrow()
  expect((await invoke('importSound', 'submit')).sounds).toContain('submit')
  expect(invoke('sound', 'submit').toString()).toBe('RIFF----WAVE')
  expect(invoke('clearSound', 'submit').sounds).toHaveLength(0)
})
it('checks that a custom model is local before transmitting the proposal', async () => {
  const request = vi.fn(async () => ({ ok: true, json: async () => ({ remote_host: 'remote' }) }))
  vi.stubGlobal('fetch', request)
  await expect(invoke('start', 'confidential', false)).rejects.toThrow(/local/i)
  expect(request.mock.calls[0][0]).toMatch(/api\/show$/)
  expect(request.mock.calls[0][1].body).not.toContain('confidential')
  expect(invoke('history', '')).toHaveLength(0)
})
it('disregards the legacy mode argument, sends all three personas, and reopens the record', async () => {
  const report = { verdict: 'character_takes_option', rationale: 'OK', risk: 'Low', condition: 'None' }
  const request = vi.fn(async () => ({
    ok: true,
    json: async () => ({ message: { content: JSON.stringify(report) } }),
  }))
  vi.stubGlobal('fetch', request)
  const result = await invoke('start', 'Proceed?', false, 'proposal')
  expect(result.outcome).toBe('approved')
  expect(result).not.toHaveProperty('mode')
  const prompts = request.mock.calls
    .filter(([url]) => url.endsWith('/chat'))
    .map(([, options]) => JSON.parse(options.body).messages[0].content)
  expect(prompts).toHaveLength(3)
  expect(prompts.every((prompt) => prompt.includes('performance of a character'))).toBe(true)
  expect(invoke('history', 'proceed')).toEqual([result])
  invoke('remove', result.id)
  expect(invoke('history', '')).toHaveLength(0)
})
it('keeps the history private to the operator', () => {
  expect(statSync(join(bridge.dir, 'decisions.sqlite')).mode & 0o777).toBe(0o600)
})

it('returns utilization by logical CPU and a bounded list of local process statistics', async () => {
  const sample = await invoke('metrics')
  expect(sample.cores).toHaveLength(sample.threads)
  expect(sample.cores.every((core) => core === null || (core >= 0 && core <= 100))).toBe(true)
  expect(sample.processes.count).toBeGreaterThan(0)
  expect(sample.processes.rows.length).toBeGreaterThan(0)
  expect(sample.processes.rows.length).toBeLessThanOrEqual(16)
  expect(sample.processes.rows[0]).toMatchObject({
    pid: expect.any(Number),
    name: expect.any(String),
    state: expect.any(String),
  })
})

it('checks one missing fact without writing a vote, then saves context and a variant baseline', async () => {
  const context = { attachments: [{ name: 'case.txt', text: 'One berth remains.' }] }
  const answer = {
    question: 'Can someone wait safely?',
    answer: 'Yes, a second shuttle arrives shortly.',
  }
  const report = { verdict: 'character_takes_option', rationale: 'OK', risk: 'Low', condition: 'None' }
  const request = vi.fn(async (url, options) => {
    const body = JSON.parse(options.body)
    if (url.endsWith('/show')) return { ok: true, json: async () => ({}) }
    const value = body.format.properties.question ? { question: answer.question } : report
    return { ok: true, json: async () => ({ message: { content: JSON.stringify(value) } }) }
  })
  vi.stubGlobal('fetch', request)
  expect(await invoke('clarify', 'Should the pilot reserve a berth?', false, context)).toBe(
    answer.question,
  )
  expect(invoke('history', '')).toHaveLength(0)
  const original = await invoke('start', 'Should the pilot reserve a berth?', false, { context })
  const variantContext = { ...context, clarification: answer }
  const variant = await invoke('start', 'Should the pilot wait for the second shuttle?', false, {
    context: variantContext,
    baseId: original.id,
  })
  expect(variant.context).toEqual(variantContext)
  expect(variant.baseline).toMatchObject({
    id: original.id,
    proposal: original.proposal,
    reports: original.rounds[0],
  })
  const last = JSON.parse(request.mock.calls.at(-1)[1].body)
  expect(JSON.parse(last.messages[1].content).context).toEqual(variantContext)
  invoke('remove', original.id)
  expect(invoke('history', 'second shuttle')[0].baseline).toEqual(variant.baseline)
  invoke('remove', variant.id)
})

it('rejects oversized context before contacting a provider', async () => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  await expect(
    invoke('start', 'A choice?', false, {
      context: {
        attachments: [{ name: 'long.txt', text: 'x'.repeat(4001) }],
      },
    }),
  ).rejects.toThrow(/size limit/)
  expect(fetchMock).not.toHaveBeenCalled()
})

it('keeps effort and server, and tests one model without saving it', async () => {
  const units = config.map((unit) => ({ ...unit, effort: 'on' }))
  const values = { limit: 1024, crt: true, motion: false, volume: 0 }
  const saved = invoke('save', { ...values, config: units, server: 'http://localhost:9000' })
  expect(saved.settings).toMatchObject({ config: units, server: 'http://localhost:9000/v1' })
  expect(() => invoke('save', { ...values, config: units, server: 'nonsense' })).toThrow(/address/)
  expect(() =>
    invoke('save', { ...values, config: units.map((unit) => ({ ...unit, effort: '--x' })) }),
  ).toThrow()
  const content = JSON.stringify({
    rationale: 'I wait.',
    risk: 'Time.',
    condition: 'None.',
    verdict: 'character_takes_option',
  })
  const request = vi.fn(async () => Response.json({ choices: [{ message: { content } }] }))
  vi.stubGlobal('fetch', request)
  const answer = await invoke('test', 1, { provider: 'custom', model: 'gemma' })
  expect(answer).toMatchObject({ vote: 'approve', rationale: 'I wait.' })
  expect(request.mock.calls[0][0]).toBe('http://localhost:9000/v1/chat/completions')
  expect(invoke('load').settings.config).toEqual(units)
})
