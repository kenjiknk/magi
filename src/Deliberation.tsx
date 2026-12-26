import { useRef, useState } from 'react'
import { units, type Baseline, type Context, type Decision, type Report } from './types'

import { Verdict } from './Verdict'

export type DeliberationTab = 'Verdict' | 'Context' | 'Exchanges' | 'Compare'

function ContextEditor({
  context,
  change,
  question,
  check,
  checking,
  checkError,
  ready,
  checkAllowed,
  clearQuestion,
  busy,
  remote,
}: {
  context: Context
  change: (value: Context) => void
  question: string
  check: () => void
  checking: boolean
  checkError: string
  ready: boolean
  checkAllowed: boolean
  clearQuestion: () => void
  busy: boolean
  remote: string
}) {
  const [attachmentError, setAttachmentError] = useState('')
  const [importing, setImporting] = useState(false)
  const files = useRef<HTMLInputElement>(null)

  async function attach(files: File[]) {
    setAttachmentError('')
    setImporting(true)
    try {
      if (files.length + context.attachments.length > 3) throw Error('Attach up to three files.')
      const added = await Promise.all(
        files.map(async (file) => {
          if (!/\.(md|txt|csv|json)$/i.test(file.name) || file.size > 16000)
            throw Error('Use TXT, Markdown, CSV or JSON files of up to 4,000 characters.')
          const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()).trim()
          if (!text || text.length > 4000 || text.includes('\0'))
            throw Error('Each file must contain 1–4,000 characters of UTF-8 text.')
          return { name: file.name, text }
        }),
      )
      change({ ...context, attachments: [...context.attachments, ...added] })
    } catch (error) {
      setAttachmentError(error instanceof Error ? error.message : 'Could not read the selected files.')
    } finally {
      setImporting(false)
    }
  }

  return (
    <>
      <section>
        <h3>Reference files</h3>
        <p>
          Attach setting rules or character notes. The selected text is saved with the vote and sent to
          every configured unit.
        </p>
        <button
          disabled={busy || importing || context.attachments.length === 3}
          onClick={() => files.current!.click()}
        >
          {importing ? 'Reading…' : 'Attach files'}
        </button>
        <span className="limits">
          {context.attachments.length} of 3 · TXT, Markdown, CSV or JSON · up to 4,000 characters each
        </span>
        <input
          ref={files}
          hidden
          type="file"
          aria-label="Attach reference files"
          accept=".txt,.md,.csv,.json"
          multiple
          disabled={busy || importing}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? [])
            event.currentTarget.value = ''
            if (files.length) void attach(files)
          }}
        />
        {attachmentError && <p role="alert">{attachmentError}</p>}
        {context.attachments.map((file, index) => (
          <div className="row evidence-file" key={index}>
            <span>
              {file.name} <small>{file.text.length.toLocaleString()} characters</small>
            </span>
            <button
              disabled={busy || importing}
              aria-label={'Remove ' + file.name}
              onClick={() =>
                change({ ...context, attachments: context.attachments.filter((_, i) => i !== index) })
              }
            >
              Remove
            </button>
          </div>
        ))}
      </section>
      <section>
        <h3>Before the vote</h3>
        <p>
          {remote
            ? 'Checking sends your dilemma and reference files to ' + remote + ' for one response.'
            : 'Ask MELCHIOR to identify a missing fact that could change a vote.'}
        </p>
        <button disabled={!checkAllowed || busy || importing} onClick={check}>
          {checking ? 'Checking…' : 'Check for missing facts'}
        </button>
        {checkError && <p role="alert">{checkError}</p>}
        {ready && <p role="status">MELCHIOR found no decisive fact missing.</p>}
        {question && (
          <>
            <div className="row evidence-file">
              <p id="clarification-question">{question}</p>
              <button disabled={busy} onClick={clearQuestion}>
                Clear clarification
              </button>
            </div>
            <textarea
              aria-label="Answer to clarification"
              aria-describedby="clarification-question"
              rows={3}
              disabled={busy}
              maxLength={2000}
              value={context.clarification?.answer ?? ''}
              onChange={(event) =>
                change({ ...context, clarification: { question, answer: event.target.value } })
              }
            />
          </>
        )}
      </section>
    </>
  )
}

const stations = [
  { x: 480, y: 144 },
  { x: 300, y: 44 },
  { x: 120, y: 144 },
]

