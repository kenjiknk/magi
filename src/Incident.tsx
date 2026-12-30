import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { EvaCountdownDigits } from './components/evangelion/seven-seg'
import { beats, cues, found, sceneAt, type Scene } from './intrusion'
import Panel from './Panel'
import { deliberate, tone, type SoundEvent } from './sound'

const PARTITIONS = 6
function Partition({ passed, time }: Scene) {
  const front = Math.min(1, passed * 1.12)
  const lost = Math.floor(front * PARTITIONS)
  return (
    <div className="incident-partition" style={{ '--front': front * 100 + '%' } as CSSProperties}>
      {Array.from({ length: PARTITIONS }, (_, band) => (
        <div key={band} data-lost={band < lost || undefined}>
          <span>
            Partition
            <br />#{band + 1}
          </span>
        </div>
      ))}
      <i />
      <i />
      <i />
      <b className="incident-side">Unidentified intruder</b>
      <p>
        Sub-computer #1
        <b data-off={time % 0.7 > 0.45 || undefined}>Intruder alert</b>
      </p>
    </div>
  )
}

const SECRET = '7A41C09E58D2B36F'
/** A digit that changes on every refresh, the same in every replay. */
const guess = (digit: number, time: number) =>
  '0123456789ABCDEF'[(Math.imul(Math.floor(time * 24) + 7, 2654435761 + digit * 40503) >>> 20) % 16]
function Password({ time }: Scene) {
  const count = found.filter((at) => time >= at).length
  const stage = (done: boolean, text: string) => <li data-done={done || undefined}>{text}</li>
  return (
    <div className="incident-password">
      <h2>
        Security main bank <span lang="ja">保安部主記憶</span>
      </h2>
      <ol>
        {[...SECRET].map((secret, digit) => (
          <li key={digit} data-found={digit < count || undefined}>
            {digit < count ? secret : guess(digit, time)}
          </li>
        ))}
      </ol>
      <ul>
        {stage(count >= 12, '12 digits clear')}
        {stage(count >= 16, '16 digits clear')}
        {stage(time >= 4, 'D-word clear')}
      </ul>
    </div>
  )
}

const mnemonics =
  'push cs|movs word|cmp al, 0|jnz scan|lodsb|rep stosw|call far|test bl, 4|iret|end of data|xchg ax|loop ix|lea si|int 21|or cx, cx|ret n'.split(
    '|',
  )
/** The parts of the system, each with the row through which the Angel comes in, and when. */
const banks = [
  { name: 'MAIN', x: 90, y: 90, rows: 34, entry: 30, from: 0.2 },
  { name: 'I/Osys', x: 400, y: 70, rows: 16, entry: 9, from: 1.3 },
  { name: 'LOGICsys', x: 370, y: 520, rows: 17, entry: 3, from: 1.7 },
  { name: 'CIsys', x: 700, y: 240, rows: 22, entry: 12, from: 2.7 },
  { name: 'X-prog', x: 1010, y: 80, rows: 36, entry: 14, from: 3.7 },
  { name: 'MELCHIOR·1', x: 1330, y: 80, rows: 36, entry: 20, from: 4.8 },
]
const links = [
  [0, 12, 1],
  [0, 22, 2],
  [1, 11, 3],
  [2, 5, 3],
  [3, 8, 4],
  [4, 24, 5],
]
const ROW = 22
const WIDTH = 74
function SystemMap({ time, passed }: Scene) {
  const reach = (bank: (typeof banks)[number]) => Math.max(0, time - bank.from) * bank.rows * 0.9
  return (
    <svg
      className="incident-map"
      viewBox="0 0 1600 1000"
      style={{
        transform: `perspective(120vh) rotateX(12deg) rotateY(${-14 + passed * 6}deg) rotateZ(3deg) scale(${0.9 + passed * 0.12}) translateX(${1 - passed * 5}%)`,
      }}
    >
      {links.map(([from, row, to], index) => {
        const source = banks[from]
        const target = banks[to]
        const x = source.x + WIDTH + 100
        const y = source.y + (row + 0.5) * ROW
        const way = Math.min(1, Math.max(0, (time - target.from + 0.45) / 0.45))
        const line = [target.x - 18 - x, target.y + (target.entry + 0.5) * ROW - y]
        return (
          <g key={index}>
            <path d={`M${x} ${y}l${line[0]} ${line[1]}`} />
            {way > 0 && <path className="lost" d={`M${x} ${y}l${line[0] * way} ${line[1] * way}`} />}
          </g>
        )
      })}
      {banks.map((bank, index) => (
        <g key={bank.name} transform={`translate(${bank.x} ${bank.y})`}>
          <text className="name" y={-14} data-lost={reach(bank) >= bank.rows || undefined}>
            {bank.name}
          </text>
          <path d={`M-14 0v${bank.rows * ROW}M-14 0h10M-14 ${bank.rows * ROW}h10`} />
          {Array.from({ length: bank.rows }, (_, row) => {
            const lost = reach(bank) > Math.abs(row - bank.entry) * 1.35 && time > bank.from
            return (
              <g key={row} data-lost={lost || undefined}>
                <rect y={row * ROW} width={WIDTH} height={ROW - 3} />
                <text x={WIDTH + 8} y={row * ROW + 15}>
                  {mnemonics[(row * 7 + index * 5) % mnemonics.length]}
                </text>
              </g>
            )
          })}
        </g>
      ))}
    </svg>
  )
}

