// Mixes the built-in cues in src/sounds from CC0 field recordings.
// Run with: electron scripts/mix-sounds.cjs   (needs ffmpeg and, the first time, a network)
// Sources and credits: src/sounds/NOTICE.txt
const { app, BrowserWindow } = require('electron')
const { execFileSync } = require('node:child_process')
const { existsSync, mkdirSync, mkdtempSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')

const root = join(__dirname, '..')
const cache = join(root, '.cache/sounds')
const RATE = 48000
const sources = {
  beeps: '812488_13017680',
  drive: '637063_14036559',
  teletype: '483336_2524442',
  contactor: '807384_5365416',
  horn: '438717_2524442',
  sonar: '493162_9159316',
  breaker: '886834_19512113',
  buzzer: '882932_19512113',
}

// Runs in the page, where OfflineAudioContext is available.
async function mix(encoded, RATE) {
  const clips = {}
  const decoder = new OfflineAudioContext(2, 1, RATE)
  for (const [name, data] of Object.entries(encoded)) {
    clips[name] = await decoder.decodeAudioData(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer)
  }
  let seed = 1995
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32

  /** A large concrete hall: 25 ms of air, then a dark, diffuse decay. */
  function hall(context) {
    const length = 3.4 * RATE
    const impulse = context.createBuffer(2, length, RATE)
    for (let side = 0; side < 2; side++) {
      const data = impulse.getChannelData(side)
      let low = 0
      for (let i = 0.025 * RATE; i < length; i++) {
        const t = i / RATE
        low += (0.06 + 0.42 * Math.exp(-t * 2.4)) * (random() * 2 - 1 - low)
        data[i] = low * Math.exp(-t * 2.1) * Math.min(1, (t - 0.025) / 0.03)
      }
    }
    return impulse
  }

  async function cue({ seconds, level, loop, score }) {
    const total = loop ? seconds * 2 : seconds
    const context = new OfflineAudioContext(2, total * RATE, RATE)
    const dry = context.createGain()
    const send = context.createGain()
    const reverb = context.createConvolver()
    reverb.buffer = hall(context)
    dry.connect(context.destination)
    send.connect(reverb).connect(context.destination)

    function route(node, { at, gain = 1, pan = 0, wet = 0.3, high = 30, low = 14000, length, attack = 0.002, release = 0.02 }) {
      const highpass = new BiquadFilterNode(context, { type: 'highpass', frequency: high, Q: 0.5 })
      const lowpass = new BiquadFilterNode(context, { type: 'lowpass', frequency: low, Q: 0.5 })
      const amp = context.createGain()
      const panner = new StereoPannerNode(context, { pan })
      const echo = new GainNode(context, { gain: wet })
      amp.gain.setValueAtTime(0, at)
      amp.gain.linearRampToValueAtTime(gain, at + attack)
      amp.gain.setValueAtTime(gain, Math.max(at + attack, at + length - release))
      amp.gain.linearRampToValueAtTime(0, at + length)
      node.connect(highpass).connect(lowpass).connect(amp).connect(panner)
      panner.connect(dry)
      panner.connect(echo).connect(send)
    }
    const kit = {
      /** An excerpt of a recording; `rate` is tape speed, so it moves pitch as well. */
      clip(name, from, length, options) {
        const rate = options.rate ?? 1
        const source = context.createBufferSource()
        source.buffer = clips[name]
        source.playbackRate.value = rate
        route(source, { ...options, length: length / rate })
        source.start(options.at, from, length + 0.05)
      },
      /** A slow, dark swell of stacked fifths under the recordings. */
      swell(at, attack, length, gain, notes = [55, 73.4, 110, 146.8, 220]) {
        for (const [n, hz] of notes.entries()) {
          for (const drift of [-0.35, 0.35]) {
            const tone = new OscillatorNode(context, { type: 'triangle', frequency: hz, detune: drift * 14 })
            route(tone, {
              at, length, attack, release: length - attack, gain: gain / (4 + n),
              pan: drift, wet: 0.7, low: 900,
            })
            tone.start(at)
            tone.stop(at + length)
          }
        }
      },
      contact(at, options = {}) {
        const takes = [13.2, 15.54, 16.73, 17.58, 19.05]
        const from = takes[Math.floor(random() * takes.length)] - 0.004
        kit.clip('contactor', from, 0.1, { at, gain: 0.5, high: 120, low: 6500, ...options, release: 0.07 })
      },
      slam(at, options = {}) {
        kit.clip('contactor', 90.5, 0.42, { at, gain: 1, rate: 0.8, low: 5000, wet: 0.5, release: 0.3, ...options })
      },
    }
    for (const start of loop ? [0, seconds] : [0]) {
      seed = 1995
      score(kit, start)
    }
    const rendered = await context.startRendering()
    const first = loop ? seconds * RATE : 0
    const sides = [0, 1].map((side) => rendered.getChannelData(side).slice(first))

    // Level by the loudest 300 ms above the bass, which small speakers lose and ears
    // discount. Keep peaks under -1 dB and end in silence.
    const count = sides[0].length
    const span = 0.3 * RATE
    let energy = 0
    let loudest = 0
    let peak = 0
    const power = new Float64Array(count)
    let bass = 0
    for (let i = 0; i < count; i++) {
      const middle = (sides[0][i] + sides[1][i]) / 2
      bass += 0.035 * (middle - bass)
      power[i] = (middle - bass) ** 2
      energy += power[i] - (i >= span ? power[i - span] : 0)
      loudest = Math.max(loudest, energy)
      peak = Math.max(peak, Math.abs(sides[0][i]), Math.abs(sides[1][i]))
    }
    const scale = Math.min(level / Math.sqrt(loudest / span), 0.89 / peak)
    const out = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) {
      const fade = loop ? 1 : Math.min(1, (count - 1 - i) / (0.6 * RATE))
      out[2 * i] = sides[0][i] * scale * fade
      out[2 * i + 1] = sides[1][i] * scale * fade
    }
    let binary = ''
    const bytes = new Uint8Array(out.buffer)
    for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(binary)
  }

  const cues = {
    // Follows the timeline in src/Boot.tsx: power, memory, units, disk, drawing, ready.
    startup: {
      seconds: 11, level: 0.13,
      score(k) {
        const pip = (at, options) => k.clip('beeps', 4.525, 0.05, { at, gain: 0.22, low: 6000, wet: 0.35, ...options })
        const type = (at, length, from) =>
          k.clip('teletype', from, length, { at, gain: 1.3, high: 200, low: 5000, wet: 0.15, attack: 0.01, release: 0.03 })
        const seek = (at, rate, length = 0.34) =>
          k.clip('drive', 4.9, length, { at, rate, gain: 2.6, high: 70, wet: 0.15, release: 0.08 })
        k.slam(0, { gain: 1.1 })
        k.clip('drive', 0, 4.75, { at: 0.05, gain: 7, high: 150, wet: 0.2, attack: 0.05, release: 0.9 })
        // The disk keeps turning under everything until the panel is up.
        k.clip('drive', 8, 6.6, { at: 3.6, gain: 1.8, high: 50, low: 5000, wet: 0.1, attack: 1, release: 1.6 })
        type(0.7, 0.26, 3.6)
        for (let n = 0; n < 12; n++) k.contact(1.1 + n * 0.071, { gain: 0.42, low: 4500, wet: 0.15 })
        pip(1.97)
        for (const [n, pan] of [0.5, 0, -0.5].entries()) {
          type(2.15 + n * 0.45, 0.25, 4.1 + n * 0.5)
          k.contact(2.45 + n * 0.45, { gain: 0.8, pan, low: 5000 })
        }
        type(3.5, 0.24, 5.8)
        type(3.85, 0.12, 6.4)
        // Head movements during the stalls of the progress bar.
        seek(4, 1.05)
        seek(4.22, 0.92)
        seek(4.62, 1.1)
        seek(4.78, 0.95)
        seek(5.12, 1)
        type(5.4, 0.1, 7)
        k.slam(5.62, { gain: 0.7, rate: 0.8 })
        // Plotting: one tick per step of the outlines, a softer run while each unit is painted.
        for (let n = 0; n < 8; n++) k.contact(5.8 + n * 0.045, { gain: 0.35, low: 4000 })
        for (const [n, pan] of [0.5, 0, -0.5].entries()) {
          const start = 6.1 + n * 0.6
          for (let step = 0; step < 9; step++) k.contact(start + step * 0.044, { gain: 0.3, pan, low: 4000 })
          k.clip('teletype', 8 + n, 0.42, { at: start + 0.4, gain: 0.8, pan, high: 250, low: 3200, wet: 0.2, release: 0.04 })
          k.contact(start + 0.84, { gain: 0.7, pan })
          k.clip('beeps', 1.12, 0.09, { at: start + 0.84, pan, gain: 0.2, low: 5000, wet: 0.35, release: 0.03 })
        }
        k.slam(8.25, { gain: 0.8 })
        pip(8.6)
        pip(8.72)
        k.clip('beeps', 1.12, 0.22, { at: 8.84, gain: 0.24, low: 5000, wet: 0.6, release: 0.08 })
      },
    },
    // Return key, the proposal typed down the line, the carriage bell.
    submit: {
      seconds: 2.6, level: 0.12,
      score(k) {
        k.slam(0, { gain: 0.55, rate: 1.1, wet: 0.2 })
        k.clip('teletype', 5, 0.62, { at: 0.07, gain: 1.5, high: 150, low: 6000, wet: 0.2, release: 0.05 })
        k.clip('beeps', 4.525, 0.05, { at: 0.76, gain: 0.2, wet: 0.5 })
        k.clip('beeps', 5.035, 0.05, { at: 0.86, gain: 0.2, wet: 0.5 })
      },
    },
    vote: {
      seconds: 1.7, level: 0.11,
      score(k) {
        k.contact(0, { gain: 1.1, rate: 0.85, low: 5000, wet: 0.4 })
        k.clip('beeps', 1.12, 0.22, { at: 0.03, gain: 0.42, low: 6000, wet: 0.7, release: 0.09 })
      },
    },
    // Equipment tones brought by tape speed to an open fifth and octave.
    approved: {
      seconds: 4.6, level: 0.13,
      score(k) {
        k.slam(0, { gain: 0.8 })
        k.clip('beeps', 64.12, 0.12, { at: 0.08, rate: 0.587, gain: 0.5, low: 5000, wet: 0.7, release: 0.05 })
        k.clip('beeps', 64.38, 0.11, { at: 0.3, rate: 0.879, gain: 0.45, low: 5000, wet: 0.8, release: 0.05 })
        k.clip('beeps', 91.82, 0.31, { at: 0.44, rate: 0.7475, gain: 0.3, low: 5000, wet: 1.1, release: 0.18 })
        k.swell(0.05, 0.5, 4, 0.3)
      },
    },
    rejected: {
      seconds: 3.8, level: 0.12,
      score(k) {
        for (const [at, length] of [[0, 0.3], [0.5, 0.58]]) {
          k.slam(at, { gain: 1.2, rate: 0.6 })
          k.clip('beeps', 86.32, length, { at: at + 0.02, rate: 0.66, gain: 0.5, low: 3200, wet: 0.5, release: 0.05 })
          k.clip('buzzer', 1.5, length * 1.05, { at: at + 0.02, rate: 0.7, gain: 0.3, low: 2600, wet: 0.4, release: 0.05 })
        }
        k.swell(0, 0.05, 3.2, 0.26, [51.9, 73.4, 103.8])
      },
    },
    deadlock: {
      seconds: 6, level: 0.095,
      score(k) {
        k.slam(0, { gain: 0.9 })
        k.clip('horn', 1, 3.62, { at: 0.12, gain: 3.2, high: 140, rate: 0.94, wet: 0.7, release: 0.12 })
        k.swell(0, 0.6, 5.4, 0.22, [51.9, 73.4, 103.8])
      },
    },
    pending: {
      seconds: 5, level: 0.1,
      score(k) {
        k.contact(0, { gain: 0.7 })
        k.clip('sonar', 0.21, 0.85, { at: 0.04, gain: 0.5, wet: 0.9, release: 0.3 })
        k.clip('sonar', 0.21, 0.85, { at: 1.5, gain: 0.24, wet: 1.4, low: 2500, release: 0.3 })
        k.swell(0, 1, 4.6, 0.16)
      },
    },
    error: {
      seconds: 4.8, level: 0.14,
      score(k) {
        k.clip('beeps', 64.1, 1.62, { at: 0, rate: 1.19, gain: 0.75, low: 7000, wet: 0.5, release: 0.02 })
        k.slam(1.4, { gain: 1.5, rate: 0.6 })
        k.clip('breaker', 0, 2.3, { at: 1.4, gain: 0.8, wet: 0.3, release: 0.8 })
      },
    },
    // Twelve seconds of a machine room at work.
    deliberation: {
      seconds: 12, level: 0.032, loop: true,
      score(k, start) {
        // Overlapping halves hide the joins of the drive recording.
        for (const [at, from] of [[0, 8], [6, 9.5]]) {
          k.clip('drive', from, 7, { at: start + at, gain: 1.6, high: 50, low: 5000, wet: 0.1, attack: 1, release: 1 })
        }
        for (const [at, from, length, pan] of [[1.2, 4.2, 1.1, -0.5], [4.7, 7.1, 0.7, 0.4], [7.4, 9.3, 1.6, -0.2], [10.3, 6.2, 0.8, 0.6]]) {
          k.clip('teletype', from, length, { at: start + at, pan, gain: 0.32, high: 200, low: 2800, wet: 0.5, attack: 0.08, release: 0.15 })
        }
        for (let n = 0; n < 16; n++) {
          k.contact(start + 0.1 + random() * 11.6, { pan: random() * 1.6 - 0.8, gain: 0.1 + random() * 0.14, low: 3000, wet: 0.8 })
        }
        for (const [at, pan] of [[0.5, 0.5], [3.5, 0], [6.5, -0.5], [9.5, 0]]) {
          k.clip('beeps', 4.525, 0.05, { at: start + at, pan, gain: 0.1, low: 4000, wet: 1.2 })
        }
      },
    },
  }
  return Object.fromEntries(await Promise.all(Object.entries(cues).map(async ([name, c]) => [name, await cue(c)])))
}

