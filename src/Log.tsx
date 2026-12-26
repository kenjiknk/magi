import { useEffect, useState } from 'react'
import { EvaProgress } from './components/evangelion/progress'
import { EvaStatTile } from './components/evangelion/sync/stat-tile'
import { message, units, type Decision, type Stats } from './types'

const badges = { approved: 'mint', rejected: 'emergency', pending: undefined, deadlock: 'red-plate' }

function Decisions({
  read,
  deleted,
}: {
  read: (entry: Decision) => void
  deleted: (id: number) => void
}) {
  const [term, search] = useState('')
  const [items, set] = useState<Decision[]>([])
  const [confirm, ask] = useState<number>()
  useEffect(() => {
    let alive = true
    window.magi.history(term).then((rows) => {
      if (alive) set(rows)
    })
    return () => {
      alive = false
    }
  }, [term])
  return (
    <>
      <input
        data-focus
        aria-label="Search the log"
        placeholder="Search proposals…"
        value={term}
        onChange={(e) => search(e.target.value)}
      />
      {!items.length && <p>No decisions found.</p>}
      {items.length === 100 && <p>Showing the latest 100. Search to find older ones.</p>}
      {items.map((entry) => (
        <section className="row" key={entry.id}>
          <button className="entry" onClick={() => read(entry)}>
            <span className="eu-badge" data-variant={badges[entry.outcome]}>
              {entry.outcome}
            </span>
            <time>{new Date(entry.time).toLocaleString('en-GB')}</time>
            <span className="entry-votes">
              {entry.rounds.at(-1)!.map(({ vote }, index) => (
                <i key={index} data-vote={vote} title={units[index] + ': ' + vote}>
                  {units[index][0]}
                </i>
              ))}
            </span>
            <p>{entry.proposal}</p>
          </button>
          <button
            onClick={async () => {
              if (confirm !== entry.id) {
                ask(entry.id)
                return
              }
              await window.magi.remove(entry.id)
              deleted(entry.id)
              set(items.filter((row) => row.id !== entry.id))
            }}
          >
            {confirm === entry.id ? 'Confirm deletion' : 'Delete'}
          </button>
        </section>
      ))}
    </>
  )
}

const share = (part: number, whole: number) => (whole ? (100 * part) / whole : 0)

function Patterns() {
  const [stats, set] = useState<Stats>()
  const [error, fail] = useState('')
  useEffect(() => {
    window.magi.stats().then(set, (reason) => fail(message(reason)))
  }, [])
  if (error) return <p role="alert">{error}</p>
  if (!stats) return <p>Reading the log…</p>
  if (!stats.total) return <p>Patterns appear after the first vote.</p>
  return (
    <>
      <div className="verdict-head">
        <EvaStatTile label="DECISIONS" labelJp={<span lang="ja">決議</span>} value={stats.total} />
        <EvaStatTile label="APPROVED" value={stats.outcomes.approved ?? 0} tone="ok" />
        <EvaStatTile label="REJECTED" value={stats.outcomes.rejected ?? 0} tone="alert" />
        <EvaStatTile label="PENDING" value={stats.outcomes.pending ?? 0} tone="warn" />
        <EvaStatTile label="DEADLOCK" value={stats.outcomes.deadlock ?? 0} tone="alert" />
      </div>
      <section>
        <h3>
          Votes by unit <span lang="ja">各機投票</span>
        </h3>
        <table className="eu-table">
          <thead>
            <tr>
              <th scope="col">Unit</th>
              <th scope="col">Approve</th>
              <th scope="col">Conditional</th>
              <th scope="col">Reject</th>
              <th scope="col">Pending</th>
              <th scope="col">Offline</th>
              <th scope="col">Changed in review</th>
            </tr>
          </thead>
          <tbody>
            {stats.units.map((unit, index) => (
              <tr key={units[index]}>
                <th scope="row">{units[index]}</th>
                <td>{unit.approve}</td>
                <td>{unit.conditional}</td>
                <td>{unit.reject}</td>
                <td>{unit.pending}</td>
                <td>{unit.offline}</td>
                <td>{unit.changed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section>
        <h3>
          Agreement before review <span lang="ja">一致率</span>
        </h3>
        {stats.pairs.map((pair) => (
          <EvaProgress
            key={pair.units.join()}
            label={pair.units.map((index) => units[index]).join(' / ')}
            value={share(pair.agreed, pair.shared)}
            showValue
            formatValue={() =>
              pair.shared
                ? Math.round(share(pair.agreed, pair.shared)) + '% of ' + pair.shared
                : 'No shared votes'
            }
            tone="amber"
          />
        ))}
        <p>
          Units that nearly always agree add little to the vote. Give them different models, or bring
          them harder proposals.
        </p>
      </section>
    </>
  )
}

export function Log(props: Parameters<typeof Decisions>[0]) {
  const [tab, select] = useState('Decisions')
  return (
    <>
      <nav>
        {['Decisions', 'Patterns'].map((name) => (
          <button key={name} aria-pressed={tab === name} onClick={() => select(name)}>
            {name}
          </button>
        ))}
      </nav>
      {tab === 'Decisions' ? <Decisions {...props} /> : <Patterns />}
    </>
  )
}