function Reverse({ time, passed }: Scene) {
  const line = Math.floor(time * 22)
  return (
    <div className="incident-reverse">
      <pre>
        {Array.from({ length: 19 }, (_, row) => {
          const number = line + row
          const code = mnemonics[(number * 11) % mnemonics.length].padEnd(12)
          const word = (Math.imul(number + 3, 2654435761) >>> 8).toString(16).padStart(6, '0')
          return `${String(number * 16).padStart(5, '0')}  ${code} ${word}\n`
        }).join('')}
      </pre>
      <div>
        <h2>
          Reverse program <span lang="ja">自滅促進</span>
        </h2>
        <p>CASPER·3 ▶ BALTHASAR·2 ▶ MELCHIOR·1 ▶ IRUEL</p>
        <div className="bar">
          {Array.from({ length: 40 }, (_, cell) => (
            <i key={cell} data-on={cell < passed * 36 || undefined} />
          ))}
        </div>
        <strong>{Math.floor(passed * 91)}%</strong>
      </div>
    </div>
  )
}

function Display({ scene, solved }: { scene: Scene; solved: boolean }) {
  const { x, y, zoom, tilt, turn, roll } = scene.camera!
  return (
    <div
      className="incident-panel"
      style={{
        transform: `perspective(130vh) rotateX(${tilt}deg) rotateY(${turn}deg) rotateZ(${roll}deg) scale(${zoom}) translate(${(460 - x) / 9.2}%, ${(307.5 - y) / 6.15}%)`,
      }}
    >
      <Panel
        phase={scene.phase}
        updates={[]}
        open={() => {}}
        id={scene.code}
        localCount={3}
        limit={scene.extention}
        rule="unanimous"
        taken={scene.taken}
      />
      {solved && (
        <p>
          <span lang="ja">自律自爆 解除</span>
          Special rule 582 cleared
        </p>
      )}
    </div>
  )
}

/**
 * Plays the incident over the whole window, as a series of shots of the screens of the command
 * room. Without motion, only its end is shown.
 */
export function Incident({
  still,
  volume,
  sound,
  end,
}: {
  still: boolean
  volume: number
  sound: (name: SoundEvent) => void
  end: () => void
}) {
  const from = still ? beats.clear : 0
  const [time, setTime] = useState(from)
  const latest = useRef(sound)
  useEffect(() => {
    latest.current = sound
  })
  useEffect(() => {
    const began = performance.now()
    const pending = cues.filter(([at]) => at >= from)
    let hush: (() => void) | undefined
    const timer = setInterval(() => {
      const t = from + (performance.now() - began) / 1000
      while (pending.length && pending[0][0] <= t) {
        const [, cue] = pending.shift()!
        if (cue === 'digit') tone(1760, 0.03, volume)
        else if (cue === 'second') tone(880, 0.07, volume)
        else if (cue === 'final') tone(1320, 0.12, volume)
        else latest.current(cue)
      }
      if (t >= beats.password && t < beats.held) hush ??= deliberate(volume)
      else hush?.()
      if (t >= beats.end) end()
      else setTime(t)
    }, 33)
    return () => {
      clearInterval(timer)
      hush?.()
    }
  }, [from, volume, end])

  const scene = sceneAt(time)
  const { countdown, notice } = scene
  return (
    <section className="incident" aria-label="Replay of the Iruel incident" data-shot={scene.shot}>
      <div className="incident-shot" aria-hidden="true" inert>
        {scene.shot === 'partition' && <Partition {...scene} />}
        {scene.shot === 'password' && <Password {...scene} />}
        {scene.shot === 'map' && <SystemMap {...scene} />}
        {scene.shot === 'reverse' && <Reverse {...scene} />}
        {scene.shot === 'panel' && <Display scene={scene} solved={time >= beats.clear && time < beats.clear + 3.6} />}
      </div>
      {countdown !== undefined && (
        <div className="incident-countdown" aria-hidden="true" data-held={time >= beats.held || undefined}>
          <p>
            <span lang="ja">自爆まで</span> Self-destruction
          </p>
          <EvaCountdownDigits
            mins="0"
            secs={String(Math.floor(countdown)).padStart(2, '0')}
            centis={String(Math.floor((countdown % 1) * 100)).padStart(2, '0')}
          />
          <p>
            Range: geoid −280, −140, floor 0
            <br />
            Rule 582: two units cannot cancel
          </p>
        </div>
      )}
      <footer>
        <span lang="ja">{notice[0]}</span>
        <p role="status">{notice[1]}</p>
        <button onClick={end}>
          <kbd>Esc</kbd> Stop
        </button>
      </footer>
    </section>
  )
}
