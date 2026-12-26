import { chmodSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { side } from './council.mjs'

export function openLog(path) {
  const db = new DatabaseSync(path)
  if (path !== ':memory:') chmodSync(path, 0o600)
  db.exec(
    'PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS decisions(id INTEGER PRIMARY KEY AUTOINCREMENT, proposal TEXT, payload TEXT)',
  )
  const insert = db.prepare('INSERT INTO decisions(proposal,payload) VALUES (?,?)')
  const search = db.prepare(
    `SELECT id,payload FROM decisions WHERE instr(lower(proposal),lower(?))>0 AND json_extract(payload, '$.outcome') IS NOT 'answered' ORDER BY id DESC LIMIT 100`,
  )
  const all = db.prepare(
    `SELECT payload FROM decisions WHERE json_extract(payload, '$.outcome') IS NOT 'answered'`,
  )
  const lookup = db.prepare('SELECT payload FROM decisions WHERE id=?')
  const remove = db.prepare('DELETE FROM decisions WHERE id=?')
  return {
    save(record) {
      const { lastInsertRowid: id } = insert.run(record.proposal, JSON.stringify(record))
      return { id, ...record }
    },
    search: (term) => search.all(term).map(({ id, payload }) => ({ id, ...JSON.parse(payload) })),
    get(id) {
      const row = lookup.get(id)
      return row ? { id, ...JSON.parse(row.payload) } : undefined
    },
    // How the three units have voted over every saved decision.
    stats() {
      const records = all.all().map(({ payload }) => JSON.parse(payload))
      const outcomes = {}
      const units = [0, 1, 2].map(() => ({
        approve: 0,
        conditional: 0,
        reject: 0,
        pending: 0,
        offline: 0,
        changed: 0,
      }))
      const pairs = [
        [0, 1],
        [0, 2],
        [1, 2],
      ].map((pair) => ({ units: pair, agreed: 0, shared: 0 }))
      for (const { outcome, rounds } of records) {
        outcomes[outcome] = (outcomes[outcome] ?? 0) + 1
        const first = rounds[0].map((report) => report.vote)
        const final = rounds.at(-1).map((report) => report.vote)
        final.forEach((vote, i) => {
          units[i][vote]++
          if (vote !== first[i] && first[i] !== 'offline') units[i].changed++
        })
        // The first round, before the units read one another, shows how alike they judge.
        for (const pair of pairs) {
          const [a, b] = pair.units.map((i) => first[i])
          if (a === 'offline' || b === 'offline') continue
          pair.shared++
          if (side(a) === side(b)) pair.agreed++
        }
      }
      return { total: records.length, outcomes, units, pairs }
    },
    remove: (id) => {
      remove.run(id)
    },
    close: () => db.close(),
  }
}
