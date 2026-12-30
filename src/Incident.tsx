import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { EvaCountdownDigits } from './components/evangelion/seven-seg'
import { beats, entered, found, sceneAt, type Scene } from './intrusion'
import Panel from './Panel'
import { editor, help, highlight, keys, screen, session, thanks, type Help } from './reverse'
import { score } from './sound'
import { letterSample, playTypingSample, typingSample } from './typing-sound'
import { units } from './types'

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
        <b data-off={time % 0.8 > 0.5 || undefined}>Intruder alert</b>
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
        {stage(time >= 3.6, 'D-word clear')}
      </ul>
    </div>
  )
}

const mnemonics =
  'push cs|movs word|cmp al, 0|jnz scan|lodsb|rep stosw|call far|test bl, 4|iret|end of data|xchg ax|loop ix|lea si|int 21|or cx, cx|ret n'.split(
    '|',
  )
/** The parts of the system, each with the row through which the Angel comes in. */
const banks = [
  { name: 'MAIN', x: 90, y: 110, rows: 34, entry: 30 },
  { name: 'I/Osys', x: 400, y: 90, rows: 16, entry: 9 },
  { name: 'LOGICsys', x: 370, y: 540, rows: 17, entry: 3 },
  { name: 'CIsys', x: 700, y: 260, rows: 22, entry: 12 },
  { name: 'X-prog', x: 1010, y: 100, rows: 36, entry: 14 },
  { name: 'MELCHIOR·1', x: 1330, y: 100, rows: 36, entry: 20 },
].map((bank, index) => ({ ...bank, from: entered[index] }))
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
function SystemMap({ time }: Scene) {
  const reach = (bank: (typeof banks)[number]) => Math.max(0, time - bank.from) * bank.rows
  return (
    <svg className="incident-map" viewBox="0 0 1600 960">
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

function Display({ scene }: { scene: Scene }) {
  return (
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
  )
}

/** A band over the main display, for as long as it takes to read it. */
function band(time: number): [string, string, string?] | undefined {
  const during = (at: number, length: number) => time >= at && time < at + length
  if (during(beats.melchiorLost, 0.8)) return ['陥落', 'Melchior·1 lost']
  if (during(beats.balthasarLost, 1.9)) return ['陥落', 'Balthasar·2 lost']
  if (during(beats.clear, 2.9)) return ['自律自爆 解除', 'Special rule 582 cleared', 'clear']
}

function MainDisplay({ scene, time }: { scene: Scene; time: number }) {
  const refusals =
    time >= beats.refused && time < beats.balthasar ? Math.floor((time - beats.refused) / 0.5) + 1 : 0
  const [kanji, text, tone] = band(time) ?? []
  const freed = time >= beats.purge
  const side = (
    <div className="incident-siren" lang="ja" data-freed={freed || undefined}>
      {freed ? '系統復旧' : '非常事態'}
    </div>
  )
  return (
    <div className="incident-panel">
      {side}
      <Display scene={scene} />
      {side}
      {refusals > 0 && (
        <div className="incident-refusals" lang="ja">
          {[0, 1, 2].map((plate) => (
            <b key={plate} data-shown={plate < refusals || undefined}>
              否決
            </b>
          ))}
        </div>
      )}
      {kanji && (
        <p data-tone={tone}>
          <span lang="ja">{kanji}</span>
          {text}
        </p>
      )}
    </div>
  )
}

function Lines({ entries, time, helped }: { entries: typeof session; time: number; helped?: Help }) {
  const lines = screen(entries, time, helped)
  return (
    <pre>
      {lines.map((line, index) => (
        <span key={index} data-tone={line.tone}>
          <i>{line.prompt}</i>
          {line.text}
          {index === lines.length - 1 && <b />}
          {'\n'}
        </span>
      ))}
    </pre>
  )
}

const ROWS = 17
/** The editor, with the line numbers and the colours that she has set. */
function Vim({ text, row, column, status }: NonNullable<ReturnType<typeof editor>>) {
  const lines = highlight(text)
  const first = Math.max(0, row - ROWS + 1)
  return (
    <div className="incident-vim">
      {Array.from({ length: ROWS }, (_, index) => {
        const line = lines[first + index]
        if (!line) return <p key={index}>~</p>
        return (
          <p key={index}>
            <i>{first + index + 1}</i>
            {line.map((token, part) => (
              <span key={part} data-kind={token.kind}>
                {token.text}
              </span>
            ))}
            {first + index === row && <b style={{ left: column + 4 + 'ch' }} />}
          </p>
        )
      })}
      <div>
        {status}
        <span>
          {row + 1},{column + 1}
        </span>
      </div>
    </div>
  )
}

function Terminal({ scene, time, helped }: { scene: Scene; time: number; helped: Help }) {
  const { countdown = 20, taken } = scene
  const left = countdown.toFixed(2).padStart(5, '0')
  const file = editor(time, helped)
  return (
    <div className="incident-terminal">
      <section>
        <h2>
          Casper·3 <span lang="ja">保守端末</span>
          <small>Operator: R. Akagi</small>
        </h2>
        {file ? <Vim {...file} /> : <Lines entries={session} time={time} helped={helped} />}
      </section>
      <aside>
        <div className="incident-countdown" data-held={time >= beats.held || undefined}>
          <p>
            <span lang="ja">自爆まで</span> Self-destruction
          </p>
          <EvaCountdownDigits mins="0" secs={left.slice(0, 2)} centis={left.slice(3)} />
        </div>
        <Display scene={scene} />
        <ul>
          {units.map((unit, index) => (
            <li key={unit} style={{ '--held': (1 - taken[index]) * 100 + '%' } as CSSProperties}>
              <span>{unit.replace('-', '·')}</span>
              <i />
              <b>{Math.ceil((1 - taken[index]) * 100)}%</b>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  )
}

/**
 * Plays the incident over the whole window, as a series of the screens of the command room. The
 * keys of the operator write the program of Dr. Akagi; without them it writes itself. Without
 * motion, only the end is shown.
 */
export function Incident({ still, volume, end }: { still: boolean; volume: number; end: () => void }) {
  const from = still ? beats.clear : 0
  const [time, setTime] = useState(from)
  const now = useRef(from)
  const helped = useRef<Help>(new Map())
  useEffect(() => {
    const pending = keys.filter(({ at }) => at >= from)
    let timer: ReturnType<typeof setInterval> | undefined
    let touched = -1
    const music = score(from, volume)
    const press = (sample: string) => {
      playTypingSample(sample, true, volume)
      setTimeout(() => playTypingSample(sample, false, volume), 55)
    }
    const run = () => {
      const began = performance.now()
      timer = setInterval(() => {
        const t = from + (performance.now() - began) / 1000
        now.current = t
        while (pending.length && pending[0].at <= t) {
          const { letter } = pending.shift()!
          // The keys that send the program and end the incident are hers.
          if (t - touched > 0.5 || t >= beats.held) press(letterSample(letter))
        }
        if (t >= beats.end) end()
        else setTime(t)
      }, 33)
    }
    // The picture waits for the score, but not for a missing audio device.
    let stopped = false
    if (volume) {
      const late = new Promise((resolve) => setTimeout(resolve, 800))
      void Promise.race([music.started, late]).then(() => !stopped && run())
    } else run()

    const type = (event: KeyboardEvent) => {
      const sample = typingSample(event)
      if (!sample || now.current < beats.terminal || now.current >= beats.held) return
      event.preventDefault()
      touched = now.current
      help(helped.current, now.current)
      press(sample)
    }
    window.addEventListener('keydown', type)
    return () => {
      stopped = true
      clearInterval(timer)
      window.removeEventListener('keydown', type)
      music.stop()
    }
  }, [from, volume, end])

  const scene = sceneAt(time)
  const { notice, shot } = scene
  const left = scene.countdown ?? 20
  return (
    <section
      className="incident"
      aria-label="Replay of the Iruel incident"
      data-shot={shot}
      data-danger={time >= beats.held ? undefined : left <= 5 ? 'last' : left <= 10 ? 'near' : undefined}
    >
      <div className="incident-shot" aria-hidden="true" inert>
        {shot === 'partition' && <Partition {...scene} />}
        {shot === 'password' && <Password {...scene} />}
        {shot === 'map' && <SystemMap {...scene} />}
        {shot === 'panel' && <MainDisplay scene={scene} time={time} />}
        {shot === 'terminal' && <Terminal scene={scene} time={time} helped={helped.current} />}
        {shot === 'thanks' && <Lines entries={thanks} time={time} />}
      </div>
      <footer>
        {shot !== 'thanks' && <span lang="ja">{notice[0]}</span>}
        <p role="status">{notice[1]}</p>
        <button onClick={end}>
          <kbd>Esc</kbd> Stop
        </button>
      </footer>
    </section>
  )
}
