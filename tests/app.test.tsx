// @vitest-environment jsdom
import { it, expect, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { act } from 'react'
import App from '../src/App'
import LiveConsole from '../src/LiveConsole'
it('shows the console and opens the log, unit and settings from the keyboard', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Object.assign(HTMLDialogElement.prototype, {
    showModal() {
      this.open = true
    },
    close() {
      this.open = false
    },
  })
  const root = createRoot(document.body)
  const press = async (key: string, ctrlKey = false) =>
    act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey }))
    })
  Object.assign(window, {
    magi: {
      load: async () => ({ key: false, sounds: [] }),
      listen: () => vi.fn(),
      history: async () => [],
      models: async () => [],
    },
  })
  await act(async () => root.render(<App />))
  expect(document.querySelector('[aria-label="Resolution: STANDBY"]')?.textContent).toContain('待機')
  const balthasar = document.querySelector<SVGGElement>('[role="button"][aria-label="BALTHASAR-2"]')!
  await act(async () =>
    balthasar.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })),
  )
  expect(document.body.textContent).toContain('The mother')
  await press('Escape')
  await press('1')
  expect(document.body.textContent).toContain('The scientist')
  await press('Escape')
  await press('h', true)
  expect(document.body.textContent).toContain('DECISION LOG')
  await press('Escape')
  await press(',', true)
  expect(document.body.textContent).toContain('SYSTEM CONFIGURATION')
  await press('Escape')
  await press('F1')
  expect(document.body.textContent).toContain('OPERATIONS MANUAL')
  const chapters = document.querySelectorAll<HTMLButtonElement>('[aria-label="Chapters"] button')
  for (const chapter of chapters) {
    await act(async () => chapter.click())
    // Every mark of the source is drawn, none is left as text.
    expect(document.querySelector('.manual article')!.textContent).not.toMatch(/\*\*|`|\|/)
  }
  await act(async () => root.unmount())
})
it('requests consent on mixed votes, renders the result and shows both reports', async () => {
  const root = createRoot(document.body)
  const config = ['ollama', 'openrouter', 'ollama'].map((provider) => ({ provider, model: 'model' }))
  const report = { vote: 'approve', rationale: 'Supported', risk: 'Cost', condition: 'Budget changes' }
  const start = vi.fn(async () => ({
    id: 3,
    time: 0,
    proposal: 'Test',
    config,
    outcome: 'approved',
    rounds: [
      [{ ...report, vote: 'reject' }, report, report],
      [report, report, report],
    ],
  }))
  Object.assign(window, {
    magi: {
      load: async () => ({ settings: { config }, sounds: [] }),
      models: async () => [],
      listen: () => vi.fn(),
      start,
    },
  })
  await act(async () => root.render(<App />))
  const input = document.querySelector('textarea')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, 'Test')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const enter = (shiftKey: boolean) =>
    act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey, bubbles: true }))
    })
  await enter(true)
  expect(document.body.textContent).not.toContain('EXTERNAL TRANSMISSION')
  await enter(false)
  expect(start).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('EXTERNAL TRANSMISSION')
  await act(async () => document.querySelector<HTMLButtonElement>('dialog .primary')!.click())
  expect(start).toHaveBeenCalledWith('Test', true)
  expect(document.querySelector('[aria-label="Resolution: APPROVED"]')?.textContent).toContain('可決')
  expect(document.querySelector('[aria-label="MELCHIOR-1"]')?.textContent).toContain('APPROVE')
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }))
  })
  expect(document.body.textContent).toContain('Round 01 / reject')
  expect(document.body.textContent).toContain('Round 02 / approve')
  await act(async () => root.unmount())
})

it('shows a queued live channel during peer review and keeps its earlier report visible', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const root = createRoot(document.body)
  try {
    await act(async () =>
      root.render(
        <LiveConsole
          config={[]}
          round={2}
          running
          events={[
            { index: 1, round: 0, status: 'approve', preview: { rationale: 'Reserve the berth.' } },
            { index: 0, round: 1, status: 'working' },
          ]}
        >
          <div />
        </LiveConsole>,
      ),
    )
    const balthasar = document.querySelector('[aria-label="BALTHASAR-2 channel"]')
    expect(balthasar?.querySelector('.live-channel-heading')?.textContent).toContain('QUEUED')
    expect(balthasar?.textContent).toContain('Reserve the berth.')
  } finally {
    await act(async () => root.unmount())
  }
})
it('confirms before sending a saved local proposal to a remote configuration', async () => {
  const root = createRoot(document.body)
  const config = Array(3).fill({ provider: 'openrouter', model: 'remote' })
  const record = {
    id: 1,
    time: 0,
    proposal: 'Private',
    outcome: 'approved',
    rounds: [Array(3).fill({ vote: 'approve' })],
    config: Array(3).fill({ provider: 'ollama', model: 'local' }),
  }
  const start = vi.fn()
  Object.assign(window, {
    magi: {
      load: async () => ({ settings: { config }, sounds: [] }),
      listen: () => vi.fn(),
      history: async () => [record],
      start,
    },
  })
  await act(async () => root.render(<App />))
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', ctrlKey: true }))
  })
  await act(async () => document.querySelector<HTMLButtonElement>('.entry')!.click())
  expect(document.querySelector('[aria-label="Vote mode"]')).toBeNull()
  expect(document.querySelector('[aria-label="Dilemma"]')).not.toBeNull()
  expect(document.querySelector('.command')!.textContent).toContain('OpenRouter')
  await act(async () => document.querySelector<HTMLButtonElement>('.command button')!.click())
  expect(start).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('EXTERNAL TRANSMISSION')
  await act(async () => root.unmount())
})

it('searches every list, keeps effort and saves three independent models', async () => {
  const root = createRoot(document.body)
  const config = Array.from({ length: 3 }, () => ({ provider: 'ollama', model: 'small' }))
  const settings = { config, limit: 1024, rule: 'majority', crt: true, motion: false, volume: 0 }
  const save = vi.fn(async (settings) => ({ settings, sounds: [], key: true }))
  const test = vi.fn(async () => ({ vote: 'approve', rationale: 'I wait.', time: 2300 }))
  const lists: Record<string, unknown> = {
    openrouter: [
      { id: 'google/gemini-3-flash', efforts: ['low', 'high'] },
      { id: 'anthropic/claude-haiku', efforts: [] },
    ],
    opencode: [{ id: 'opencode/pickle', efforts: ['max'] }],
  }
  Object.assign(window, {
    magi: {
      load: async () => ({ settings, sounds: [], key: true }),
      listen: () => vi.fn(),
      models: async (provider: string) => lists[provider] ?? [],
      save,
      test,
    },
  })
  await act(async () => root.render(<App />))
  await key({ key: 'F5' })
  await act(async () => button('MELCHIOR-1 model').click())
  await type('Search models for MELCHIOR-1', 'gemini openrouter')
  const options = [...document.querySelectorAll('[role=option]')]
  expect(options.map((option) => option.textContent)).toEqual(['google/gemini-3-flash'])
  await act(async () =>
    document
      .querySelector('.choices input')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })),
  )
  await choose('MELCHIOR-1 effort', 'high')
  await pick('BALTHASAR-2', 'opencode/opencode/pickle')
  // An older name that no list has.
  await act(async () => button('CASPER-3 model').click())
  await type('Search models for CASPER-3', 'claude-opus-4')
  await act(async () =>
    document.querySelector<HTMLElement>('[data-value="claude/claude-opus-4"]')!.click(),
  )
  const trial = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Test')!
  await act(async () => trial.click())
  const first = { provider: 'openrouter', model: 'google/gemini-3-flash', effort: 'high' }
  expect(test).toHaveBeenCalledWith(0, first, undefined, undefined)
  expect(document.querySelector('.trial')!.textContent).toContain('Answered in 2.3 s')
  await act(async () =>
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Save settings')!.click(),
  )
  expect(save).toHaveBeenCalledWith(
    {
      ...settings,
      config: [
        first,
        { provider: 'opencode', model: 'opencode/pickle' },
        { provider: 'claude', model: 'claude-opus-4' },
      ],
    },
    undefined,
  )
  await act(async () => root.unmount())
})

it('plays Bucklespring press and release sounds only for proposal typing', async () => {
  const root = createRoot(document.body)
  const played: string[] = []
  const levels: number[] = []
  vi.stubGlobal(
    'Audio',
    class {
      volume = 1
      constructor(private readonly url: string) {}
      play() {
        played.push(this.url)
        levels.push(this.volume)
        return Promise.resolve()
      }
    },
  )
  Object.assign(window, { magi: { load: async () => ({ sounds: [] }), listen: () => vi.fn() } })
  try {
    await act(async () => root.render(<App />))
    const field = document.querySelector('textarea')!
    const send = (target: EventTarget, type: string, options: KeyboardEventInit) =>
      target.dispatchEvent(new KeyboardEvent(type, { bubbles: true, ...options }))
    await act(async () => {
      send(document.body, 'keydown', { key: 'a', code: 'KeyA' })
      send(field, 'keydown', { key: 'a', code: 'KeyA' })
      send(field, 'keydown', { key: 'a', code: 'KeyA', repeat: true })
      send(field, 'keyup', { key: 'a', code: 'KeyA' })
      send(field, 'keydown', { key: 's', code: 'KeyS' })
      send(field, 'keyup', { key: 's', code: 'KeyS' })
      send(field, 'keydown', { key: 'd', code: 'KeyD' })
      send(field, 'keyup', { key: 'd', code: 'KeyD' })
      send(field, 'keydown', { key: ' ', code: 'Space' })
      send(field, 'keyup', { key: ' ', code: 'Space' })
      send(field, 'keydown', { key: 'v', code: 'KeyV', ctrlKey: true })
      send(field, 'keyup', { key: 'v', code: 'KeyV' })
      send(field, 'keydown', { key: 'ArrowLeft', code: 'ArrowLeft' })
    })
    expect(played).toEqual([
      './bucklespring/1e-1.wav',
      './bucklespring/1e-0.wav',
      './bucklespring/1f-1.wav',
      './bucklespring/1f-0.wav',
      './bucklespring/20-1.wav',
      './bucklespring/20-0.wav',
      './bucklespring/39-1.wav',
      './bucklespring/39-0.wav',
    ])
    for (let index = 0; index < levels.length; index += 2) {
      expect(levels[index + 1]).toBeLessThan(levels[index])
    }
  } finally {
    vi.unstubAllGlobals()
    await act(async () => root.unmount())
  }
})

it('recalls earlier proposals with the arrows and lists installed models at once', async () => {
  const root = createRoot(document.body)
  const config = Array.from({ length: 3 }, () => ({ provider: 'ollama', model: 'small' }))
  const settings = { config, limit: 1024, crt: true, motion: false, volume: 0 }
  Object.assign(window, {
    magi: {
      load: async () => ({ settings, sounds: [] }),
      listen: () => vi.fn(),
      history: async () => ['Second?', 'First?', 'First?'].map((proposal) => ({ proposal })),
      models: async (provider: string) => {
        if (provider === 'claude') return named('haiku', 'opus')
        if (provider === 'ollama') return named('small', 'large')
        throw Error(provider + ' is missing.')
      },
    },
  })
  await act(async () => root.render(<App />))
  const field = document.querySelector('textarea')!
  const arrow = (key: string) =>
    act(async () => void field.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))
  const seen: string[] = []
  for (const key of ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown']) {
    await arrow(key)
    seen.push(field.value)
  }
  expect(seen).toEqual(['Second?', 'First?', 'First?', 'Second?', ''])
  await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F5' })))
  const found = document.querySelector('.detected')!.textContent
  expect(found).toContain('Ollama 2')
  expect(found).toContain('Claude CLI 2')
  expect(document.querySelector('dialog')!.textContent).toContain('codex is missing.')
  await act(async () => root.unmount())
})

const choose = async (label: string, value: string) => {
  const list = document.querySelector<HTMLSelectElement>('select[aria-label="' + label + '"]')!
  await act(async () => {
    list.value = value
    list.dispatchEvent(new Event('change', { bubbles: true }))
  })
}
const key = (options: KeyboardEventInit) =>
  act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', options)))
const button = (label: string) =>
  document.querySelector<HTMLButtonElement>('button[aria-label="' + label + '"]')!
const type = (label: string, text: string) =>
  act(async () => {
    const input = document.querySelector<HTMLInputElement>('input[aria-label="' + label + '"]')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
const pick = async (unit: string, value: string) => {
  await act(async () => button(unit + ' model').click())
  await act(async () => document.querySelector<HTMLElement>('[data-value="' + value + '"]')!.click())
}
const named = (...ids: string[]) => ids.map((id) => ({ id, efforts: [] as string[] }))
const machine = async (provider: string) => {
  if (provider === 'claude') return [{ id: 'haiku', efforts: ['low', 'max'] }]
  if (provider === 'ollama') return named('small', 'large')
  throw Error(provider + ' is missing.')
}

it('suggests a free model on the first visit, and never a hosted one', async () => {
  for (const [models, value] of [
    [machine, 'small Ollama'],
    [async (provider: string) => (provider === 'claude' ? named('haiku') : []), 'Choose a model…'],
  ] as const) {
    const root = createRoot(document.body)
    Object.assign(window, {
      magi: { load: async () => ({ sounds: [] }), listen: () => vi.fn(), models },
    })
    await act(async () => root.render(<App />))
    await key({ key: 'F5' })
    const chosen = [...document.querySelectorAll('.chosen')]
    expect(chosen.map((button) => button.textContent)).toEqual([value, value, value])
    await act(async () => root.unmount())
  }
})

it('changes the model of one unit from the panel and leaves the others alone', async () => {
  const root = createRoot(document.body)
  const config = Array.from({ length: 3 }, () => ({ provider: 'ollama', model: 'small' }))
  const settings = { config, limit: 1024, crt: true, motion: false, volume: 0 }
  const save = vi.fn(async (settings) => ({ settings, sounds: [] }))
  Object.assign(window, {
    magi: { load: async () => ({ settings, sounds: [] }), listen: () => vi.fn(), models: machine, save },
  })
  await act(async () => root.render(<App />))
  await key({ key: '3', ctrlKey: true })
  await pick('CASPER-3', 'claude/haiku')
  expect(save).toHaveBeenCalledWith({
    ...settings,
    config: [config[0], config[1], { provider: 'claude', model: 'haiku' }],
  })
  expect(document.querySelector('.unit-model')!.textContent).toContain('Used from the next vote')
  await act(async () => root.unmount())
})