app.setPath('userData', mkdtempSync(join(tmpdir(), 'magi-mix-')))
app.whenReady().then(async () => {
  mkdirSync(cache, { recursive: true })
  const encoded = {}
  for (const [name, id] of Object.entries(sources)) {
    const number = id.split('_')[0]
    const file = join(cache, number + '.ogg')
    if (!existsSync(file)) {
      const url = `https://cdn.freesound.org/previews/${Math.floor(Number(number) / 1000)}/${id}-hq.ogg`
      const response = await fetch(url)
      if (!response.ok) throw Error(`${url}: ${response.status}`)
      writeFileSync(file, Buffer.from(await response.arrayBuffer()))
    }
    encoded[name] = require('node:fs').readFileSync(file).toString('base64')
  }
  const window = new BrowserWindow({ show: false })
  await window.loadURL('data:text/html,')
  const mixed = await window.webContents.executeJavaScript(`(${mix})(${JSON.stringify(encoded)}, ${RATE})`)
  for (const [name, data] of Object.entries(mixed)) {
    const output = join(root, 'src/sounds', name + '.ogg')
    execFileSync(
      'ffmpeg',
      ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', '4', output],
      { input: Buffer.from(data, 'base64') },
    )
  }
  app.exit(0)
}).catch((error) => {
  console.error(error)
  app.exit(1)
})
