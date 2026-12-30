import { pieces } from './cells'
import { units, type Phase, type Report, type Rule, type Update } from './types'

const resolutions: Record<Phase, [string, string]> = {
  standby: ['待機', 'STANDBY'],
  voting: ['審議中', 'DELIBERATING'],
  review: ['再審議', 'REVIEW'],
  approved: ['可決', 'APPROVED'],
  rejected: ['否決', 'REJECTED'],
  pending: ['保留', 'PENDING'],
  deadlock: ['膠着', 'DEADLOCK'],
  error: ['異常', 'SYSTEM ERROR'],
}

const nodes = [
  { frame: 'M694 318 H878 V572 H530 V431 Z', x: 708, y: 470 },
  { frame: 'M315 44 H605 V306 L517 379 H403 L315 306 Z', x: 460, y: 272 },
  { frame: 'M42 318 H226 L390 431 V572 H42 Z', x: 212, y: 470 },
]

type CoreState = Update['status'] | 'idle' | 'queued'

/** The part of a unit that the Angel holds. The last pieces are struck, and the next ones are marked. */
function Taken({ index, share }: { index: number; share: number }) {
  const { frame } = nodes[index]
  const list = pieces[index]
  const count = Math.round(list.length * share)
  if (count >= list.length) return <path className="core-taken" d={frame} />
  const draw = (from: number, to: number, part: 'fill' | 'edge') =>
    list
      .slice(Math.max(0, from), Math.max(0, to))
      .map((piece) => piece[part])
      .join('')
  return (
    <g className="core-taken" clipPath={`url(#core-clip-${index})`}>
      <clipPath id={'core-clip-' + index}>
        <path d={frame} />
      </clipPath>
      <path d={draw(0, count - 4, 'fill')} />
      <path className="core-struck" d={draw(count - 4, count, 'fill')} />
      <path className="core-marked" d={draw(count, count + 9, 'edge')} />
    </g>
  )
}

function Core({
  index,
  status,
  open,
  taken = 0,
}: {
  index: number
  status: CoreState
  open: () => void
  taken?: number
}) {
  const { frame, x, y } = nodes[index]
  const [name, number] = units[index].split('-')
  const showVote = ['approve', 'conditional', 'reject', 'pending', 'offline'].includes(status)
  return (
    <g
      className="core"
      data-state={status}
      role="button"
      aria-label={units[index]}
      aria-describedby={'core-status-' + number}
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          open()
        }
      }}
    >
      <path className="core-outline" d={frame} />
      <path className="core-face" d={frame} />
      {taken > 0 && <Taken index={index} share={taken} />}
      <text className="core-name" x={x} y={y} textAnchor="middle">
        {name}·{number}
      </text>
      <text
        id={'core-status-' + number}
        className="core-state"
        x={x}
        y={y + 29}
        textAnchor="middle"
        opacity={showVote ? 1 : 0}
      >
        {status.toUpperCase()}
      </text>
    </g>
  )
}

export default function Panel({
  phase,
  updates,
  open,
  id,
  localCount,
  limit,
  rule,
  exchange,
  openExchange,
  taken,
}: {
  phase: Phase
  updates: Update[]
  open: (index: number) => void
  id?: number
  localCount: number
  limit: number
  rule: Rule
  exchange?: Report
  openExchange?: (from: string) => void
  /** The share of each unit that is lost, in the replay of the Iruel incident. */
  taken?: [number, number, number]
}) {
  const [kanji, resolution] = resolutions[phase]
  const active = phase === 'voting' || phase === 'review'
  const coreState = (index: number): CoreState =>
    updates.find((update) => update.index === index)?.status ?? (active ? 'queued' : 'idle')

  const channels: Record<string, [[number, number], [number, number]]> = {
    'BALTHASAR-2:CASPER-3': [
      [367, 363],
      [342, 385],
    ],
    'BALTHASAR-2:MELCHIOR-1': [
      [553, 363],
      [578, 385],
    ],
    'CASPER-3:MELCHIOR-1': [
      [409, 485],
      [511, 485],
    ],
  }
  const sender = exchange?.unit
  const recipient = exchange?.exchange?.to
  const forward = channels[sender + ':' + recipient]
  const reverse = channels[recipient + ':' + sender]
  const from = forward?.[0] ?? reverse?.[1]
  const to = forward?.[1] ?? reverse?.[0]

  return (
    <svg className="panel" viewBox="0 0 920 615" aria-label="MAGI voting system">
      <rect className="monitor-frame" x="9" y="10" width="902" height="594" />

      <g className="field-title">
        <path d="M28 45 H298 M28 51 H298 M28 57 H298 M28 145 H298 M28 151 H298 M28 157 H298" />
        <text className="jp" x="163" y="125" textAnchor="middle" lang="ja">
          提訴
        </text>
      </g>
      <g className="field-title">
        <path d="M622 45 H892 M622 51 H892 M622 57 H892 M622 145 H892 M622 151 H892 M622 157 H892" />
        <text className="jp" x="757" y="125" textAnchor="middle" lang="ja">
          決議
        </text>
      </g>

      <g className="panel-data">
        <text className="panel-code" x="55" y="207">
          CODE: {id === undefined ? '—' : String(id).padStart(3, '0')}
        </text>
        {/* The four lines of the original display, spelled as on screen, with live values. */}
        <text x="55" y="233">
          FILE:MAGI_SYS
        </text>
        <text x="55" y="254">
          EXTENTION:{limit}
        </text>
        <text x="55" y="275">
          EX_MODE:{localCount === 3 ? 'OFF' : 'ON'}
        </text>
        <text x="55" y="296">
          PRIORITY:{rule === 'unanimous' ? 'AAA' : 'AAB'}
        </text>
      </g>

      <g className="resolution" data-phase={phase} role="img" aria-label={'Resolution: ' + resolution}>
        <text className="resolution-english" x="757" y="211" textAnchor="middle">
          {resolution}
        </text>
        <rect x="657" y="222" width="200" height="72" />
        <rect x="663" y="228" width="188" height="60" />
        <text className="jp resolution-kanji" x="757" y="276" textAnchor="middle" lang="ja">
          {kanji}
        </text>
      </g>

      <g className="wiring" aria-hidden="true">
        <path className="conduit-link" d="M381 351 L297 424 M539 351 L623 424 M375 485 H545" />
        <text className="junction-name" x="460" y="443" textAnchor="middle">
          MAGI
        </text>
      </g>

      {sender && recipient && from && to && openExchange && (
        <g
          className="exchange-link"
          key={sender + ':' + recipient}
          role="button"
          tabIndex={0}
          aria-label={'Read reply from ' + sender + ' to ' + recipient}
          onClick={() => openExchange(sender)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              openExchange(sender)
            }
          }}
        >
          <defs>
            <marker
              id="reply-arrow"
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
          <path className="exchange-hit" d={`M${from.join(' ')} L${to.join(' ')}`} />
          <path
            className="exchange-pulse"
            d={`M${from.join(' ')} L${to.join(' ')}`}
            markerEnd="url(#reply-arrow)"
          />
        </g>
      )}

      {[1, 2, 0].map((index) => (
        <Core
          key={index}
          index={index}
          status={taken ? 'idle' : coreState(index)}
          open={() => open(index)}
          taken={taken?.[index]}
        />
      ))}
    </svg>
  )
}
