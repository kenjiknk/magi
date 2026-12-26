import { Fragment, useState, type ReactNode } from 'react'
import source from '../docs/manual.md?raw'

// The same file is read on GitHub, so only the Markdown it uses is understood here.
const chapters = source
  .split(/^## /m)
  .slice(1)
  .map((text) => {
    const [title, ...body] = text.split('\n')
    return { title, blocks: body.join('\n').trim().split(/\n\n+/) }
  })

function inline(text: string): ReactNode {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|[\u3400-\u9fff]+)/).map((part, index) => {
    if (part.startsWith('`')) return <kbd key={index}>{part.slice(1, -1)}</kbd>
    if (part.startsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (/^[\u3400-\u9fff]/.test(part))
      return (
        <span key={index} lang="ja">
          {part}
        </span>
      )
    return <Fragment key={index}>{part}</Fragment>
  })
}

function Block({ text }: { text: string }) {
  const lines = text.split('\n')
  if (text.startsWith('|')) {
    const [head, , ...rows] = lines.map((line) => line.slice(1, -1).split('|'))
    return (
      <table className="eu-table">
        <thead>
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col">
                {cell.trim()}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells) => (
            <tr key={cells[0]}>
              {cells.map((cell, index) => (
                <td key={index}>{inline(cell.trim())}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    )
  }
  if (/^(-|\d+\.) /.test(text)) {
    const List = text.startsWith('-') ? 'ul' : 'ol'
    return (
      <List>
        {lines.map((line) => (
          <li key={line}>{inline(line.replace(/^(-|\d+\.) /, ''))}</li>
        ))}
      </List>
    )
  }
  if (text.startsWith('> ')) return <blockquote>{text.slice(2)}</blockquote>
  return <p>{inline(text)}</p>
}

export function Manual() {
  const [open, turn] = useState(0)
  const { title, blocks } = chapters[open]
  return (
    <div className="manual">
      <nav aria-label="Chapters">
        {chapters.map((chapter, index) => (
          <button key={chapter.title} aria-pressed={index === open} onClick={() => turn(index)}>
            <span>{String(index + 1).padStart(2, '0')}</span> {chapter.title}
          </button>
        ))}
      </nav>
      <article>
        <h3>{title}</h3>
        {blocks.map((text) => (
          <Block key={text} text={text} />
        ))}
      </article>
    </div>
  )
}
