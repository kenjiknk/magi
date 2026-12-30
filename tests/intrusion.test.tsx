// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react'
import App from '../src/App'
import { pieces } from '../src/cells'
import { beats, isIntrusion, sceneAt } from '../src/intrusion'
import { editor, help, highlight, keys, mother, screen, session } from '../src/reverse'
import { letterSample, typingSample } from '../src/typing-sound'
import { defaults } from '../src/types'

let root: Root | undefined
afterEach(async () => {
  await act(async () => root?.unmount())
  root = undefined
  vi.useRealTimers()
})

async function open(motion: boolean) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Object.assign(HTMLDialogElement.prototype, { showModal() {}, close() {} })
  const start = vi.fn()
  const settings = { ...defaults, motion, volume: 0 }
  Object.assign(window, {
    magi: { load: async () => ({ settings, sounds: [] }), listen: () => vi.fn(), start },
  })
  root = createRoot(document.body)
  await act(async () => root!.render(<App />))
  const input = document.querySelector('textarea')!
  const enter = async (text: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, text)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
  }
  return { start, input, enter }
}
const shot = () => document.querySelector('.incident')?.getAttribute('data-shot')

it('answers only to the name of the Angel alone', () => {
  for (const text of ['iruel', ' Ireul ', 'IRUEL!', 'イロウル']) expect(isIntrusion(text)).toBe(true)
  for (const text of ['', 'Is Iruel an Angel?', 'iruels']) expect(isIntrusion(text)).toBe(false)
})

it('takes the units in the order of the series and never the last one', () => {
  expect(sceneAt(beats.melchior).taken).toEqual([0, 0, 0])
  expect(sceneAt(beats.motion)).toMatchObject({ taken: [1, 0, 0], code: 239, phase: 'voting' })
  expect(sceneAt(beats.refused).phase).toBe('rejected')
  expect(sceneAt(beats.countdown)).toMatchObject({ taken: [1, 1, 0], code: 263, countdown: 20 })
  expect(sceneAt(beats.held).countdown).toBe(1)
  for (let t = 0; t < beats.end; t += 0.05) {
    const { taken, countdown = 1 } = sceneAt(t)
    expect(taken[2]).toBeLessThan(1)
    expect(countdown).toBeGreaterThanOrEqual(1)
  }
  expect(sceneAt(beats.clear)).toMatchObject({ taken: [0, 0, 0], phase: 'rejected' })
})

it('cuts every unit into pieces that all fall', () => {
  for (const list of pieces) {
    expect(list.length).toBeGreaterThan(60)
    expect(new Set(list.map((piece) => piece.fill)).size).toBe(list.length)
  }
})

it('does not show a unit as lost when the attack on it begins', async () => {
  const { default: Panel } = await import('../src/Panel')
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  root = createRoot(document.body)
  const lengths: number[] = []
  for (const share of [0.001, 0.05, 0.5]) {
    const props = { phase: 'voting', updates: [], open() {}, localCount: 3, limit: 1, rule: 'unanimous' } as const
    await act(async () => root!.render(<Panel {...props} taken={[share, 0, 0]} />))
    lengths.push(document.querySelector('.core-taken > path')!.getAttribute('d')!.length)
  }
  expect(lengths[0]).toBe(0)
  expect(lengths[1]).toBeLessThan(lengths[2])
})

it('finishes the program of her mother in time, with or without help', () => {
  const shell = (t: number) =>
    screen(session, t)
      .map((line) => line.text)
      .join('\n')
  expect(shell(beats.countdown)).toContain('vim reverse.c')
  expect(editor(beats.terminal)).toBeUndefined()
  expect(editor(38)).toMatchObject({ text: mother, row: 0, column: 0 })
  expect(editor(50)!.text).not.toContain('let_go')
  expect(editor(58.6)!.text).toMatch(/let_go\(iruel\);\n}$/)
  // The file that is written has the size that vim reports.
  const file = editor(58.6)!.text + '\n'
  expect(shell(beats.held - 0.5)).toContain(`${file.split('\n').length - 1}L, ${file.length}B written`)
  expect(shell(beats.held - 0.5)).toMatch(/make reverse\n.*\n\.\/reverse$/)

  const helped = new Map<object, number>()
  for (let key = 0; key < 400; key++) help(helped, 45)
  expect(editor(45, helped)!.text).toBe(editor(58.6)!.text)
  // Nobody types faster than about twenty keys a second.
  const gaps = keys.slice(1).map((key, index) => key.at - keys[index].at)
  expect(Math.min(...gaps)).toBeGreaterThan(0.02)
  expect(keys.at(-1)!.at).toBeLessThan(beats.end)
})

it('has a key for every character of the program, and keeps Escape silent elsewhere', () => {
  expect([...'\n\x1bG(;_ '].map(letterSample)).toEqual(['1c', '01', '22', '0a', '27', '0c', '39'])
  // A key that is not known sounds like N.
  const unknown = keys.filter(({ letter }) => letter.toLowerCase() !== 'n' && letterSample(letter) === '31')
  expect(unknown).toEqual([])
  expect(typingSample(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }))).toBeUndefined()
})

it('colours the program without changing it', () => {
  const { text } = editor(58.6)!
  const lines = highlight(text)
  expect(lines.map((line) => line.map((token) => token.text).join('')).join('\n')).toBe(text)
  expect(lines[1]).toEqual([{ kind: 'comment', text: ' * How to take the MAGI back. Not finished.' }])
  expect(lines.flat().find((token) => token.text === 'while')?.kind).toBe('word')
  // A comment that is still being typed is a comment already.
  expect(highlight('a /* b').at(-1)!.at(-1)).toEqual({ kind: 'comment', text: '/* b' })
})

it('plays every shot without a vote and returns to the prompt', async () => {
  const { start, input, enter } = await open(true)
  vi.useFakeTimers()
  await enter('iruel')
  expect(input.disabled).toBe(true)
  const seen = [shot()]
  for (let second = 0; second < beats.end; second++) {
    await act(async () => vi.advanceTimersByTime(1000))
    if (shot() !== seen.at(-1)) seen.push(shot())
  }
  await act(async () => vi.advanceTimersByTime(1000))
  expect(seen.filter(Boolean)).toEqual(['partition', 'password', 'map', 'panel', 'terminal', 'panel', 'thanks'])
  expect(shot()).toBeUndefined()
  expect(input.value).toBe('')
  expect(start).not.toHaveBeenCalled()
})

it('stops at once with Escape', async () => {
  const { input, enter } = await open(true)
  await enter('iruel')
  expect(shot()).toBe('partition')
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  })
  expect(shot()).toBeUndefined()
  expect(input.disabled).toBe(false)
})

it('shows only the end when motion is off', async () => {
  const { enter } = await open(false)
  await enter('iruel')
  expect(document.querySelector('.incident [role="status"]')!.textContent).toContain('back to normal')
  expect(document.querySelector('.core-taken')).toBeNull()
})
