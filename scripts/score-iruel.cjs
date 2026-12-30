// Mixes src/sounds/iruel.ogg, the score of the Iruel incident, from CC0 recordings: an orchestra
// sampled note by note, and field recordings. The script generates no tones of its own.
// Run with: electron scripts/score-iruel.cjs   (needs ffmpeg and, the first time, a network)
// Sources and credits: src/sounds/NOTICE.txt
const { app, BrowserWindow } = require('electron')
const { execFileSync } = require('node:child_process')
const { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')

const root = join(__dirname, '..')
const cache = join(root, '.cache/sounds')
const RATE = 48000

/** VSCO 2 CE by sgossner, user 2475994: the MIDI note of each recording and its number. */
const orchestra = {
  violins: '55:374597 57:374588 59:374590 62:374593 66:374596 69:374589 72:374592 76:374595 79:374598 83:374591 86:374594',
  quietViolins: '57:374577 62:374582 66:374585 69:374578 72:374581 76:374584 79:374587',
  tremolo: '55:374618 57:374610 59:374612 62:374615 69:374611 72:374614 76:374617 79:374619 83:374613 86:374616',
  violas: '48:374455 50:374457 52:374460 55:374463 59:374453 62:374458 65:374462 69:374452 72:374456',
  cellos: '36:372831 40:372835 43:372839 47:372829 50:372833 53:372837 57:372828 60:372832 64:372836 67:372840 71:372830 74:372834',
  quietCellos: '36:372817 43:372826 50:372819 53:372824 57:372814 60:372818 64:372823',
  spiccato: '36:372778 36:372804 40:372782 40:372808 43:372786 43:372812 47:372776 47:372802 50:372780 50:372806 53:372784 53:372810 57:372775 57:372801 60:372779 60:372805 64:372783 64:372809',
  bass: '30:373149 34:373141 36:373145 38:373146 40:373147 42:373150 45:373142',
  horns: '46:373260 50:373269 53:373266 57:373261 60:373268',
  trombones: '34:374013 37:374015 39:374027 41:374030 46:374024 50:374029 53:374031 60:374026',
  // The drums are tuned a little away from the notes that the score needs.
  timpani: '41.6:373928 47:373933 47:373919 49.5:373934 49.5:373920',
  roll: '47:373944',
  bell: '72:374273',
  piano: '37:374303 41:374304 45:374305 49:374306 53:374307 57:374308 61:374309 65:374310 69:374311 73:374312 77:374313 81:374314 85:374315',
}
/** Field recordings: number, user, and the seconds that are used. */
const field = {
  siren: ['336640_3281519', 0.4, 12],
  buzzer: ['832414_71257', 0, 1.2],
  collision: ['653294_9808878', 0, 6.4],
  door: ['406197_612689', 0.28, 3],
  smash: ['218890_71257', 1.96, 5.5],
  groan: ['496836_9847211', 1.5, 8.6],
  creak: ['161222_544580', 7.9, 22],
  weld: ['396240_453602', 0.1, 4.4],
  interference: ['17470_57789', 8, 32],
  geiger: ['674113_13017680', 0, 12],
  failing: ['378913_2273054', 0.3, 12],
  relay: ['112844_1965075', 1.46, 2.2],
  knocker: ['384701_1067129', 0.05, 0.3],
  modem: ['454651_7005313', 4.4, 10.5],
  emissions: ['329907_2472895', 20, 34],
  heart: ['273150_3094998', 0.3, 1.2],
  clock: ['450509_8322461', 0.14, 1.1],
  tamtam: ['634870_11688555', 0, 9],
  gong: ['373432_2475994', 0.06, 9],
  swell: ['711620_4763160', 0.6, 5.2],
  /** The same breaker, thrown the other way. */
  kill: ['451933_612689', 0.14, 1.5],
  breaker: ['451933_612689', 1.58, 2.6],
}

// Runs in the page, where OfflineAudioContext is available.
async function compose({ beats, found, entered, recordings, RATE }) {
  let seed = 1995
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32

  // Each recording is cut to what is used, and brought to one level, so that a gain means the same
  // for all of them. The level is that of its loudest 50 ms.
  const clips = {}
  const decoder = new OfflineAudioContext(2, 1, RATE)
  for (const { name, note, from, to, data } of recordings) {
    const whole = await decoder.decodeAudioData(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer)
    const sides = [0, whole.numberOfChannels - 1].map((side) => whole.getChannelData(side))
    let start = Math.floor(from * RATE)
    if (note) {
      let peak = 0
      for (const value of sides[0]) peak = Math.max(peak, Math.abs(value))
      start = Math.max(0, sides[0].findIndex((value) => Math.abs(value) > peak * 0.06) - 240)
    }
    const length = Math.min(whole.length, Math.floor(to * RATE)) - start
    const buffer = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: RATE })
    const span = 0.05 * RATE
    let loudest = 0
    for (let block = 0; block + span <= length; block += span) {
      let energy = 0
      for (let i = start + block; i < start + block + span; i++) energy += sides[0][i] ** 2 + sides[1][i] ** 2
      loudest = Math.max(loudest, Math.sqrt(energy / span / 2))
    }
    sides.forEach((side, index) => {
      const target = buffer.getChannelData(index)
      for (let i = 0; i < length; i++) target[i] = (side[start + i] / loudest) * 0.25
    })
    ;(clips[name] ??= []).push({ note, buffer })
  }

  /** Every sound of the score. They are rendered in short groups, because there are hundreds. */
  const events = []
  function place(buffer, start, length, options) {
    const { gain = 1, rate = 1, attack = 0.004, release = 0.06, low = 16000, high = 30, pan = 0, wet = 0.35, skip = 0 } = options
    const real = Math.min(length, buffer.duration / rate - skip - 0.01)
    const build = (context, dry, send, at) => {
      const source = new AudioBufferSourceNode(context, { buffer, playbackRate: rate })
      const highpass = new BiquadFilterNode(context, { type: 'highpass', frequency: high, Q: 0.5 })
      const lowpass = new BiquadFilterNode(context, { type: 'lowpass', frequency: low, Q: 0.5 })
      const amp = new GainNode(context, { gain: 0 })
      amp.gain.setValueAtTime(0, at)
      amp.gain.linearRampToValueAtTime(gain, at + Math.min(attack, real))
      amp.gain.setValueAtTime(gain, Math.max(at + attack, at + real - release))
      amp.gain.linearRampToValueAtTime(0, at + real)
      const panner = new StereoPannerNode(context, { pan })
      source.connect(highpass).connect(lowpass).connect(amp).connect(panner)
      panner.connect(dry)
      panner.connect(new GainNode(context, { gain: wet })).connect(send)
      source.start(at, skip * rate)
      source.stop(at + real + 0.01)
    }
    events.push({ start, length: real, build })
  }
  /** An excerpt of a field recording. */
  const clip = (name, at, length, options = {}) => place(clips[name][0].buffer, at, length, options)

  // Where each section sits on the stage.
  const seats = { violins: -0.5, quietViolins: -0.5, tremolo: -0.45, violas: 0.15, cellos: 0.25, quietCellos: 0.2, spiccato: 0.2, bass: 0.1, horns: -0.3, trombones: 0.2, piano: -0.15 }
  let turn = 0
  /** Notes of a section, each from the nearest recording. Nobody in it plays quite together. */
  function play(section, notes, at, length, gain, options = {}) {
    for (const note of [notes].flat()) {
      const near = Math.min(...clips[section].map((take) => Math.abs(take.note - note)))
      const takes = clips[section].filter((take) => Math.abs(take.note - note) === near)
      const take = takes[turn++ % takes.length]
      place(take.buffer, Math.max(0, at + (random() - 0.5) * 0.014), length, {
        rate: 2 ** ((note - take.note) / 12),
        gain: gain * (0.92 + random() * 0.16),
        pan: seats[section] ?? 0,
        attack: 0.012,
        release: 0.3,
        wet: 0.45,
        ...options,
      })
    }
  }
  const short = (notes, at, gain, options) => play('spiccato', notes, at, 0.7, gain, { release: 0.3, attack: 0.002, ...options })
  const drum = (note, at, gain) => play('timpani', note, at, 2.6, gain, { release: 1.6, attack: 0.001, wet: 0.5 })
  /** A roll and a cymbal that arrive together at a moment. */
  function arrive(at, length, gain) {
    play('roll', 38, at - length, length + 0.03, gain, { attack: length * 0.95, release: 0.03 })
    clip('swell', at - Math.min(length, 3.9), Math.min(length, 3.9) + 0.4, { gain: gain * 0.6, skip: 3.9 - Math.min(length, 3.9), attack: length * 0.5, release: 0.4, high: 200 })
  }
  /** Something very large is lost. */
  function collapse(at, gain) {
    clip('collision', at, 5.5, { gain: gain * 2, release: 3, wet: 0.5, high: 45 })
    clip('smash', at, 3, { gain: gain * 1.5, rate: 0.7, release: 1.8, high: 45 })
    clip('tamtam', at, 7, { gain: gain * 0.6, release: 5, wet: 0.6 })
    drum(38, at, gain * 1.6)
  }

  // D minor: D is 38, 50, 62 and 74.
  // The sub-computer. An air raid siren takes up speed while doors fall shut.
  const drone = (at, length, gain) => {
    play('bass', 38, at, length, gain * 0.55, { release: 1 })
    play('cellos', 38, at, length, gain * 0.5, { release: 1 })
  }
  clip('kill', 0, 1.4, { gain: 0.8, rate: 0.75 })
  collapse(0.02, 0.5)
  clip('siren', 0, 8.4, { gain: 0.42, attack: 0.5, release: 4.4, wet: 0.7, high: 180 })
  drone(0.05, 4.6, 0.4)
  play('tremolo', [74, 75], 0.4, 4, 0.2, { attack: 3, release: 0.4 })
  for (let n = 1; n <= 6; n++) {
    const at = (n * beats.password) / 6.72
    clip('door', at, 1.6, { gain: 0.85, rate: 1.04 - n * 0.05, release: 1, pan: n / 3.5 - 1, wet: 0.5, high: 50 })
    drum(38, at, 0.35)
  }

  // The password. It is dialled, and each digit falls into its lock.
  const p = beats.password
  clip('emissions', p, 5, { gain: 0.14, low: 5000, attack: 0.4, release: 1 })
  clip('modem', p + 0.2, 1.75, { gain: 0.3, release: 0.1, wet: 0.2, high: 300 })
  play('tremolo', [62, 69], p, 4.2, 0.16, { attack: 1.5 })
  drone(p, 4.5, 0.26)
  const run = [50, 51, 53, 55, 57, 58, 60, 62, 63, 65, 67, 69]
  found.forEach((at, n) => {
    clip(n < 12 ? 'relay' : 'knocker', p + at, 0.4, { gain: n < 12 ? 0.35 : 0.6, rate: 1.1, release: 0.1, pan: ((n % 8) - 3.5) / 6 })
    if (n < 12) short(run[n], p + at, 0.4)
    else {
      short([57 + n - 12, 45 + n - 12], p + at, 0.8)
      drum(45, p + at, 0.4 + (n - 12) * 0.08)
    }
  })
  clip('kill', p + 3.6, 1.4, { gain: 0.9, rate: 0.75 })
  play('trombones', [38, 44, 50], p + 3.6, 1.1, 0.4, { release: 0.7 })
  play('horns', [56, 62], p + 3.6, 1.1, 0.36, { release: 0.7 })
  drum(38, p + 3.6, 0.8)

  // The map. It walks from one part of the system to the next, and does not hurry.
  const m = beats.map
  const steps = [38, 38, 50, 38, 39, 38, 45, 44]
  for (let n = 0; n < 29; n++) {
    const way = n / 29
    short(steps[n % 8], m + n * 0.2, 0.45 + way * 0.35)
    if (n >= 14) short(steps[n % 8] + 12, m + n * 0.2, 0.2 + way * 0.25)
    if (n % 4 === 0) drum(38, m + n * 0.2, 0.4 + way * 0.25)
  }
  clip('modem', m + 0.1, 2.3, { gain: 0.13, skip: 3.6, attack: 0.1, release: 1, wet: 0.5, high: 300 })
  entered.forEach((at, n) => {
    const pan = n / 3 - 0.8
    clip('breaker', m + at, 0.9, { gain: 0.6, rate: 1 - n * 0.04, release: 0.5, pan })
    clip('interference', m + at, 0.6, { gain: 0.24, skip: 3 + n * 3, release: 0.3, pan, high: 120 })
  })
  ;[[57, 0], [58, 1.6], [60, 3.2], [61, 4.8]].forEach(([note, at], n) => {
    play('horns', note, m + at, 1.75, 0.2 + n * 0.07, { attack: 0.15 })
    play('violas', note, m + at, 1.75, 0.18 + n * 0.05, { attack: 0.2 })
  })

  /** A unit is eaten: metal that gives way, sparks, and a counter that runs faster and faster. */
  function eaten(from, to, gain) {
    const length = to - from
    clip('groan', to - Math.min(length, 3.6), Math.min(length, 3.6), { gain: gain * 0.75, skip: length < 2.5 ? 3 : 0.1, rate: 0.85, attack: 0.3, release: 0.05, wet: 0.6 })
    clip('creak', from, length, { gain: gain * 0.4, rate: 0.6, attack: 0.2, release: 0.1, wet: 0.7, pan: -0.4 })
    clip('weld', from + 0.1, Math.min(length - 0.1, 4.2), { gain: gain * 0.28, attack: length * 0.6, release: 0.03, pan: 0.4 })
    clip('interference', from, length, { gain: gain * 0.4, skip: 10, attack: length * 0.8, release: 0.03, high: 100 })
    for (let t = from; t < to - 0.02; t += 0.24 * (1 - (0.8 * (t - from)) / length))
      clip('geiger', t, 0.05, { gain: gain * 0.4, skip: 0.07, release: 0.02, pan: random() * 1.4 - 0.7, wet: 0.15 })
  }
  const melchior = beats.melchior
  eaten(melchior + 0.2, beats.melchiorLost, 1.1)
  drone(melchior, 3.7, 0.34)
  ;[[62, 63], [65, 66], [68, 69], [71, 72]].forEach((pair, n) => {
    const at = melchior + n * 0.92
    play('tremolo', pair, at, 1, 0.3 + n * 0.14, { release: 0.15 })
    play('trombones', 38 + n * 2, at, 0.95, 0.26 + n * 0.12, { release: 0.15 })
    drum(38, at, 0.7 + n * 0.12)
  })
  arrive(beats.melchiorLost, 2.4, 0.42)
  collapse(beats.melchiorLost, 0.9)
  play('trombones', [38, 45], beats.melchiorLost, 1.2, 0.32, { release: 0.9 })

  // The vote. One clock in an empty room, and three refusals.
  clip('emissions', beats.motion - 0.4, 5, { gain: 0.16, low: 5000, skip: 5, attack: 0.5, release: 0.6 })
  for (let n = 0; n < 4; n++) clip('clock', beats.motion + n * 0.5, 0.45, { gain: 0.42, release: 0.2, wet: 0.7 })
  play('quietViolins', 81, beats.motion, 2, 0.1, { attack: 1.2, release: 0.05 })
  for (let n = 0; n < 3; n++) {
    const at = beats.refused + n * 0.5
    clip('buzzer', at, 0.4, { gain: 0.6, release: 0.05 })
    play('trombones', [38, 39, 50], at, 0.36, 0.34, { release: 0.1 })
    play('horns', [57, 63], at, 0.36, 0.28, { release: 0.1 })
    drum(38, at, 0.8)
    clip('door', at, 0.5, { gain: 0.45, rate: 0.8, release: 0.3 })
  }

  // The second unit. The whole orchestra, and a call in the horns.
  const b = beats.balthasar
  const figure = [38, 50, 38, 53, 51, 38, 50, 45]
  for (let n = 0; n < 16; n++) {
    const at = b + n * 0.25
    short(figure[n % 8], at, 0.75)
    short(figure[n % 8] + 12, at, 0.42)
    if ([0, 3, 6].includes(n % 8)) drum(n % 8 === 3 ? 45 : 38, at, 0.62)
  }
  for (const [note, at, length] of [[57, 0, 0.8], [62, 0.75, 0.8], [63, 1.5, 0.55], [62, 2, 0.55], [58, 2.5, 1.5]]) {
    play('horns', note, b + at, length, 0.42, { release: 0.15 })
    play('violins', note + 12, b + at, length, 0.3, { release: 0.15, attack: 0.05 })
  }
  play('violas', [53, 57], b, 2.6, 0.2)
  play('violas', [55, 58], b + 2.5, 1.7, 0.22)
  eaten(b + 0.2, beats.slowed, 0.45)

  // The code has been changed. Everything that ran now has to walk.
  const s = beats.slowed
  clip('kill', s, 1.4, { gain: 0.7, rate: 0.75 })
  clip('failing', s, 3, { gain: 0.35, attack: 0.05, release: 0.2 })
  drone(s, 3.2, 0.3)
  play('violins', 74, s, 1.6, 0.16, { attack: 0.4 })
  play('violins', 73, s + 1.5, 1.6, 0.2, { attack: 0.3 })
  for (const at of [0, 1, 2]) drum(38, s + at, 0.32)
  for (let n = 0; n < 6; n++) short(n % 2 ? 45 : 38, s + n * 0.5, 0.36)
  eaten(beats.fallen, beats.balthasarLost, 0.8)
  for (let n = 0; n < 16; n++) short([50 + Math.floor(n / 2), 38], beats.fallen + n * 0.1, 0.5 + n * 0.03)
  play('tremolo', [74, 75, 80], beats.fallen, 1.6, 0.26, { attack: 1.2, release: 0.03 })
  play('trombones', [38, 44], beats.fallen, 1.6, 0.36, { attack: 1.2, release: 0.03 })
  arrive(beats.balthasarLost, 1.6, 0.5)
  collapse(beats.balthasarLost, 1)
  clip('gong', beats.balthasarLost, 7, { gain: 0.4, release: 5 })

  // Alone in the last unit. A piano remembers the tune of somebody who used to work here.
  const t = beats.terminal
  clip('emissions', t - 0.6, 14, { gain: 0.1, low: 5000, attack: 1, release: 4 })
  clip('breaker', t, 0.9, { gain: 0.35 })
  play('quietCellos', [38, 45], t - 0.2, 5.3, 0.15, { attack: 1.2, release: 0.8 })
  play('quietCellos', [43, 50], t + 4.6, 2.6, 0.15, { attack: 0.6, release: 0.6 })
  play('quietCellos', [45, 52], t + 6.7, 2.6, 0.17, { attack: 0.6, release: 0.5 })
  // The second phrase asks, and the clock answers.
  const tune = [[69, 0.3], [74, 1.25], [72, 2], [69, 2.6], [65, 3.6], [67, 4.8], [70, 5.6], [69, 6.3], [64, 7]]
  for (const [note, at] of tune) play('piano', note, t + at, 3.6, 0.34, { release: 2.4, attack: 0.002, wet: 0.6 })
  play('piano', [43, 55], t + 4.8, 2.4, 0.18, { release: 1.4, attack: 0.002, wet: 0.6 })
  play('piano', [45, 57], t + 7, 2.4, 0.18, { release: 1.4, attack: 0.002, wet: 0.6 })
  play('piano', [38, 50], t + 0.3, 5, 0.2, { release: 3, attack: 0.002, wet: 0.6 })

  // Twenty seconds: a heart, a clock, and the orchestra that comes in behind them.
  const c = beats.countdown
  const bars = [
    { root: 38, chord: [57, 62, 65], tune: [[69, 0], [74, 1.5], [72, 3], [69, 4]] },
    { root: 34, chord: [58, 62, 65], tune: [[70, 0], [74, 1.5], [77, 3], [74, 4]] },
    { root: 39, chord: [58, 63, 67], tune: [[75, 0], [79, 1.5], [77, 3], [75, 4]] },
    { root: 33, chord: [57, 61, 64], tune: [[76, 0], [81, 1.5], [82, 2.5], [81, 3]] },
  ]
  bars.forEach(({ root: low, chord, tune: line }, bar) => {
    const at = c + bar * 5
    const length = bar === 3 ? 4 : 5.15
    const end = { release: bar === 3 ? 0.03 : 0.3 }
    play(bar < 2 ? 'quietCellos' : 'cellos', [low + 12, low + 19], at, length, 0.15 + bar * 0.05, { attack: 0.3, ...end })
    play('bass', low < 34 ? low + 12 : low, at, length, 0.16 + bar * 0.08, { attack: 0.1, ...end })
    if (bar) play('violas', chord, at, length, 0.08 + bar * 0.05, { attack: 0.5, ...end })
    if (bar === 0) for (const [note, when] of line) play('piano', note, at + when, 2.4, 0.22, { release: 1.6, attack: 0.002 })
    else
      line.forEach(([note, when], n) => {
        const held = (line[n + 1]?.[1] ?? length) - when + (n + 1 < line.length ? 0.1 : 0)
        play(bar === 1 ? 'quietViolins' : 'violins', note, at + when, held, 0.14 + bar * 0.08, { attack: 0.12, release: 0.12 })
        if (bar > 1) play('horns', note - 12 > 62 ? note - 24 : note - 12, at + when, held, 0.12 + bar * 0.07, { attack: 0.06, release: 0.12 })
      })
    if (bar === 3) {
      play('trombones', [45, 52], at, length, 0.34, end)
      play('tremolo', [73, 76, 81], at, length, 0.22, { attack: 3, ...end })
    }
  })
  for (let n = 0; n < 76; n++) {
    const at = c + n * 0.25
    const { root: low } = bars[Math.floor(n / 20)]
    const base = low < 36 ? low + 12 : low
    const way = n / 76
    if (n % 4 === 0) {
      clip('heart', at, 0.75, { gain: 0.75, release: 0.1, wet: 0.08 })
      clip('clock', at, 0.7, { gain: 0.3 + way * 0.25, release: 0.3, wet: 0.5 })
    }
    if (n >= 16) short(base + [0, 7, 12, 7, low === 38 ? 15 : 16, 7, 12, 7][n % 8], at, way * 0.8)
    if (n >= 28 && [0, 3, 6].includes(n % 8)) drum(low === 39 ? 39 : low === 34 ? 46 : low === 33 ? 45 : 38, at, 0.2 + way * 0.45)
    if (n >= 60) short(base + 12 + (n % 4 === 2 ? 7 : 0), at + 0.125, way * 0.55)
  }
  clip('groan', c + 6.8, 3.4, { gain: 0.16, rate: 0.7, skip: 0.1, attack: 1, release: 1, wet: 0.9 })
  clip('creak', c + 12, 7, { gain: 0.2, rate: 0.6, attack: 1, release: 0.1, wet: 0.9, pan: 0.5 })
  clip('siren', c + 11, 8, { gain: 0.2, attack: 3, release: 0.03, low: 1800, wet: 0.8 })
  arrive(beats.held, 3.4, 0.55)

  // The key is pressed. Nobody breathes; one heart can be heard.
  clip('heart', beats.held + 0.42, 0.75, { gain: 0.8, release: 0.1, wet: 0.05 })

  // It was faster. The units come back, one chord after another, into the major.
  const step = (beats.clear - beats.purge) / 3
  const rise = [
    [34, [58, 62, 65], 74],
    [36, [60, 64, 67], 76],
    [33, [57, 61, 64], 79],
    [38, [57, 62, 66], 78],
  ]
  rise.forEach(([low, chord, top], n) => {
    const at = beats.purge + n * step
    const last = n === 3
    const length = last ? 4.4 : step + 0.12
    const end = { release: last ? 3 : 0.15 }
    play('bass', low < 34 ? low + 12 : low, at, length, 0.4, end)
    play('cellos', [low + 12, low + 19], at, length, 0.3, end)
    play('violas', chord, at, length, 0.22, end)
    play('violins', [top, top - 12], at, length, 0.34, end)
    play('horns', chord.slice(0, 2), at, length, 0.34, end)
    play('trombones', [low < 34 ? low + 12 : low, low + 12], at, length, 0.32, end)
    drum(low === 33 ? 45 : low === 34 ? 46 : low, at, 0.8)
    if (!last) {
      clip('breaker', at + step - 0.03, 0.9, { gain: 0.55, rate: 0.9 })
      for (let k = 0; k < 8; k++) short(chord[k % 3] + (k > 2 ? 12 : 0) - 12, at + (k * step) / 8, 0.5)
    }
  })
  collapse(beats.purge, 0.55)
  arrive(beats.clear, 1.4, 0.4)
  clip('kill', beats.clear, 1.4, { gain: 0.6, rate: 0.75 })
  clip('tamtam', beats.clear, 6, { gain: 0.25, release: 5 })
  play('bell', 74, beats.clear, 6, 0.24, { release: 4, attack: 0.001, wet: 0.8 })

  // The same tune, in the major, and nothing else in the room.
  const thanks = beats.thanks
  play('quietCellos', [38, 50, 57], thanks - 0.6, 6.9, 0.11, { attack: 2, release: 3 })
  play('quietViolins', 66, thanks + 1.4, 4.8, 0.08, { attack: 1.5, release: 2.5 })
  play('piano', [38, 50], thanks + 0.2, 6, 0.2, { release: 4, attack: 0.002, wet: 0.6 })
  for (const [note, at] of [[69, 0.2], [74, 1.35], [73, 2.2], [69, 2.9], [78, 4]])
    play('piano', note, thanks + at, 3.4, 0.36, { release: 2.6, attack: 0.002, wet: 0.6 })

  const stage = new AudioBuffer({ numberOfChannels: 4, length: beats.end * RATE, sampleRate: RATE })
  const groups = Map.groupBy(events, ({ start }) => Math.floor(start / 2))
  for (const group of groups.values()) {
    const from = Math.floor(Math.min(...group.map(({ start }) => start)) * RATE)
    const until = Math.min(stage.length, Math.ceil(Math.max(...group.map(({ start, length }) => start + length + 0.05)) * RATE))
    const context = new OfflineAudioContext(4, until - from, RATE)
    const merger = new ChannelMergerNode(context, { numberOfInputs: 4 })
    merger.connect(context.destination)
    const [dry, send] = [0, 2].map((first) => {
      const bus = new GainNode(context, { channelCount: 2, channelCountMode: 'explicit' })
      const splitter = new ChannelSplitterNode(context, { numberOfOutputs: 2 })
      bus.connect(splitter)
      splitter.connect(merger, 0, first)
      splitter.connect(merger, 1, first + 1)
      return bus
    })
    for (const { start, build } of group) build(context, dry, send, start - from / RATE)
    const part = await context.startRendering()
    for (let side = 0; side < 4; side++) {
      const target = stage.getChannelData(side)
      part.getChannelData(side).forEach((value, i) => (target[from + i] += value))
    }
  }

  const context = new OfflineAudioContext(2, stage.length, RATE)
  const master = new DynamicsCompressorNode(context, { threshold: -9, ratio: 2, attack: 0.02, release: 0.25, knee: 12 })
  // At the terminal the keyboard comes first, and the music takes over as the time runs out.
  const level = new GainNode(context)
  level.gain.setValueAtTime(1, beats.terminal - 0.5)
  level.gain.linearRampToValueAtTime(0.75, beats.terminal + 0.3)
  level.gain.setValueAtTime(0.75, beats.countdown + 5)
  level.gain.linearRampToValueAtTime(1, beats.held - 1)
  master.connect(level).connect(context.destination)
  const input = new GainNode(context, { gain: 0.45 })
  input.connect(master)
  const hall = new ConvolverNode(context)
  const impulse = context.createBuffer(2, 2.8 * RATE, RATE)
  for (let side = 0; side < 2; side++) {
    const data = impulse.getChannelData(side)
    let low = 0
    for (let i = Math.floor(0.018 * RATE); i < data.length; i++) {
      const at = i / RATE
      low += (0.1 + 0.5 * Math.exp(-at * 2.2)) * (random() * 2 - 1 - low)
      data[i] = low * Math.exp(-at * 2.5) * Math.min(1, (at - 0.018) / 0.02)
    }
  }
  hall.buffer = impulse
  const pair = (first) => {
    const buffer = context.createBuffer(2, stage.length, RATE)
    for (let side = 0; side < 2; side++) buffer.copyToChannel(stage.getChannelData(first + side), side)
    const source = new AudioBufferSourceNode(context, { buffer })
    source.start()
    return source
  }
  // The hall falls silent with everything else when the program is sent.
  const cut = new GainNode(context)
  cut.gain.setValueAtTime(1, beats.held)
  cut.gain.linearRampToValueAtTime(0.12, beats.held + 0.15)
  cut.gain.setValueAtTime(1, beats.purge)
  pair(0).connect(input)
  pair(2).connect(hall).connect(cut).connect(input)
  const buffer = await context.startRendering()

  const sides = [buffer.getChannelData(0), buffer.getChannelData(1)]
  let peak = 0
  for (const data of sides) for (const value of data) peak = Math.max(peak, Math.abs(value))
  const pcm = new Int16Array(buffer.length * 2)
  for (let i = 0; i < buffer.length; i++) {
    const fade = Math.min(1, (buffer.length - 1 - i) / (1.2 * RATE))
    for (let side = 0; side < 2; side++) pcm[i * 2 + side] = (sides[side][i] / peak) * fade * 0.98 * 32767
  }
  const bytes = new Uint8Array(pcm.buffer)
  let text = ''
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(text)
}

