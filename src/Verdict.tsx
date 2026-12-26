import { EvaStatTile } from './components/evangelion/sync/stat-tile'
import { EvaStatusPlate, type EvaStatusTone } from './components/evangelion/sync/status-plate'
import type { Decision, Report } from './types'
import { ruleNames, ruleOf, verdict, voteKanji } from './verdict'

const outcomes: Record<Decision['outcome'], [EvaStatusTone, string]> = {
  approved: ['ok', '可決'],
  rejected: ['alert', '否決'],
  pending: ['warn', '保留'],
  deadlock: ['alert', '膠着'],
}

function Position({ report, field }: { report: Report; field: 'rationale' | 'risk' | 'condition' }) {
  if (!report[field]) return null
  return (
    <p>
      <strong>{report.unit}</strong> {report[field]}
    </p>
  )
}

// Everything here is quoted from the reports. No further model is asked to interpret them.
export function Verdict({ record }: { record: Decision }) {
  const { tally, carried, against, conditional, offline, changed } = verdict(record)
  const settled = (carried.length ? carried : against).filter(
    (report) => report.condition && !conditional.includes(report),
  )
  const [tone, kanji] = outcomes[record.outcome]
  const [rule, ruleKanji] = ruleNames[ruleOf(record)]
  return (
    <>
      <div className="verdict-head">
        <EvaStatusPlate
          live={false}
          tone={tone}
          label={record.outcome.toUpperCase()}
          labelJp={<span lang="ja">{kanji}</span>}
        />
        <EvaStatTile label="APPROVE" labelJp={<span lang="ja">可決</span>} value={tally[0]} tone="ok" />
        <EvaStatTile
          label="REJECT"
          labelJp={<span lang="ja">否決</span>}
          value={tally[1]}
          tone="alert"
        />
        <EvaStatTile
          label="RULE"
          labelJp={<span lang="ja">{ruleKanji}</span>}
          value={rule.toUpperCase()}
        />
      </div>
      <section>
        <h3>Proposal</h3>
        <p>{record.proposal}</p>
      </section>
      {carried.length > 0 && (
        <section>
          <h3>
            Decided by <span lang="ja">決定理由</span>
          </h3>
          {carried.map((report) => (
            <Position key={report.unit} report={report} field="rationale" />
          ))}
        </section>
      )}
      {conditional.length > 0 && (
        <section>
          <h3>
            On condition <span lang="ja">条件</span>
          </h3>
          {conditional.map((report) => (
            <Position key={report.unit} report={report} field="condition" />
          ))}
        </section>
      )}
      <section>
        {against.length > 0 ? (
          <>
            <h3>
              {carried.length ? 'Dissent' : 'Positions'}{' '}
              <span lang="ja">{carried.length ? '反対意見' : '各案'}</span>
            </h3>
            {against.map((report) => (
              <div key={report.unit}>
                <Position report={report} field="rationale" />
                {report.risk && <p className="verdict-risk">{report.risk}</p>}
              </div>
            ))}
          </>
        ) : (
          <>
            <h3>
              Main risks <span lang="ja">危険</span>
            </h3>
            {carried.map((report) => (
              <Position key={report.unit} report={report} field="risk" />
            ))}
          </>
        )}
      </section>
      {settled.length > 0 && (
        <section>
          <h3>
            What would change it <span lang="ja">再審条件</span>
          </h3>
          {settled.map((report) => (
            <Position key={report.unit} report={report} field="condition" />
          ))}
        </section>
      )}
      {(changed.length > 0 || offline.length > 0) && (
        <section>
          <h3>
            During the vote <span lang="ja">経過</span>
          </h3>
          {changed.map(({ unit, before, after }) => (
            <p key={unit}>
              <strong>{unit}</strong> changed from {before} <span lang="ja">{voteKanji[before]}</span> to{' '}
              {after} <span lang="ja">{voteKanji[after]}</span> in review.
            </p>
          ))}
          {offline.map((report) => (
            <p key={report.unit}>
              <strong>{report.unit}</strong> did not answer. {report.fault}
            </p>
          ))}
        </section>
      )}
    </>
  )
}
