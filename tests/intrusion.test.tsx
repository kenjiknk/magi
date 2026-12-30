// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react'
import App from '../src/App'
import { pieces } from '../src/cells'
import { beats, isIntrusion, sceneAt } from '../src/intrusion'
import { help, keys, screen, session } from '../src/reverse'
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

it('finishes the reverse program in time, with or without help', () => {
  const text = (t: number, helped?: Map<object, number>) =>
    screen(session, t, helped)
      .map((line) => line.text)
      .join('\n')
  expect(text(beats.held - 1)).toContain('its own end\nend\nsend reverse')
  expect(text(45)).not.toContain('its own end')
  const helped = new Map<object, number>()
  for (let key = 0; key < 200; key++) help(helped, 45)
  expect(text(45, helped)).toContain('its own end\nend')
  expect(text(45, helped)).not.toContain('SENT')
  // Nobody types faster than about twenty keys a second.
  const gaps = keys.slice(1).map((key, index) => key.at - keys[index].at)
  expect(Math.min(...gaps)).toBeGreaterThan(0.02)
  expect(keys.at(-1)!.at).toBeLessThan(beats.end)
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
