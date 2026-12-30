// Composes src/sounds/iruel.ogg, the score of the Iruel incident. Everything in it is synthesized.
// Run with: electron scripts/score-iruel.cjs   (needs ffmpeg)
const { app, BrowserWindow } = require('electron')
const { execFileSync } = require('node:child_process')
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')

const RATE = 48000

// Runs in the page, where OfflineAudioContext is available.
async function compose({ beats, found, entered }, RATE) {
  let seed = 1995
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const note = (semitones) => 146.83 * 2 ** (semitones / 12) // from D3

  const noise = new AudioBuffer({ length: 4 * RATE, sampleRate: RATE })
  noise.getChannelData(0).forEach((_, i, data) => (data[i] = random() * 2 - 1))
  /** Every sound of the score. They are rendered in short groups, because there are thousands. */
  const events = []

  /** Puts a source on the stage: a filter that may move, an envelope, a place and some of the hall. */
  function place(make, start, length, options) {
    const { gain, attack = 0.005, release = 0.05, low = 9000, lowTo = low, high = 25, q = 0.7, pan = 0, wet = 0.25 } = options
    const build = (context, dry, send, at) => {
      const lowpass = new BiquadFilterNode(context, { type: 'lowpass', Q: q })
      lowpass.frequency.setValueAtTime(low, at)
      lowpass.frequency.exponentialRampToValueAtTime(lowTo, at + length)
      const highpass = new BiquadFilterNode(context, { type: 'highpass', frequency: high })
      const amp = new GainNode(context, { gain: 0 })
      amp.gain.setValueAtTime(0, at)
      amp.gain.linearRampToValueAtTime(gain, at + attack)
      amp.gain.setValueAtTime(gain, Math.max(at + attack, at + length - release))
      amp.gain.linearRampToValueAtTime(0, at + length)
      const panner = new StereoPannerNode(context, { pan })
      const source = make(context, at)
      source.connect(lowpass).connect(highpass).connect(amp).connect(panner)
      panner.connect(dry)
      panner.connect(new GainNode(context, { gain: wet })).connect(send)
      source.start(at)
      source.stop(at + length + 0.01)
    }
    events.push({ start, length, build })
  }
  function tone(type, hz, start, length, options) {
    const make = (context, at) => {
      const source = new OscillatorNode(context, { type, frequency: hz, detune: options.detune ?? 0 })
      if (options.to) {
        source.frequency.setValueAtTime(hz, at)
        source.frequency.exponentialRampToValueAtTime(options.to, at + (options.glide ?? length))
      }
      return source
    }
    place(make, start, length, options)
  }
  const hiss = (start, length, options) =>
    place(
      (context) => new AudioBufferSourceNode(context, { buffer: noise, loop: true, playbackRate: options.rate ?? 1 }),
      start,
      length,
      options,
    )
  /** Strings: detuned saws across the stage. */
  const strings = (semitones, at, length, gain, options = {}) =>
    [-9, 0, 8].forEach((detune, i) =>
      tone('sawtooth', note(semitones), at, length, { gain: gain / 3, detune, pan: (i - 1) * 0.6, wet: 0.45, ...options }),
    )
  const bell = (semitones, at, gain, length = 2.6) =>
    [[1, 1], [2, 0.42], [3.01, 0.2], [5.4, 0.07]].forEach(([ratio, share]) =>
      tone('sine', note(semitones) * ratio, at, length / Math.sqrt(ratio), {
        gain: gain * share, release: (length / Math.sqrt(ratio)) * 0.97, wet: 0.7,
      }),
    )
  const drum = (at, gain, hz = 130) => {
    tone('triangle', hz, at, 0.5, { to: hz * 0.42, glide: 0.22, gain, release: 0.42, wet: 0.3 })
    hiss(at, 0.07, { gain: gain * 0.35, release: 0.06, low: 1800, wet: 0.3 })
  }
  const impact = (at, gain) => {
    tone('triangle', 104, at, 2.2, { to: 36, glide: 1.4, gain, release: 1.9, wet: 0.35 })
    hiss(at, 1.4, { gain: gain * 0.5, release: 1.35, low: 3200, lowTo: 180, wet: 0.7 })
    tone('sawtooth', 61, at, 0.7, { to: 36, gain: gain * 0.4, release: 0.6, low: 900, wet: 0.5 })
  }
  /** The heart of whoever is typing. */
  const heart = (at, gain) => {
    tone('triangle', 96, at, 0.22, { to: 58, gain, release: 0.18, wet: 0.08 })
    tone('triangle', 84, at + 0.2, 0.26, { to: 52, gain: gain * 0.75, release: 0.22, wet: 0.08 })
  }
  /** The Angel at work: torn grains that come closer together. */
  function corrosion(from, to, gain, first, last) {
    for (let t = from; t < to; ) {
      const way = (t - from) / (to - from)
      const length = 0.008 + random() * 0.035
      const pan = random() * 1.6 - 0.8
      if (random() < 0.6)
        hiss(t, length, { gain: gain * (0.5 + random()), high: 500 + random() * 2500, low: 6500, release: 0.004, pan, rate: 0.4 + random(), wet: 0.2 })
      else
        tone('square', 120 + random() * 1700, t, length, { gain: gain * 0.35, release: 0.004, pan, low: 5000, wet: 0.2 })
      t += (0.5 + random()) / (first + (last - first) * way)
    }
  }

  // The sub-computer: a siren of two voices that rub against each other.
  impact(0, 0.7)
  for (let t = 0.1; t < beats.password - 0.3; t += 0.8)
    for (const [hz, pan] of [[415, -0.5], [440, 0.5]])
      tone('sawtooth', hz, t, 0.56, { to: hz * 1.33, glide: 0.4, gain: 0.13, low: 2100, attack: 0.02, release: 0.08, pan, wet: 0.5 })
  for (let n = 1; n <= 6; n++) {
    const at = (n * beats.password) / 6.72
    hiss(at, 0.3, { gain: 0.24, low: 6000, lowTo: 300, release: 0.25, pan: n / 3.5 - 1 })
    tone('square', 260 - n * 24, at, 0.12, { gain: 0.1, low: 1600, release: 0.08 })
  }

  // The password: a counter that runs, and a string that tightens with every digit.
  const p = beats.password
  strings(-24, p, beats.map - p, 0.2, { low: 260, lowTo: 700, attack: 0.3 })
  const scale = [0, 3, 5, 7, 10]
  for (let t = p; t < p + found[15]; t += 1 / 16)
    tone('square', note(36 + Math.floor(random() * 12)), t, 0.014, { gain: 0.022, low: 7000, pan: random() - 0.5, wet: 0.1 })
  found.forEach((at, n) => {
    const step = 12 + scale[n % 5] + 12 * Math.floor(n / 5)
    tone('triangle', note(step), p + at, 0.3, { gain: n < 12 ? 0.14 : 0.22, release: 0.28, wet: 0.5 })
    if (n >= 12) drum(p + at, 0.35, 120)
  })
  for (const step of [0, 1, 6, 12]) strings(step, p + 3.6, 0.9, 0.16, { low: 2400, lowTo: 500, release: 0.7 })
  impact(p + 3.6, 0.4)

  // The map: a machine that has started to walk.
  const m = beats.map
  for (let n = 0; m + n * 0.2 < beats.melchior - 0.1; n++) {
    const step = [-12, -12, 0, -12, -11, -12, -5, -6][n % 8]
    tone('sawtooth', note(step - 12), m + n * 0.2, 0.17, { gain: 0.2, low: 260 + n * 32, lowTo: 160, q: 4, release: 0.08, wet: 0.12 })
    if (n % 4 === 0) drum(m + n * 0.2, 0.3)
  }
  entered.forEach((at, n) => {
    tone('sawtooth', 1500, m + at, 0.4, { to: 110, gain: 0.09, low: 4500, lowTo: 500, release: 0.25, pan: n / 3 - 0.8, wet: 0.5 })
    tone('triangle', note(12 + n * 2), m + at, 0.5, { gain: 0.12, release: 0.45, wet: 0.6 })
  })

  // MELCHIOR falls.
  const fall = (from, to, base, gain) => {
    corrosion(from, to, gain, 14, 60)
    for (const step of [0, 1, 6, 7]) strings(base + step, from, to - from, 0.15, { low: 300, lowTo: 3200, attack: (to - from) * 0.8, release: 0.03 })
    hiss(from, to - from, { gain: 0.12, low: 400, lowTo: 7000, high: 300, attack: (to - from) * 0.95, release: 0.02 })
    impact(to, 0.95)
  }
  fall(beats.melchior + 0.3, beats.melchiorLost, -12, 0.1)
  for (let t = beats.melchior; t < beats.melchiorLost - 0.2; t += 0.6) drum(t, 0.4)

  // The vote: nothing but a counter, and three refusals.
  tone('sine', note(-24), beats.melchiorLost, beats.balthasar - beats.melchiorLost, { gain: 0.24, attack: 0.5, release: 0.4 })
  for (let t = beats.motion; t < beats.refused - 0.1; t += 0.5) tone('sine', 988, t, 0.09, { gain: 0.12, release: 0.05, wet: 0.5 })
  for (let n = 0; n < 3; n++) {
    const at = beats.refused + n * 0.5
    for (const hz of [92.5, 98, 185]) tone('square', hz, at, 0.32, { gain: 0.13, low: 1300, release: 0.03, wet: 0.35 })
    drum(at, 0.6, 80)
  }

  // BALTHASAR: drums and a figure that keeps turning over itself.
  const b = beats.balthasar
  const figure = [0, 0, 3, 0, 5, 3, 1, 0]
  for (let n = 0; b + n * 0.25 < beats.balthasarLost - 0.05; n++) {
    const t = b + n * 0.25
    const slow = t >= beats.slowed && t < beats.fallen
    if (slow && n % 2) continue
    strings(figure[n % 8] + (t >= beats.fallen ? 1 : 0), t, slow ? 0.4 : 0.2, 0.19, { low: slow ? 500 : 1700, release: 0.08 })
    if (slow ? n % 8 === 0 : [0, 3, 6].includes(n % 8)) drum(t, slow ? 0.3 : 0.55)
    if (!slow && n % 2) hiss(t, 0.04, { gain: 0.07, high: 5000, low: 12000, release: 0.03 })
  }
  corrosion(b + 0.3, beats.slowed, 0.07, 16, 34)
  corrosion(beats.slowed, beats.fallen, 0.035, 5, 5)
  tone('sine', 1100, beats.slowed, 0.6, { to: 300, gain: 0.1, release: 0.3, wet: 0.7 })
  fall(beats.fallen, beats.balthasarLost, -5, 0.11)

  // Alone in the last unit: the mother's theme, far away and in the minor.
  const theme = [[7, 0], [12, 1.05], [10, 1.75], [7, 2.45], [3, 3.5]]
  const pad = (steps, at, length, gain, options) =>
    steps.forEach((step) => strings(step, at, length, gain, { low: 700, attack: 0.9, release: 1.2, wet: 0.8, ...options }))
  pad([-24, -12, -5], beats.terminal - 0.4, 6, 0.12)
  for (const [step, at] of theme) bell(step, beats.terminal + 0.6 + at * 0.95, 0.13)

  // Twenty seconds. Two beats a second, so that the clock and the heart are the drums.
  const c = beats.countdown
  const roots = [0, -4, 1, 3]
  for (let n = 0; n < 76; n++) {
    const t = c + n * 0.25
    const way = n / 76
    const root = roots[Math.min(3, Math.floor(n / 20))]
    const steps = [0, 7, 12, 7, 3, 7, 15, 7]
    strings(root + steps[n % 8] - 12, t, 0.19, 0.1 + way * 0.12, { low: 700 + way * 3200, release: 0.07, wet: 0.3 })
    if (n % 4 === 0) {
      heart(t, 0.55)
      tone('square', n >= 56 ? 1568 : 1175, t, n >= 56 ? 0.13 : 0.06, { gain: 0.05 + way * 0.07, low: 6000, release: 0.03, wet: 0.35 })
    }
    if (n >= 20 && [0, 3, 6].includes(n % 8)) drum(t, 0.32 + way * 0.3)
    if (n >= 40) hiss(t, 0.035, { gain: 0.05 + way * 0.04, high: 6000, low: 13000, release: 0.03, pan: n % 2 ? 0.4 : -0.4 })
    if (n >= 60) drum(t + 0.125, 0.25, 140)
  }
  roots.forEach((root, n) => {
    const length = n === 3 ? 4 : 5
    for (const step of [-24, -12, -5, 0]) strings(root + step, c + n * 5, length, 0.07 + n * 0.025, { low: 500 + n * 500, attack: 0.4, release: 0.05 })
  })
  corrosion(c + 7, beats.held, 0.035, 6, 30)
  tone('sawtooth', 220, beats.held - 7, 7, { to: 880, gain: 0.1, attack: 6, release: 0.01, low: 1200, lowTo: 5000, wet: 0.4 })
  hiss(beats.held - 5, 5, { gain: 0.16, low: 500, lowTo: 11000, high: 400, attack: 4.9, release: 0.005 })

  // The key is pressed. One second in which nobody breathes.
  drum(beats.held, 0.3, 70)
  tone('sine', 3136, beats.held, beats.purge - beats.held, { gain: 0.018, attack: 0.2, release: 0.02, wet: 0.1 })
  heart(beats.held + 0.62, 0.7)

  // It was faster. The units come back, each one a step higher.
  const step = (beats.clear - beats.purge) / 3
  impact(beats.purge, 0.9)
  ;[[-12, 0, 4, 7], [-10, 2, 5, 9], [-5, 4, 7, 11]].forEach((chord, n) => {
    const at = beats.purge + n * step
    for (const s of chord) strings(s, at, step + 0.05, 0.17, { low: 900 + n * 900, lowTo: 3500 + n * 1500, attack: 0.02, release: 0.08, wet: 0.6 })
    drum(at, 0.6)
    for (let k = 0; k < 8; k++) tone('triangle', note(chord[1 + (k % 3)] + 12 * (1 + Math.floor(k / 3))), at + (k * step) / 8, 0.2, { gain: 0.1, release: 0.18, wet: 0.6 })
  })
  impact(beats.clear, 0.6)
  for (const s of [-24, -12, 0, 4, 7, 12, 16]) strings(s, beats.clear, 3.6, 0.13, { low: 4200, lowTo: 600, attack: 0.03, release: 2.6, wet: 0.8 })
  ;[12, 16, 19, 24].forEach((s, n) => bell(s, beats.clear + n * 0.12, 0.1, 3))

  // The mother's theme again, in the major, and nothing else in the room.
  pad([-24, -12, -5, 4], beats.thanks - 0.5, 6.6, 0.06, { low: 480, attack: 2, release: 3 })
  ;[[7, 0.2], [12, 1.4], [11, 2.2], [7, 3], [16, 4.1]].forEach(([s, at], n) => bell(s, beats.thanks + at, n === 4 ? 0.12 : 0.14, 3))

  const stage = new AudioBuffer({ numberOfChannels: 4, length: beats.end * RATE, sampleRate: RATE })
  const groups = Map.groupBy(events, ({ start, length }) => Math.floor(start) + (length > 1.5 ? ' long' : ''))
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
  const master = new DynamicsCompressorNode(context, { threshold: -14, ratio: 3.5, attack: 0.004, release: 0.18 })
  // Small speakers have no deep bass: it is turned down, and driven so that its overtones carry it.
  const input = new BiquadFilterNode(context, { type: 'lowshelf', frequency: 170, gain: -8 })
  const curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * 2.2) / 1.6)
  const drive = new WaveShaperNode(context, { curve, oversample: '4x' })
  const floor = new BiquadFilterNode(context, { type: 'highpass', frequency: 42 })
  input.connect(drive).connect(floor).connect(master)
  // At the terminal the keyboard comes first, and the music takes over as the time runs out.
  const level = new GainNode(context)
  level.gain.setValueAtTime(1, beats.terminal - 0.5)
  level.gain.linearRampToValueAtTime(0.5, beats.terminal + 0.3)
  level.gain.setValueAtTime(0.5, beats.countdown + 5)
  level.gain.linearRampToValueAtTime(0.85, beats.held - 1)
  level.gain.setValueAtTime(1, beats.purge)
  master.connect(level).connect(context.destination)
  const impulse = context.createBuffer(2, 3.2 * RATE, RATE)
  const hall = new ConvolverNode(context)
  for (let side = 0; side < 2; side++) {
    const data = impulse.getChannelData(side)
    let low = 0
    for (let i = 0.02 * RATE; i < data.length; i++) {
      const t = i / RATE
      low += (0.08 + 0.5 * Math.exp(-t * 2.6)) * (random() * 2 - 1 - low)
      data[i] = low * Math.exp(-t * 2)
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
  pair(0).connect(input)
  // The hall falls silent with everything else when the program is sent.
  const echo = new GainNode(context)
  echo.gain.setValueAtTime(1, beats.held)
  echo.gain.linearRampToValueAtTime(0.12, beats.held + 0.12)
  echo.gain.setValueAtTime(1, beats.purge)
  pair(2).connect(hall)
  hall.connect(echo).connect(input)
  const buffer = await context.startRendering()
  const sides = [buffer.getChannelData(0), buffer.getChannelData(1)]
  let peak = 0
  for (const data of sides) for (const value of data) peak = Math.max(peak, Math.abs(value))
  const pcm = new Int16Array(buffer.length * 2)
  for (let i = 0; i < buffer.length; i++)
    for (let side = 0; side < 2; side++) pcm[i * 2 + side] = (sides[side][i] / peak) * 0.8 * 32767
  const bytes = new Uint8Array(pcm.buffer)
  let text = ''
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(text)
}

app.whenReady().then(async () => {
  const { beats, found, entered } = await import('../src/intrusion.ts')
  const window = new BrowserWindow({ show: false })
  await window.loadURL('about:blank')
  const call = `(${compose})(${JSON.stringify({ beats, found, entered })}, ${RATE})`
  const folder = mkdtempSync(join(tmpdir(), 'magi-score-'))
  const raw = join(folder, 'score.pcm')
  writeFileSync(raw, Buffer.from(await window.webContents.executeJavaScript(call), 'base64'))
  const output = join(__dirname, '../src/sounds/iruel.ogg')
  const input = ['-f', 's16le', '-ar', String(RATE), '-ac', '2', '-i', raw]
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...input, '-c:a', 'libvorbis', '-q:a', '3', '-map_metadata', '-1', output])
  rmSync(folder, { recursive: true })
  app.quit()
}).catch((error) => {
  console.error(error)
  app.exit(1)
})
