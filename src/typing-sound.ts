const specialSamples: Record<string, string> = {
  ' ': '39',
  Enter: '1c',
  Backspace: '0e',
  Delete: '6f',
}

// Bucklespring names its recordings after Linux input key codes.
const keyRows = [
  [0x02, 'Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal'],
  [0x10, 'KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight'],
  [0x1e, 'KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Backquote'],
  [0x2b, 'Backslash KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash'],
  [
    0x47,
    'Numpad7 Numpad8 Numpad9 NumpadSubtract Numpad4 Numpad5 Numpad6 NumpadAdd Numpad1 Numpad2 Numpad3 Numpad0 NumpadDecimal',
  ],
] as const
const physicalSamples = new Map<string, string>(
  keyRows.flatMap(([first, row]) =>
    row.split(' ').map((code, index) => [code, (first + index).toString(16).padStart(2, '0')]),
  ),
)
physicalSamples.set('IntlBackslash', '56')
physicalSamples.set('NumpadEnter', '60')

export function typingSample(event: KeyboardEvent) {
  const shortcut = (event.ctrlKey || event.altKey) && !event.getModifierState('AltGraph')
  if (event.repeat || event.isComposing || event.defaultPrevented || event.metaKey || shortcut) return
  const { key, code } = event
  const physicalSample = physicalSamples.get(code)
  if (Object.hasOwn(specialSamples, key)) return physicalSample ?? specialSamples[key]
  if (key.length === 1) return physicalSample ?? '31'
}

/** Signs as they lie on a keyboard with the US layout, with and without Shift. */
const signs = new Map<string, string>(
  Object.entries({
    Digit3: '#', Digit7: '&', Digit8: '*', Digit9: '(', Digit0: ')', Minus: '-_', Equal: '=+',
    BracketLeft: '[{', BracketRight: ']}', Semicolon: ';:', Quote: '\'"', Comma: ',<', Period: '.>', Slash: '/?',
  }).flatMap(([code, letters]) => [...letters].map((letter) => [letter, code] as const)),
)
const controls: Record<string, string> = { '\n': specialSamples.Enter, '\x1b': '01' }
/** The key of a character that is typed by the program itself. */
export const letterSample = (letter: string) =>
  controls[letter] ??
  specialSamples[letter] ??
  physicalSamples.get(signs.get(letter) ?? (/\d/.test(letter) ? 'Digit' : 'Key') + letter.toUpperCase()) ??
  '31'

export function playTypingSample(sample: string, pressed: boolean, volume: number) {
  if (!volume) return
  const audio = new Audio('./bucklespring/' + sample + (pressed ? '-1.wav' : '-0.wav'))
  const variation = 0.92 + Math.random() * 0.16
  audio.volume = (volume / 100) * (pressed ? 0.62 : 0.38) * variation
  void audio.play().catch(() => {
    // Audio playback can be interrupted when the window closes or the device changes.
  })
}
