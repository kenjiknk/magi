import type { sounds } from './types'

export type SoundEvent = (typeof sounds)[number]
type Cue = SoundEvent | 'deliberation'

/** Inlined because the content policy does not let the page fetch files. */
const recordings = import.meta.glob<string>('./sounds/*.ogg', {
  eager: true,
  query: '?inline',
  import: 'default',
})

let audio: AudioContext | undefined
const buffers = new Map<Cue, Promise<AudioBuffer>>()
type Voice = { source: AudioBufferSourceNode; gain: GainNode; start: number }
let current: Voice | undefined
/** When the latest vote has been heard. Votes and the verdict often arrive together. */
let free = 0

async function ready() {
  audio ??= new AudioContext()
  await audio.resume()
  return audio
}

function builtin(context: AudioContext, cue: Cue) {
  let buffer = buffers.get(cue)
  if (!buffer) {
    const encoded = recordings[`./sounds/${cue}.ogg`].split(',')[1]
    const bytes = Uint8Array.from(atob(encoded), (letter) => letter.charCodeAt(0))
    buffer = context.decodeAudioData(bytes.buffer)
    buffers.set(cue, buffer)
  }
  return buffer
}

function voice(context: AudioContext, buffer: AudioBuffer, start: number): Voice {
  const source = context.createBufferSource()
  const gain = context.createGain()
  source.buffer = buffer
  source.connect(gain).connect(context.destination)
  source.onended = () => {
    source.disconnect()
    gain.disconnect()
  }
  return { source, gain, start }
}

export async function play(event: SoundEvent, volume: number, custom: boolean) {
  if (!volume) return
  const context = await ready()
  const buffer = custom
    ? await context.decodeAudioData(new Uint8Array(await window.magi.sound(event)).buffer)
    : await builtin(context, event)

  const now = context.currentTime
  const start = Math.max(now + 0.015, Math.min(free, now + 1.5))
  if (event === 'vote') free = start + Math.min(buffer.duration, 0.5)
  const next = voice(context, buffer, start)
  next.gain.gain.value = volume / 100
  current?.gain.gain.setTargetAtTime(0, start, 0.12)
  current = next
  next.source.start(start)
}

/** A short square tone, for the counters of the Iruel incident. */
export function tone(frequency: number, seconds: number, volume: number) {
  if (!audio || !volume) return
  const now = audio.currentTime
  const source = audio.createOscillator()
  const gain = audio.createGain()
  source.type = 'square'
  source.frequency.value = frequency
  gain.gain.setValueAtTime((volume / 100) * 0.16, now)
  gain.gain.setTargetAtTime(0, now + seconds, 0.01)
  source.connect(gain).connect(audio.destination)
  source.start(now)
  source.stop(now + seconds + 0.1)
}

/** Moves the cue that is playing forward, with a short crossfade. */
export function advance(seconds: number) {
  if (!audio || !current?.source.buffer) return
  const now = audio.currentTime
  const { source, gain, start } = current
  if (now - start >= seconds || seconds >= source.buffer!.duration) return
  const next = voice(audio, source.buffer!, now - seconds)
  next.gain.gain.setValueAtTime(0, now)
  next.gain.gain.linearRampToValueAtTime(gain.gain.value, now + 0.02)
  gain.gain.setTargetAtTime(0, now, 0.05)
  next.source.start(now, seconds)
  current = next
}

/** Plays the background of an active vote until the returned function is called. */
export function deliberate(volume: number) {
  let stopped = false
  let stop = () => {}
  async function begin() {
    if (!volume) return
    const context = await ready()
    const buffer = await builtin(context, 'deliberation')
    if (stopped) return
    // Leaves room for the submit cue, then fades in.
    const start = context.currentTime + 0.8
    const { source, gain } = voice(context, buffer, start)
    source.loop = true
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(volume / 100, start + 1.5)
    source.start(start)
    stop = () => {
      const now = context.currentTime
      gain.gain.cancelAndHoldAtTime(now)
      gain.gain.setTargetAtTime(0, now, 0.25)
      source.stop(now + 1.5)
    }
  }
  // The cues already report an unavailable audio device.
  void begin().catch(() => {})
  return () => {
    stopped = true
    stop()
  }
}
