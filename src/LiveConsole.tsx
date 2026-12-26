import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { EvaAreaChart } from './components/evangelion/area-chart'
import { EvaLevelBars } from './components/evangelion/level-bars'
import { EvaProgress } from './components/evangelion/progress'
import { EvaShell } from './components/evangelion/shell'
import { EvaStatTile } from './components/evangelion/sync/stat-tile'
import { EvaStatusPlate } from './components/evangelion/sync/status-plate'
import { voteKanji } from './verdict'
import { roles, units, type HostMetrics, type Target, type Update } from './types'

const historySize = 30
const clock = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium', hour12: false })
const channelNames = ['Scientist', 'Mother', 'Woman']
const statusKanji: Record<string, string> = {
  ...voteKanji,
  working: '受信中',
  queued: '待機',
  standby: '待機',
}
const tone = (load: number | null | undefined) =>
  load == null ? 'default' : load >= 90 ? 'alert' : load >= 70 ? 'warn' : 'ok'
const gauge = { default: 'grey', ok: 'mint', warn: 'amber', alert: 'red' } as const

function useHostMetrics() {
  const [samples, setSamples] = useState<HostMetrics[]>([])
  useEffect(() => {
    let open = true
    let pending = false
    async function sample() {
      if (pending) return
      pending = true
      try {
        const next = await window.magi.metrics()
        if (open) setSamples((previous) => [...previous.slice(1 - historySize), next])
      } catch {
        // Keep the last valid sample while the desktop process responds.
      } finally {
        pending = false
      }
    }
    void sample()
    const timer = window.setInterval(sample, 1000)
    return () => {
      open = false
      window.clearInterval(timer)
    }
  }, [])
  return samples
}

const plotX = (index: number, length: number) =>
  (100 - (length - 1 - index) * (100 / (historySize - 1))).toFixed(2)
const plotY = (value: number, ceiling: number) =>
  (30 - 28 * Math.max(0, Math.min(1, value / ceiling))).toFixed(2)

function graph(samples: (number | null)[], ceiling: number) {
  return samples
    .map((value, index) =>
      value === null
        ? ''
        : (index === 0 || samples[index - 1] === null ? 'M' : 'L') +
          plotX(index, samples.length) +
          ' ' +
          plotY(value, ceiling),
    )
    .join(' ')
}

// The same line, with every unbroken stretch closed down to the baseline.
function area(samples: (number | null)[], ceiling: number) {
  return samples
    .map((value, index) => {
      if (value === null) return ''
      const x = plotX(index, samples.length)
      return (
        (index === 0 || samples[index - 1] === null ? 'M' + x + ' 30' : '') +
        'L' +
        x +
        ' ' +
        plotY(value, ceiling) +
        (samples[index + 1] == null ? 'L' + x + ' 30Z' : '')
      )
    })
    .join('')
}

const crosses = [20, 40, 60, 80]
  .flatMap((x) => [9, 23].map((y) => `M${x - 1} ${y}h2M${x} ${y - 2}v4`))
  .join('')

const gib = (bytes: number) => (bytes / 1024 ** 3).toFixed(1) + ' GiB'
const rate = (bytes: number) =>
  bytes >= 1024 ** 2 ? (bytes / 1024 ** 2).toFixed(1) + ' MiB/s' : (bytes / 1024).toFixed(1) + ' KiB/s'
const pad = (value: number) => String(value).padStart(2, '0')
function uptime(seconds: number) {
  const days = Math.floor(seconds / 86400)
  const time = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60].map(pad).join(':')
  return (days ? days + 'd ' : '') + time
}

function Sparkline({ samples }: { samples: (number | null)[] }) {
  return (
    <svg className="live-scope" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      <path className="live-gridlines" d={crosses} />
      <path className="live-trace-area" d={area(samples, 100)} />
      <path className="live-trace" d={graph(samples, 100)} />
    </svg>
  )
}

function Meter({
  label,
  kanji,
  details,
  samples,
}: {
  label: string
  kanji: string
  details?: string
  samples: (number | null)[]
}) {
  const value = samples.at(-1)
  return (
    <div className="live-meter" data-metric={label} data-tone={tone(value)}>
      <EvaStatTile
        label={label}
        labelJp={<span lang="ja">{kanji}</span>}
        value={value == null ? '—' : value.toFixed(0)}
        unit={value == null ? undefined : '%'}
        caption={details ?? ''}
        tone={tone(value)}
      />
      <Sparkline samples={samples} />
    </div>
  )
}

