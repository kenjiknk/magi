import js from '@eslint/js'
import ts from 'typescript-eslint'
export default [
  // Build output, and EVA UI as copied from its registry.
  { ignores: ['dist/**', 'release/**', '.cache/**', 'src/components/evangelion/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ['**/*.mjs', '**/*.cjs'],
    languageOptions: {
      globals: Object.fromEntries(
        'document innerHeight innerWidth process __dirname require console Buffer fetch AbortController AbortSignal DOMException setTimeout clearTimeout atob btoa Response URL OfflineAudioContext BiquadFilterNode GainNode OscillatorNode StereoPannerNode AudioBuffer AudioBufferSourceNode ChannelMergerNode ChannelSplitterNode ConvolverNode DynamicsCompressorNode WaveShaperNode'
          .split(' ')
          .map((key) => [key, 'readonly']),
      ),
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
]
