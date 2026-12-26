import { useEffect, useRef, useState } from 'react'
import { EvaMeter } from './components/evangelion/meter'
import { EvaCountdownDigits } from './components/evangelion/seven-seg'
import { EvaShell } from './components/evangelion/shell'
import { EvaStatusPlate } from './components/evangelion/sync/status-plate'
import { defaults, units, type Profile, type Target } from './types'

/**
 * Seconds from power-on at which the panel is complete. The startup cue in
 * scripts/mix-sounds.cjs and the delays in boot.css follow the same timeline.
 */
export const READY = 8.6
const LENGTH = 9.1
/** The start-up screen is cleared here and the program begins to draw its screen. */
const RUN = 5.7
/** The display refreshes in coarse steps, several characters at a time. */
const REFRESH = 45

/** The ROM hands the screen over to the start-up program. */
const HANDOVER = 2.08

const ACTIVE = 5.4

/** How far something that starts at a moment and takes a while has come, from 0 to 1. */
const progress = (time: number, at: number, length: number) =>
  Math.max(0, Math.min(1, (time - at) / length))

function rom(time: number) {
  const type = (at: number, length: number, text: string) =>
    text.slice(0, Math.ceil(progress(time, at, length) * text.length))
  const memory = String(Math.floor(progress(time, 1.1, 0.85) * 12) * 64).padStart(3, '0')
  return (
    type(0.7, 0.28, 'MAGI SYSTEM ROM  VER 0.1.0\n\n') +
    type(1.05, 0.06, 'MEMORY TEST  ') +
    (time >= 1.1 ? memory + 'K' : '') +
    type(1.97, 0.02, ' OK')
  )
}

/** Share of the file read over time. Flat stretches are the disk looking for the next track. */
const reading = [0, 0.1, 0.2, 0.2, 0.2, 0.35, 0.45, 0.55, 0.55, 0.55, 0.55, 0.7, 0.75, 0.9, 0.9, 1]

/** Hexagons around a centre, ring by ring, so that the field lights from the middle outwards. */
const field = (() => {
  const cells: { x: number; y: number; ring: number }[] = []
  for (let q = -4; q <= 4; q++)
    for (let r = -4; r <= 4; r++) {
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
      if (ring <= 4) cells.push({ x: q * 33, y: (r + q / 2) * 38.1, ring })
    }
  const angle = ({ x, y }: { x: number; y: number }) => Math.atan2(y, x)
  return cells.sort((a, b) => a.ring - b.ring || angle(a) - angle(b))
})()

function HexField({ read }: { read: number }) {
  const lit = Math.round(read * field.length)
  return (
    <svg className="boot-field" viewBox="-160 -176 320 352">
      {field.map(({ x, y }, index) => (
        <path
          key={index}
          transform={`translate(${x} ${y})`}
          d="M-20 0L-10 -17.3H10L20 0L10 17.3H-10Z"
          data-lit={index < lit ? (index < 7 ? 'core' : '') : undefined}
        />
      ))}
    </svg>
  )
}

/** One line of the check: it is typed, its cells fill, and the plate at its end reports. */
function Check({
  time,
  at,
  done,
  name,
  detail,
  failed = false,
}: {
  time: number
  at: number
  done: number
  name: string
  detail: string
  failed?: boolean
}) {
  if (time < at) return <div className="boot-check" />
  const ready = time >= done
  return (
    <div className="boot-check">
      <strong>{name.slice(0, Math.ceil(progress(time, at, 0.12) * name.length))}</strong>
      <EvaMeter
        aria-label={name}
        value={Math.round(progress(time, at, done - at) * 10) * 10}
        segments={10}
        tone={ready && !failed ? 'mint' : 'amber'}
      />
      {ready && (
        <>
          <EvaStatusPlate
            live={false}
            tone={failed ? 'warn' : 'ok'}
            label={failed ? 'NOT SET' : 'READY'}
            labelJp={<span lang="ja">{failed ? '未設定' : '準備完了'}</span>}
          />
          <span className="boot-detail">{detail}</span>
        </>
      )}
    </div>
  )
}

function StartUp({ time, config }: { time: number; config: Target[] }) {
  const read = reading[Math.floor(progress(time, 4, 1.25) * (reading.length - 1))]
  const run = time >= ACTIVE
  const left = String(Math.round(Math.max(0, ACTIVE - time) * 100)).padStart(4, '0')
  return (
    <EvaShell className="boot-program">
      <header>
        <h2>
          <span lang="ja">起動</span> System start-up
        </h2>
        <EvaStatusPlate
          live={false}
          tone={run ? 'ok' : 'warn'}
          label={run ? 'RUN' : 'STAND BY'}
          labelJp={<span lang="ja">{run ? '起動' : '準備中'}</span>}
        />
      </header>
      <div className="boot-checks">
        {units.map((unit, index) => (
          <Check
            key={unit}
            time={time}
            at={2.15 + index * 0.45}
            done={2.45 + index * 0.45}
            name={unit.replace('-', '·')}
            detail={config[index].model || 'No model selected'}
            failed={!config[index].model}
          />
        ))}
        <Check time={time} at={3.5} done={3.76} name="DECISION LOG" detail="decisions.sqlite" />
      </div>
      <div className="boot-countdown" data-run={run || undefined}>
        <span>
          <span lang="ja">起動まで</span> Time to activation
        </span>
        <EvaCountdownDigits mins="0" secs={left.slice(0, 2)} centis={left.slice(2)} />
      </div>
      <HexField read={read} />
      <div className="boot-load" hidden={time < 3.85}>
        <h3>
          Loading MAGI.SYS <span lang="ja">読込中</span>
        </h3>
        <EvaMeter
          aria-label="Loading MAGI.SYS"
          value={read * 100}
          segments={40}
          size="lg"
          tone={run ? 'mint' : 'amber'}
        />
      </div>
      {run && (
        <div className="boot-run">
          <strong>
            <span lang="ja">起動</span> MAGI
          </strong>
        </div>
      )}
    </EvaShell>
  )
}

/** The ROM starts, the program checks its units and loads, and then it draws the panel piece by piece. Any key ends it. */
export function Boot({ profile, skip, end }: { profile: Profile; skip: () => void; end: () => void }) {
  const [time, tick] = useState(0)
  const opened = useRef(0)

  useEffect(() => {
    opened.current = performance.now()
    const clock = setInterval(() => {
      const elapsed = (performance.now() - opened.current) / 1000
      if (elapsed >= LENGTH) end()
      else tick(Math.min(elapsed, RUN))
    }, REFRESH)
    function interrupt() {
      skip()
      end()
    }
    window.addEventListener('keydown', interrupt)
    window.addEventListener('pointerdown', interrupt)
    return () => {
      clearInterval(clock)
      window.removeEventListener('keydown', interrupt)
      window.removeEventListener('pointerdown', interrupt)
    }
  }, [skip, end])

  if (time >= RUN) return <div className="boot-shield" aria-hidden="true" />
  return (
    <div className="boot" aria-hidden="true">
      {time < HANDOVER ? (
        <pre>
          {rom(time)}
          <span className="boot-cursor" />
        </pre>
      ) : (
        <StartUp time={time} config={(profile.settings ?? defaults).config} />
      )}
    </div>
  )
}