function HostMonitor({ samples }: { samples: HostMetrics[] }) {
  const value = samples.at(-1)
  const memory = (sample: HostMetrics) => (100 * sample.memory.used) / sample.memory.total
  return (
    <section className="live-box live-host" aria-label="Host monitor">
      <h2>
        Hardware <span lang="ja">機器</span>
      </h2>
      <div className="live-hardware">
        <Meter
          label="CPU"
          kanji="演算"
          samples={samples.map((sample) => sample.cpu)}
          details={value ? value.threads + ' logical CPUs' : 'Sampling…'}
        />
        {value?.cores.length ? (
          <EvaLevelBars
            className="live-cores"
            aria-label="Logical CPU utilization"
            segments={10}
            columns={value.cores.map((core, index) => ({
              key: 'CPU ' + index,
              label: pad(index),
              value: core ?? 0,
              tone: gauge[tone(core)],
            }))}
          />
        ) : null}
        <Meter
          label="RAM"
          kanji="記憶"
          samples={samples.map(memory)}
          details={value && gib(value.memory.used) + ' / ' + gib(value.memory.total)}
        />
        <Meter
          label="GPU"
          kanji="描画"
          samples={samples.map((sample) => sample.gpu?.busy ?? null)}
          details={
            value
              ? value.gpu
                ? value.gpu.shared != null
                  ? 'Shared ' + gib(value.gpu.shared)
                  : 'Driver utilization'
                : 'Counter unavailable'
              : undefined
          }
        />
      </div>
    </section>
  )
}

function SystemActivity({ samples }: { samples: HostMetrics[] }) {
  const value = samples.at(-1)
  const available =
    value?.disk && value.disk.capacity > 0 ? (100 * value.disk.available) / value.disk.capacity : null
  return (
    <section className="live-box live-io" aria-label="System activity">
      <h2>
        Network / Disk <span lang="ja">入出力</span>
      </h2>
      <div className="live-io-content">
        <div className="live-rates">
          <EvaStatTile
            label="RX"
            labelJp={<span lang="ja">受信</span>}
            value={value ? rate(value.network.rx) : '—'}
          />
          <EvaStatTile
            label="TX"
            labelJp={<span lang="ja">送信</span>}
            value={value ? rate(value.network.tx) : '—'}
          />
        </div>
        {value && (
          <EvaAreaChart
            className="live-traffic"
            data={samples.map(({ sampledAt, network }) => ({
              sampledAt,
              rx: network.rx,
              tx: network.tx,
            }))}
            xKey="sampledAt"
            series={[
              { key: 'rx', label: 'RX', tone: 'amber' },
              { key: 'tx', label: 'TX', tone: 'blue' },
            ]}
            curve="linear"
            height={84}
            formatX={(time) => {
              const age = Math.round((value.sampledAt - Number(time)) / 1000)
              return age ? '−' + age + 's' : 'NOW'
            }}
            formatY={rate}
          />
        )}
        <EvaProgress
          label={value?.disk ? 'DISK FREE / ' + gib(value.disk.capacity) : 'DISK FREE'}
          value={available ?? 0}
          showValue
          formatValue={() => (value?.disk ? gib(value.disk.available) : '—')}
          tone={available == null ? 'grey' : gauge[tone(100 - available)]}
        />
      </div>
    </section>
  )
}

function Processes({ sample }: { sample?: HostMetrics }) {
  const [sort, setSort] = useState<'cpu' | 'memory'>('cpu')
  const stats = sample?.processes
  const rows = [...(stats?.rows ?? [])]
    .sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1) || (b.memory ?? -1) - (a.memory ?? -1))
    .slice(0, 8)
  return (
    <section className="live-box live-processes" aria-label="Host processes">
      <h2>
        Processes <span lang="ja">稼働中</span>
        {stats && <span className="live-count">{stats.count} total</span>}
      </h2>
      <div className="live-process-scroll">
        <table className="eu-table" aria-label="Top local processes">
          <thead>
            <tr>
              <th scope="col">PID</th>
              <th scope="col">Command</th>
              <th scope="col" title="Process state">
                ST
              </th>
              <th scope="col" aria-sort={sort === 'cpu' ? 'descending' : 'none'}>
                <button onClick={() => setSort('cpu')} title="CPU usage relative to one logical CPU">
                  CPU%{sort === 'cpu' && <span aria-hidden="true"> ↓</span>}
                </button>
              </th>
              <th scope="col" aria-sort={sort === 'memory' ? 'descending' : 'none'}>
                <button onClick={() => setSort('memory')} title="Resident memory in MiB">
                  MiB{sort === 'memory' && <span aria-hidden="true"> ↓</span>}
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.pid}>
                <td>{row.pid}</td>
                <td title={row.name}>{row.name}</td>
                <td>{row.state}</td>
                <td>{row.cpu == null ? '—' : row.cpu.toFixed(1)}</td>
                <td>{row.memory == null ? '—' : (row.memory / 1024 ** 2).toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="live-wait">{sample ? 'Process data unavailable.' : 'Sampling processes…'}</p>
        )}
      </div>
    </section>
  )
}

