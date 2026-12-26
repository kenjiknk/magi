// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../src/App'
import { defaults } from '../src/types'

const open = async (motion: boolean) => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Object.assign(HTMLDialogElement.prototype, { close() {} })
  const settings = { ...defaults, motion, volume: 0 }
  Object.assign(window, {
    magi: { load: async () => ({ settings, sounds: [] }), listen: () => vi.fn() },
  })
  const root = createRoot(document.body)
  await act(async () => root.render(<App />))
  return root
}
const booting = () => document.querySelector('.boot, .boot-wait, .boot-shield') !== null

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it('plays the power-on sequence once and then removes it', async () => {
  const root = await open(true)
  await act(async () => vi.advanceTimersByTime(3000))
  expect(document.querySelector('.boot')?.textContent).toContain('MELCHIOR')
  expect(document.querySelector('.boot')?.textContent).toContain('NOT SET')
  await act(async () => vi.advanceTimersByTime(2500))
  expect(document.querySelector('.boot-run')?.textContent).toContain('MAGI')
  await act(async () => vi.advanceTimersByTime(9200))
  expect(booting()).toBe(false)
  await act(async () => root.unmount())
})
it('skips the sequence on any key', async () => {
  const root = await open(true)
  await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' })))
  expect(booting()).toBe(false)
  await act(async () => root.unmount())
})
it('opens directly when motion is off', async () => {
  const root = await open(false)
  expect(booting()).toBe(false)
  await act(async () => root.unmount())
})
