import { units, type Decision, type Report, type Rule, type Vote } from './types'

export const ruleNames: Record<Rule, [string, string]> = {
  majority: ['Majority', '多数決'],
  unanimous: ['Unanimous', '全会一致'],
}
export const voteKanji: Record<Vote, string> = {
  approve: '可決',
  conditional: '条件付',
  reject: '否決',
  pending: '保留',
  offline: '通信途絶',
}

// Records kept before the rule could be chosen needed all three units to agree.
export const ruleOf = (record: Decision): Rule => record.rule ?? 'unanimous'

export function verdict(record: Decision) {
  const reports = record.rounds.at(-1)!
  // A conditional yes is on the side of the approvals.
  const by = (...votes: Vote[]) => reports.filter((report) => votes.includes(report.vote))
  const sides = {
    approved: by('approve', 'conditional'),
    rejected: by('reject'),
    pending: [],
    deadlock: [],
  }
  const carried: Report[] = sides[record.outcome]
  return {
    tally: [sides.approved.length, by('reject').length] as const,
    carried,
    against: reports.filter((report) => !carried.includes(report) && report.vote !== 'offline'),
    conditional: by('conditional'),
    offline: by('offline'),
    changed: reports.flatMap((report, index) => {
      const before = record.rounds[0][index].vote
      return before === report.vote ? [] : [{ unit: units[index], before, after: report.vote }]
    }),
  }
}

export function summary(record: Decision) {
  const { tally, carried, against, conditional, offline } = verdict(record)
  const names = (reports: Report[]) => reports.map((report) => report.unit).join(' and ')
  const parts = [record.outcome.toUpperCase() + ' ' + tally.join('–')]
  if (carried.length && against.length)
    parts.push(names(against) + (against.length > 1 ? ' dissent' : ' dissents'))
  if (conditional.length && record.outcome === 'approved')
    parts.push(names(conditional) + ' on condition')
  if (offline.length) parts.push(names(offline) + ' offline')
  return parts.join(' / ')
}
