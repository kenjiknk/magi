import { beats } from './intrusion'

/**
 * The terminal of Dr. Akagi: lines that she types, lines that it prints, and the program that she
 * writes in vim. The program is C, and it compiles against a magi.h that declares its names.
 */
type Typed = { from: number; to: number; prompt: string; text: string }
type Printed = { from: number; print: string; alert?: boolean }
type Entry = Typed | Printed

/** What her mother left in the last unit. */
export const mother = `/* reverse.c
 * How to take the MAGI back. Not finished.
 * N. Akagi */
#include "magi.h"

static unit_t *const path[UNITS] = {
  CASPER, BALTHASAR, MELCHIOR
};`
/** What she adds to it. */
const program: Typed = {
  from: 39.9,
  to: 58.3,
  prompt: '',
  text: `
int main(void) {
  angel_t *iruel = trace(CASPER);

  while (evolving(iruel)) {
    gene_t next = predict(iruel);
    if (hostile(next))
      next = offer(iruel, PEACE);
    for (int i = 0; i < UNITS; i++)
      outrun(path[i], next);
  }
  /* Nothing is left for it to become. */
  return let_go(iruel);
}`,
}
/** The keys that move through vim, and the moments at which it opens and closes. */
const vim = { open: 37.1, last: 39.4, insert: 39.6, escape: 58.5, colon: 58.68, close: 59.1 }

const size = (text: string) => `"reverse.c" ${text.split('\n').length}L, ${text.length + 1}B`
const outside = 'ritsuko@magi:~$ '
const inside = 'ritsuko@casper-3:~$ '
export const session: Entry[] = [
  { from: 34.4, to: 35.4, prompt: outside, text: 'ssh casper-3' },
  { from: 35.6, print: 'CASPER·3, the woman. Open both ways.', alert: true },
  { from: 36, to: 36.9, prompt: inside, text: 'vim reverse.c' },
  { from: vim.close, print: size(mother + '\n' + program.text) + ' written' },
  { from: 59.35, to: 60.15, prompt: inside, text: 'make reverse' },
  { from: 60.35, print: 'cc     reverse.c   -o reverse' },
  { from: 60.6, to: 61.2, prompt: inside, text: './reverse' },
  { from: beats.held, print: 'SENT', alert: true },
]
export const thanks: Entry[] = [
  { from: beats.thanks + 0.9, to: beats.thanks + 3.6, prompt: inside, text: '# thank you, mother' },
]

const typed = (entry: Entry): entry is Typed => 'text' in entry

/** When each character is typed. She hurries inside a word and rests at the end of a line. */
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
const written = [...session, program, ...thanks].filter(typed)
const plans = new Map(written.map((entry) => [entry, strokes(entry)]))

export type Stroke = { at: number; letter: string }
/** Every key that is pressed when nobody helps, with the one that sends the program. */
export const keys: Stroke[] = [
  ...[...plans].flatMap(([entry, plan]) => [
    ...plan.filter((stroke) => !stroke.silent),
    ...(entry === program || entry.text === './reverse' ? [] : [{ at: entry.to + 0.12, letter: '\n' }]),
  ]),
  { at: vim.last, letter: 'G' },
  { at: vim.insert, letter: 'o' },
  { at: vim.escape, letter: '\x1b' },
  ...[...':wq\n'].map((letter, index) => ({ at: vim.colon + index * 0.13, letter })),
  { at: beats.held, letter: '\n' },
].sort((a, b) => a.at - b.at)

/** The characters that a helping hand has typed in each entry. */
export type Help = Map<object, number>
const typing = written.filter((entry) => entry.from < beats.held).sort((a, b) => a.from - b.from)
/** How much of an entry can be read: what she has typed alone, or more with help. */
const count = (entry: Typed, t: number, helped?: Help) =>
  Math.max(plans.get(entry)!.filter((stroke) => t >= stroke.at).length, helped?.get(entry) ?? 0)
export function help(helped: Help, t: number) {
  const entry = typing.filter(({ from }) => t >= from).at(-1)
  if (entry && t < beats.held) helped.set(entry, Math.min(entry.text.length, count(entry, t, helped) + 2))
}

/** The lines of the shell. */
export const screen = (entries: Entry[], t: number, helped?: Help) =>
  entries
    .filter((entry) => t >= entry.from)
    .map((entry) =>
      typed(entry)
        ? { prompt: entry.prompt, text: entry.text.slice(0, count(entry, t, helped)) }
        : { prompt: '', text: entry.print, tone: entry.alert ? 'alert' : 'print' },
    )

/** The editor over the shell, while it is open. */
export function editor(t: number, helped?: Help) {
  if (t < vim.open || t >= vim.close) return
  const inserted = t >= vim.insert
  const text = inserted ? mother + '\n' + program.text.slice(0, count(program, t, helped)) : mother
  const lines = text.split('\n')
  const row = t < vim.last ? 0 : lines.length - 1
  return {
    text,
    row,
    /** The cursor stands on the first character until something is written. */
    column: inserted ? lines[row].length : 0,
    status: !inserted
      ? size(mother)
      : t < vim.escape
        ? '-- INSERT --'
        : ':wq'.slice(0, Math.max(0, Math.floor((t - vim.colon) / 0.13) + 1)),
  }
}

const grammar =
  /(?<comment>\/\*[^]*?(?:\*\/|$))|(?<include>#\w+)|(?<string>"[^"\n]*"?)|(?<word>\b(?:while|if|for|return)\b)|(?<type>\b(?:int|void|static|const|\w+_t)\b)|(?<constant>\b(?:[A-Z]{2,}|\d+)\b)/g
export type Token = { kind?: string; text: string }
/** The program as coloured tokens, line by line. */
export function highlight(text: string) {
  const lines: Token[][] = [[]]
  const add = (part: string, kind?: string) =>
    part.split('\n').forEach((piece, index) => {
      if (index) lines.push([])
      if (piece) lines.at(-1)!.push({ kind, text: piece })
    })
  let end = 0
  for (const match of text.matchAll(grammar)) {
    add(text.slice(end, match.index))
    add(match[0], Object.entries(match.groups!).find(([, found]) => found !== undefined)![0])
    end = match.index + match[0].length
  }
  add(text.slice(end))
  return lines
}
