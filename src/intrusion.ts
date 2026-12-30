import type { SoundEvent } from './sound'
import type { Phase } from './types'

/**
 * The Iruel incident of episode 13, replayed on the console. It is only a picture: no model is
 * asked, and nothing is written to the decision log.
 */
export const isIntrusion = (text: string) => /^\s*(iruel|ireul|イロウル)[\s.!?]*$/i.test(text)

/** Seconds from the start of the incident at which each shot begins. */
export const beats = {
  partition: 0,
  password: 4,
  map: 9,
  melchior: 15.5,
  motion: 20,
  refused: 22.6,
  balthasar: 25,
  slowed: 28.5,
  fallen: 32.5,
  countdown: 36,
  casper: 42,
  reverse: 47,
  last: 50,
  held: 55,
  purge: 55.8,
  clear: 57.6,
  end: 64,
}
const SECONDS = 20

type Shot = 'partition' | 'password' | 'map' | 'panel' | 'reverse'
/** The point of the panel in the middle of the picture, and how the camera stands to it. */
type Camera = { x: number; y: number; zoom: number; tilt: number; turn: number; roll: number }
export type Scene = {
  shot: Shot
  /** Seconds since the shot began, and the share of it that has passed. */
  time: number
  passed: number
  camera?: Camera
  /** The share of each unit that the Angel holds, in the order of `units`. */
  taken: [number, number, number]
  phase: Phase
  code: number
  extention: number
  /** Seconds left before headquarters is destroyed. */
  countdown?: number
  notice: [string, string]
}

const share = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)))
const camera = (x: number, y: number, zoom: number, tilt = 0, turn = 0, roll = 0): Camera => ({
  x,
  y,
  zoom,
  tilt,
  turn,
  roll,
})

const shots: [number, Shot, Camera?, Camera?][] = [
  [beats.partition, 'partition'],
  [beats.password, 'password'],
  [beats.map, 'map'],
  [beats.melchior, 'panel', camera(660, 430, 1.75, 14, -20, 7), camera(700, 440, 1.95, 14, -16, 7)],
  [beats.motion, 'panel', camera(500, 300, 1.12, 16, 22, 8), camera(470, 300, 1.18, 16, 18, 8)],
  [beats.balthasar, 'panel', camera(470, 230, 1.7, 18, 16, 8), camera(470, 215, 1.95, 18, 10, 8)],
  [beats.fallen, 'panel', camera(500, 300, 1.12, 14, -20, -6), camera(480, 300, 1.05, 14, -14, -6)],
  [beats.countdown, 'panel', camera(610, 318, 0.86), camera(600, 318, 0.89)],
  [beats.casper, 'panel', camera(270, 440, 1.75, 14, 20, -7), camera(250, 440, 1.95, 14, 16, -7)],
  [beats.reverse, 'reverse'],
  [beats.last, 'panel', camera(230, 470, 2.1, 10, 14, -5), camera(190, 480, 2.7, 10, 10, -5)],
  [beats.purge, 'panel', camera(460, 330, 0.96), camera(460, 330, 0.92)],
]

const notices: [number, string, string][] = [
  [beats.partition, '侵入者', 'Unidentified intruder in the sub-computer.'],
  [beats.password, '保安部', 'It is searching for the password of the main bank.'],
  [beats.map, '主記憶', 'It has the MAGI access code. The I/O system does not shut down.'],
  [beats.melchior, '接触', 'The Angel has reached MELCHIOR·1 and is rewriting it.'],
  [beats.motion, '提訴', 'MELCHIOR·1 proposes the self-destruction of headquarters.'],
  [beats.refused, '否決', 'Rejected. Rejected. Rejected.'],
  [beats.balthasar, '侵攻', 'MELCHIOR·1 is attacking BALTHASAR·2.'],
  [beats.slowed, '変更', 'Login mode changed. Synchronous code set to 15 seconds.'],
  [beats.fallen, '乗取', 'BALTHASAR·2 is taken.'],
  [beats.countdown, '自爆', 'Two votes in favour. CASPER·3 has 20 seconds left.'],
  [beats.casper, '侵攻', 'BALTHASAR·2 is attacking CASPER·3.'],
  [beats.reverse, '逆送', 'Reverse program on its way through CASPER·3.'],
  [beats.last, '自爆', 'CASPER·3 is almost lost.'],
  [beats.held, '停止', 'Now.'],
  [beats.clear, '解除', 'Self-destruction cancelled. The MAGI are back to normal.'],
]

export function sceneAt(t: number): Scene {
  const index = shots.filter(([at]) => t >= at).length - 1
  const [began, shot, from, to] = shots[index]
  const passed = share(t, began, shots[index + 1]?.[0] ?? beats.end)
  const drift = (key: keyof Camera) => from![key] + (to![key] - from![key]) * passed
  const [, kanji, text] = notices.filter(([at]) => t >= at).at(-1)!

  // The units are freed from the last one taken to the first.
  const step = (beats.clear - beats.purge) / 3
  const taken = [
    share(t, beats.melchior + 0.4, beats.motion - 0.8),
    0.5 * share(t, beats.balthasar + 0.4, beats.slowed) +
      0.05 * share(t, beats.slowed, beats.fallen) +
      0.45 * share(t, beats.fallen, beats.fallen + 1.6),
    // The last unit is almost lost when the reverse program arrives.
    0.96 * share(t, beats.countdown, beats.held),
  ].map((value, unit) => {
    const start = beats.purge + (2 - unit) * step
    return value * (1 - share(t, start, start + step))
  }) as Scene['taken']

  const first = t < beats.balthasar
  return {
    shot,
    time: t - began,
    passed,
    camera: from && {
      x: drift('x'),
      y: drift('y'),
      zoom: drift('zoom'),
      tilt: drift('tilt'),
      turn: drift('turn'),
      roll: drift('roll'),
    },
    taken,
    phase: (t >= beats.refused && first) || t >= beats.clear ? 'rejected' : 'voting',
    code: first ? 239 : 263,
    extention: first ? 4088 : 2004,
    ...(t >= beats.countdown &&
      t < beats.purge && { countdown: SECONDS - Math.min(t, beats.held) + beats.countdown }),
    notice: [kanji, text],
  }
}

/** The moments at which the digits of the password are found, from the start of its shot. */
export const found = Array.from({ length: 16 }, (_, digit) =>
  digit < 12 ? 0.5 + digit * 0.13 : 2.5 + (digit - 12) * 0.3,
)

export type Cue = SoundEvent | 'digit' | 'second' | 'final'
export const cues: [number, Cue][] = (
  [
    [beats.partition, 'error'],
    ...found.map((at): [number, Cue] => [beats.password + at, 'digit']),
    [beats.map, 'submit'],
    [beats.motion - 0.8, 'vote'],
    [beats.refused, 'rejected'],
    [beats.balthasar, 'error'],
    [beats.fallen + 1.6, 'vote'],
    ...Array.from({ length: SECONDS - 1 }, (_, second): [number, Cue] => [
      beats.countdown + second,
      second >= SECONDS - 6 ? 'final' : 'second',
    ]),
    [beats.purge, 'submit'],
    [beats.clear, 'approved'],
  ] as [number, Cue][]
).sort(([a], [b]) => a - b)
