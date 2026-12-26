import { TextDecoder } from 'node:util'

function quoted(source, from) {
  let end = from + 1
  while (end < source.length) {
    const character = source[end]
    if (character === '"') {
      try {
        return { text: JSON.parse(source.slice(from, end + 1)), end: end + 1 }
      } catch {
        return
      }
    }
    if (character === '\\') {
      const width = source[end + 1] === 'u' ? 6 : 2
      if (end + width > source.length) break
      end += width
    } else end++
  }
  try {
    return { text: JSON.parse(source.slice(from, end) + '"') }
  } catch {
    return
  }
}

// The response schema is a flat object of strings. Only expose the two public
// speech fields, even if a provider also sends reasoning or tool events.
export function publicPreview(raw) {
  const source = raw.trimStart()
  const result = {}
  if (source[0] !== '{') return result
  let offset = 1
  while (offset < source.length) {
    while (/\s/.test(source[offset] ?? '')) offset++
    if (source[offset] !== '"') break
    const key = quoted(source, offset)
    if (!key?.end) break
    offset = key.end
    while (/\s/.test(source[offset] ?? '')) offset++
    if (source[offset++] !== ':') break
    while (/\s/.test(source[offset] ?? '')) offset++
    if (source[offset] !== '"') break
    const value = quoted(source, offset)
    if (!value) break
    if (key.text === 'rationale' || key.text === 'reply') result[key.text] = value.text.slice(0, 4000)
    if (!value.end) break
    offset = value.end
    while (/\s/.test(source[offset] ?? '')) offset++
    if (source[offset++] !== ',') break
  }
  return result
}

export async function streamReport(response, local, onText) {
  const decoder = new TextDecoder()
  let pending = ''
  let raw = ''
  const consume = (line) => {
    const payload = local ? line.trim() : line.startsWith('data:') ? line.slice(5).trim() : ''
    if (!payload || payload === '[DONE]') return
    const frame = JSON.parse(payload)
    if (frame.error) throw Error('The model stopped returning its report.')
    const delta = local ? frame.message?.content : frame.choices?.[0]?.delta?.content
    if (typeof delta !== 'string' || !delta) return
    raw += delta
    if (raw.length > 50000) throw Error('The model report exceeded its size limit.')
    onText(raw)
  }
  for await (const chunk of response.body) {
    const lines = (pending + decoder.decode(chunk, { stream: true })).split('\n')
    pending = lines.pop()
    if (pending.length > 1000000) throw Error('Invalid model stream.')
    for (const line of lines) consume(line)
  }
  consume(pending + decoder.decode())
  return raw
}