const UnitChannel = memo(function UnitChannel({
  index,
  events,
  target,
  running,
  round,
}: {
  index: number
  events: Update[]
  target?: Target
  running: boolean
  round: number
}) {
  const list = useRef<HTMLDivElement>(null)
  const current = events.find((event) => event.round === round - 1)
  const status = current?.status ?? (running ? 'queued' : 'standby')
  const follow = useRef(true)
  useEffect(() => {
    const element = list.current
    if (element && follow.current) element.scrollTop = element.scrollHeight
  }, [events])
  return (
    <section
      className="live-channel"
      data-unit={index}
      data-state={status}
      aria-label={units[index] + ' channel'}
    >
      <div className="live-channel-heading">
        <h3>{units[index].replace('-', '·')}</h3>
        <span>
          {status === 'working'
            ? running
              ? current?.retry
                ? 'RETRYING'
                : 'RECEIVING'
              : 'INTERRUPTED'
            : status.toUpperCase()}
          <span lang="ja">{status === 'working' && !running ? '中断' : statusKanji[status]}</span>
        </span>
      </div>
      <div className="live-model" title={target?.model}>
        <span title={roles[index]}>{channelNames[index]}</span>
        {target?.model || 'No model selected'}
      </div>
      <div
        className="live-messages"
        ref={list}
        onScroll={(event) => {
          const node = event.currentTarget
          follow.current = node.scrollHeight - node.scrollTop - node.clientHeight < 28
        }}
      >
        {!events.length && (
          <p className="live-wait">
            {running ? 'Waiting for the model to start.' : 'Waiting for a dilemma.'}
          </p>
        )}
        {events.map((event) => {
          const reply = event.report?.exchange
          const text =
            reply?.reply || event.report?.rationale || event.preview?.reply || event.preview?.rationale
          return (
            <article key={event.round} className="live-message">
              <div className="live-message-heading">
                <strong>
                  0{event.round + 1} / {event.round === 0 ? 'Initial position' : 'Peer review'}
                </strong>
                {event.startedAt && event.completedAt && (
                  <span>{((event.completedAt - event.startedAt) / 1000).toFixed(1)}s</span>
                )}
              </div>
              {reply && <span className="live-reply-to">→ {reply.to}</span>}
              {event.report?.fault && <p className="live-fault">{event.report.fault}</p>}
              <p>
                {event.report?.vote === 'offline'
                  ? 'No answer. The vote goes on without this unit.'
                  : text || (running ? 'Waiting for the public report…' : 'Report interrupted.')}
              </p>
            </article>
          )
        })}
      </div>
    </section>
  )
})

export default function LiveConsole({
  children,
  events,
  config,
  running,
  round,
}: {
  children: ReactNode
  events: Update[]
  config: Target[]
  running: boolean
  round: number
}) {
  const samples = useHostMetrics()
  const value = samples.at(-1)
  const channels = useMemo(
    () =>
      units.map((_, index) =>
        events.filter((event) => event.index === index).sort((a, b) => a.round - b.round),
      ),
    [events],
  )
  const total = round ? events.filter((event) => event.round === round - 1 && event.report).length : 0
  return (
    <EvaShell className="live-stage">
      <header className="live-header">
        <h2>
          <span lang="ja">監視端末</span> Live Console
        </h2>
        <div className="live-session">
          <EvaStatusPlate
            live={false}
            tone={running ? 'warn' : 'ok'}
            label={running ? 'DELIBERATING' : 'READY'}
            labelJp={<span lang="ja">{running ? '審議中' : '待機'}</span>}
          />
          <span>
            ROUND <strong>{round ? pad(round) : '—'}</strong>
          </span>
          <span>
            REPORTS <strong>{total}/3</strong>
          </span>
        </div>
        <div className="live-time">
          <span>
            UP <strong>{value ? uptime(value.uptime) : '—'}</strong>
          </span>
          <time dateTime={value ? new Date(value.sampledAt).toISOString() : undefined}>
            {value ? clock.format(value.sampledAt) : '—'}
          </time>
        </div>
      </header>
      <HostMonitor samples={samples} />
      {children}
      <div className="live-activity">
        <SystemActivity samples={samples} />
        <Processes sample={value} />
      </div>
      <div className="live-channels" aria-label="Public deliberation channels">
        {/* In the order the units stand on the panel. */}
        {[2, 1, 0].map((index) => (
          <UnitChannel
            key={units[index]}
            index={index}
            target={config[index]}
            events={channels[index]}
            running={running}
            round={round}
          />
        ))}
      </div>
    </EvaShell>
  )
}
