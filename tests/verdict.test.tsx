// @vitest-environment jsdom
import { it, expect } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { Log } from '../src/Log'
import { Verdict } from '../src/Verdict'
import { summary } from '../src/verdict'
import { units, type Decision, type Vote } from '../src/types'

const round = (votes: Vote[]) =>
  votes.map((vote, i) => ({
    unit: units[i],
    vote,
    rationale: 'Reason ' + i,
    risk: 'Risk ' + i,
    condition: 'Condition ' + i,
    ...(vote === 'offline' && { fault: 'Connection reset' }),
  }))
const decision = (outcome: Decision['outcome'], ...rounds: Vote[][]): Decision => ({
  id: 1,
  proposal: 'Proceed?',
  time: 0,
  outcome,
  rule: 'majority',
  rounds: rounds.map(round),
  config: [],
})
async function render(node: React.ReactNode) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const root = createRoot(document.body)
  await act(async () => root.render(node))
  return { text: document.body.textContent!, close: () => act(async () => root.unmount()) }
}

it('sums up who carried a vote, who dissented and who was silent', () => {
  expect(summary(decision('approved', ['approve', 'reject', 'approve']))).toBe(
    'APPROVED 2–1 / BALTHASAR-2 dissents',
  )
  expect(summary(decision('rejected', ['reject', 'offline', 'reject']))).toBe(
    'REJECTED 0–2 / BALTHASAR-2 offline',
  )
  expect(summary(decision('approved', ['approve', 'conditional', 'approve']))).toBe(
    'APPROVED 3–0 / BALTHASAR-2 on condition',
  )
  expect(summary(decision('rejected', ['conditional', 'reject', 'reject']))).toBe(
    'REJECTED 1–2 / MELCHIOR-1 dissents',
  )
  expect(summary(decision('deadlock', ['approve', 'reject', 'offline']))).toBe(
    'DEADLOCK 1–1 / CASPER-3 offline',
  )
})
it('quotes the winning case, the dissent and the conditions of the winners', async () => {
  const record = decision('approved', ['approve', 'reject', 'reject'], ['approve', 'reject', 'approve'])
  const { text, close } = await render(<Verdict record={record} />)
  expect(text).toMatch(/Decided by.*Reason 0.*Reason 2.*Dissent.*Reason 1.*Risk 1/)
  expect(text).toMatch(/What would change it.*Condition 0.*Condition 2/)
  expect(text).not.toContain('Condition 1')
  expect(text).toContain('CASPER-3 changed from reject')
  await close()
})
it('shows how the units vote across the log', async () => {
  const votes = { approve: 3, reject: 1, pending: 0, offline: 0, changed: 2 }
  const stats = {
    total: 4,
    outcomes: { approved: 3, rejected: 1 },
    units: [votes, votes, votes],
    pairs: [{ units: [0, 1], agreed: 3, shared: 4 }],
  }
  Object.assign(window, { magi: { history: async () => [], stats: async () => stats } })
  const { close } = await render(<Log read={() => {}} deleted={() => {}} />)
  const tab = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Patterns')!
  await act(async () => tab.click())
  expect(document.body.textContent).toContain('MELCHIOR-1 / BALTHASAR-2')
  expect(document.body.textContent).toContain('75% of 4')
  await close()
})
