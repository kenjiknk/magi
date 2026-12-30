import { beats } from './intrusion'

/** What appears on the terminal of Dr. Akagi: lines that she types, and lines that it prints. */
type Typed = { from: number; to: number; prompt: string; text: string }
type Printed = { from: number; print: string; alert?: boolean }

const inside = 'ritsuko@casper-3:~$ '
export const session: (Typed | Printed)[] = [
  { from: 34.4, to: 35.7, prompt: 'ritsuko@magi:~$ ', text: 'open casper-3' },
  { from: 35.9, print: 'CASPER·3, the woman. Open both ways.', alert: true },
  { from: 36.3, to: 37.5, prompt: inside, text: 'read notes/naoko' },
  { from: 37.7, print: '# Back doors of the MAGI. For my eyes only.\n# N. Akagi' },
  { from: 39.2, to: 40.1, prompt: inside, text: 'edit reverse' },
  {
    from: 40.4,
    to: 54.6,
    prompt: '',
    text: `program reverse
  target iruel
  path casper > balthasar > melchior
  loop
    read how it changes
    change faster than it does
    offer it a way to live with us
  until there is nothing left to become
  then let it choose its own end
end`,
  },
  { from: 54.9, to: 55.6, prompt: inside, text: 'send reverse' },
  { from: 55.7, print: 'Ready. Waiting for the port of the Angel.' },
  { from: beats.held, print: 'SENT', alert: true },
]
/** The editor opens over what was on the terminal. */
const editor = 40.3
export const thanks: (Typed | Printed)[] = [
  { from: beats.thanks + 0.9, to: beats.thanks + 3.6, prompt: inside, text: 'thank you, mother' },
]

const typed = (entry: Typed | Printed): entry is Typed => 'text' in entry

/** When each character is typed. The hand hurries inside a word and rests at the end of a line. */
function strokes({ from, to, text }: Typed) {
  let total = 0
  const steps = [...text].map((letter, index) => {
    const indent = letter === ' ' && /\n *$/.test(text.slice(0, index))
    const rest = text[index - 1] === '\n' ? 2.6 : letter === ' ' ? 0.7 : 1
    total += indent ? 0 : rest * (0.7 + 0.6 * (((index * 7919) % 97) / 97))
    return { letter, at: total, silent: indent }
  })
  return steps.map((step) => ({ ...step, at: from + ((to - from) * step.at) / total }))
}
const plans = new Map([...session, ...thanks].filter(typed).map((entry) => [entry, strokes(entry)]))

export type Stroke = { at: number; letter: string }
/** Every key that is pressed when nobody helps, with the one that sends the program. */
export const keys: Stroke[] = [
  ...[...plans].flatMap(([entry, plan]) => [
    ...plan.filter((stroke) => !stroke.silent),
    ...(entry.text === 'send reverse' ? [] : [{ at: entry.to + 0.12, letter: '\n' }]),
  ]),
  { at: beats.held, letter: '\n' },
].sort((a, b) => a.at - b.at)

/** How much of an entry is typed by itself, and the entry that is being typed. */
const alone = (entry: Typed, t: number) => plans.get(entry)!.filter((stroke) => t >= stroke.at).length
export const current = (t: number) => session.filter((entry) => typed(entry) && t >= entry.from).at(-1)

/** The characters that a helping hand has typed in each entry. */
export type Help = Map<object, number>
export function help(helped: Help, t: number) {
  const entry = current(t)
  if (!entry || !typed(entry) || t >= beats.held) return
  helped.set(entry, Math.min(entry.text.length, Math.max(alone(entry, t), helped.get(entry) ?? 0) + 2))
}

export function screen(entries: typeof session, t: number, helped?: Help) {
  return entries
    .filter((entry) => t >= entry.from && (t < editor || entry.from >= editor))
    .map((entry) =>
      typed(entry)
        ? {
            prompt: entry.prompt,
            text: entry.text.slice(0, Math.max(alone(entry, t), helped?.get(entry) ?? 0)),
          }
        : { prompt: '', text: entry.print, tone: entry.alert ? 'alert' : 'print' },
    )
}