/** Reads a recording from the cache, or fetches it once. */
async function recording(id) {
  const number = id.split('_')[0]
  const file = join(cache, number + '.ogg')
  if (!existsSync(file)) {
    const url = `https://cdn.freesound.org/previews/${Math.floor(Number(number) / 1000)}/${id}-hq.ogg`
    const response = await fetch(url)
    if (!response.ok) throw Error(`${url}: ${response.status}`)
    writeFileSync(file, Buffer.from(await response.arrayBuffer()))
  }
  return readFileSync(file).toString('base64')
}

const folder = mkdtempSync(join(tmpdir(), 'magi-score-'))
app.setPath('userData', folder)
app.whenReady().then(async () => {
  mkdirSync(cache, { recursive: true })
  const recordings = []
  for (const [name, [id, from, to]] of Object.entries(field)) recordings.push({ name, from, to, data: await recording(id) })
  for (const [name, takes] of Object.entries(orchestra))
    for (const take of takes.split(' ')) {
      const [note, number] = take.split(':')
      recordings.push({ name, note: Number(note), from: 0, to: 7.5, data: await recording(number + '_2475994') })
    }
  const { beats, found, entered } = await import('../src/intrusion.ts')
  const window = new BrowserWindow({ show: false })
  await window.loadURL('data:text/html,')
  const input = JSON.stringify({ beats, found, entered, recordings, RATE })
  const pcm = Buffer.from(await window.webContents.executeJavaScript(`(${compose})(${input})`), 'base64')
  const raw = ['-f', 's16le', '-ar', String(RATE), '-ac', '2', '-i', '-']
  // Only the hardest impacts reach the ceiling, and are held under it.
  const finish = ['-af', 'volume=2dB,alimiter=limit=0.84:attack=3:release=90:level=0', '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', '4']
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...raw, ...finish, join(root, 'src/sounds/iruel.ogg')], { input: pcm })
  rmSync(folder, { recursive: true, force: true })
  app.exit(0)
}).catch((error) => {
  console.error(error)
  app.exit(1)
})
