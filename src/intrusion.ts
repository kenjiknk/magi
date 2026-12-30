import type { Phase } from './types'

/**
 * The Iruel incident of episode 13, replayed on the console. It is only a picture: no model is
 * asked, and nothing is written to the decision log.
 */
export const isIntrusion = (text: string) => /^\s*(iruel|ireul|イロウル)[\s.!?]*$/i.test(text)

/** Seconds from the start of the incident. The score in scripts/score-iruel.cjs follows them too. */
export const beats = {
  partition: 0,
  password: 4,
  map: 8.5,
  melchior: 14.5,
  melchiorLost: 18.2,
  motion: 19,
  refused: 21,
  balthasar: 23.5,
  slowed: 27.5,
  fallen: 30.5,
  balthasarLost: 32.1,
  terminal: 34,
  countdown: 43,
  held: 62,
  purge: 63.2,
  clear: 65.6,
  thanks: 68.5,
  end: 75,
}
const SECONDS = 20

export type Shot = 'partition' | 'password' | 'map' | 'panel' | 'terminal' | 'thanks'
export type Scene = {
  shot: Shot
  /** Seconds since the shot began, and the share of it that has passed. */
  time: number
  passed: number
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

const shots: [number, Shot][] = [
  [beats.partition, 'partition'],
  [beats.password, 'password'],
  [beats.map, 'map'],
  [beats.melchior, 'panel'],
  [beats.terminal, 'terminal'],
  [beats.purge, 'panel'],
  [beats.thanks, 'thanks'],
]

const notices: [number, string, string][] = [
  [beats.partition, '侵入者', 'Unidentified intruder in the sub-computer.'],
  [beats.password, '保安部', 'It is searching for the password of the main bank.'],
  [beats.map, '主記憶', 'It has the MAGI access code. The I/O system does not shut down.'],
  [beats.melchior, '接触', 'The Angel has reached MELCHIOR·1 and is rewriting it.'],
  [beats.motion, '提訴', 'MELCHIOR·1 proposes the self-destruction of headquarters.'],
  [beats.refused, '否決', 'Rejected. Rejected. Rejected.'],
  [beats.balthasar, '侵攻', 'MELCHIOR·1 is attacking BALTHASAR·2.'],
  [beats.slowed, '変更', 'Login mode changed. It is slower now, but it does not stop.'],
  [beats.fallen, '侵攻', 'It has found a way around. BALTHASAR·2 cannot hold.'],
  [beats.balthasarLost, '乗取', 'BALTHASAR·2 is taken. Only CASPER·3 is left.'],
  [beats.terminal, '接続', 'Dr. Akagi is inside CASPER·3. Type to help her.'],
  [beats.terminal + 3.1, '遺産', 'Her mother left a program here. She never finished it.'],
  [beats.countdown, '自爆', 'Two votes in favour. CASPER·3 falls in twenty seconds.'],
  [beats.countdown + 7, '侵攻', 'BALTHASAR·2 is inside CASPER·3. Keep typing.'],
  [beats.countdown + 12, '警告', 'Eight seconds. The program is not finished.'],
  [beats.held - 3.5, '完成', 'It is finished. Now it has to compile.'],
  [beats.held - 1.4, '待機', 'Ready. Wait for the port.'],
  [beats.held, '送信', 'Now.'],
  [beats.purge, '逆送', 'CASPER·3 was faster.'],
  [beats.clear, '解除', 'Self-destruction cancelled. The MAGI are back to normal.'],
]

export function sceneAt(t: number): Scene {
  const index = shots.filter(([at]) => t >= at).length - 1
  const [began, shot] = shots[index]
  const [, kanji, text] = notices.filter(([at]) => t >= at).at(-1)!

  // The units are freed from the last one taken to the first.
  const step = (beats.clear - beats.purge) / 3
  const taken = [
    share(t, beats.melchior + 0.3, beats.melchiorLost),
    0.5 * share(t, beats.balthasar + 0.3, beats.slowed) +
      0.05 * share(t, beats.slowed, beats.fallen) +
      0.45 * share(t, beats.fallen, beats.balthasarLost),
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
    passed: share(t, began, shots[index + 1]?.[0] ?? beats.end),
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
  digit < 12 ? 0.4 + digit * 0.12 : 2.2 + (digit - 12) * 0.3,
)
/** The moments at which the Angel enters each part of the system, from the start of the map. */
export const entered = [0.2, 1.2, 1.6, 2.6, 3.5, 4.5]