function ExchangeDiagram({
  replies,
  selected,
  select,
}: {
  replies: Report[]
  selected?: string
  select: (unit: string) => void
}) {
  return (
    <svg className="exchange-diagram" viewBox="0 0 600 182" aria-label="Replies between MAGI units">
      <defs>
        <marker
          id="diagram-reply-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto"
        >
          <path d="M0 0L10 5L0 10Z" />
        </marker>
      </defs>
      <path className="exchange-diagram-frame" d="M120 144L300 44L480 144Z" />
      {replies.map(({ unit, exchange }) => {
        const from = stations[units.indexOf(unit)]
        const to = stations[units.indexOf(exchange?.to ?? '')]
        if (!from || !to || !exchange) return null
        const dx = to.x - from.x,
          dy = to.y - from.y
        const distance = Math.hypot(dx, dy)
        const offset = 6
        const nx = (-dy * offset) / distance,
          ny = (dx * offset) / distance
        const d = `M${from.x + 0.29 * dx + nx} ${from.y + 0.29 * dy + ny} L${to.x - 0.29 * dx + nx} ${to.y - 0.29 * dy + ny}`
        return (
          <g
            role="button"
            tabIndex={0}
            key={unit}
            aria-label={`${unit} replies to ${exchange.to}`}
            aria-pressed={unit === selected}
            onClick={() => select(unit)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                select(unit)
              }
            }}
          >
            <path className="exchange-hit" d={d} />
            <path className="exchange-diagram-arrow" d={d} markerEnd="url(#diagram-reply-arrow)" />
          </g>
        )
      })}
      {units.map((unit, index) => {
        const { x, y } = stations[index]
        return (
          <g key={unit} className="exchange-diagram-core">
            <rect x={x - 69} y={y - 19} width="138" height="38" />
            <text x={x} y={y + 5} textAnchor="middle">
              {unit}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export function Deliberation({
  tab,
  switchTab,
  contextProps,
  replies,
  selected,
  record,
  branch,
  startVariant,
  clearVariant,
}: {
  tab: DeliberationTab
  switchTab: (tab: DeliberationTab) => void
  contextProps: Parameters<typeof ContextEditor>[0]
  replies: Report[]
  selected?: string
  record?: Decision
  branch?: Baseline
  startVariant: (record: Decision) => void
  clearVariant: () => void
}) {
  const [replyFocus, focusReply] = useState<string>()
  const active = replyFocus ?? selected
  const baseline = record?.baseline ?? branch
  const current = record?.rounds.at(-1)
  return (
    <>
      <nav aria-label="Deliberation views">
        {(['Verdict', 'Context', 'Exchanges', 'Compare'] as const).map((item) => (
          <button key={item} aria-pressed={item === tab} onClick={() => switchTab(item)}>
            {item}
          </button>
        ))}
      </nav>
      {tab === 'Verdict' &&
        (record ? <Verdict record={record} /> : <p>The verdict appears once the units have voted.</p>)}
      {tab === 'Context' && <ContextEditor {...contextProps} />}
      {tab === 'Exchanges' && (
        <div aria-live="polite">
          {replies.length ? (
            <ExchangeDiagram replies={replies} selected={active} select={focusReply} />
          ) : (
            <p>Replies appear here as the units respond to one another in round 02.</p>
          )}
          {active && <button onClick={() => focusReply('')}>Show all replies</button>}
          {replies
            .filter((report) => !active || report.unit === active)
            .map(
              ({ unit, exchange, vote }) =>
                exchange && (
                  <section
                    className={'exchange-entry' + (active === unit ? ' selected' : '')}
                    key={unit}
                  >
                    <h3>
                      {unit} → {exchange.to}
                    </h3>
                    <strong>Objection from {exchange.to}</strong>
                    <p>{exchange.objection}</p>
                    <strong>Reply from {unit}</strong>
                    <p>{exchange.reply}</p>
                    <span>Round 02 / {vote.toUpperCase()}</span>
                  </section>
                ),
            )}
        </div>
      )}
      {tab === 'Compare' && (
        <>
          {baseline && (
            <section>
              <h3>
                Original decision #{baseline.id} · {baseline.outcome}
              </h3>
              <p>{baseline.proposal}</p>
            </section>
          )}
          {baseline && current && record && (
            <>
              <section>
                <h3>
                  Variant #{record.id} · {record.outcome}
                </h3>
                <p>{record.proposal}</p>
              </section>
              {units.map((unit, index) => {
                const before = baseline.reports[index]
                const after = current[index]
                return (
                  <section key={unit}>
                    <h3>
                      {unit} · {before.vote} → {after.vote}
                    </h3>
                    {baseline.config?.[index] &&
                      (baseline.config[index].model !== record.config[index].model ||
                        baseline.config[index].provider !== record.config[index].provider) && (
                        <p>
                          Model changed from {baseline.config[index].model} to{' '}
                          {record.config[index].model}.
                        </p>
                      )}
                    <p>
                      <strong>Original</strong> {before.rationale}
                    </p>
                    <p>
                      <strong>Variant</strong> {after.rationale}
                    </p>
                  </section>
                )
              })}
            </>
          )}
          {branch && !record && (
            <p>Edit a condition in the console and submit the variant to compare the votes.</p>
          )}
          {record && <button onClick={() => startVariant(record)}>Create variant</button>}
          {branch && !record && <button onClick={clearVariant}>Discard comparison</button>}
          {!record && !branch && <p>Complete a vote or open one from the log to create a variant.</p>}
        </>
      )}
    </>
  )
}
