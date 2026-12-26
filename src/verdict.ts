import { units, type Decision, type Report, type Rule, type Vote } from './types'

export const ruleNames: Record<Rule, [string, string]> = {
  majority: ['Majority', '多数決'],
  unanimous: ['Unanimous', '全会一致'],
}
export const voteKanji: Record<Vote, string> = {
  approve: '可決',
  reject: '否決',
  pending: '保留',
  offline: '通信途絶',
}

// Records kept before the rule could be chosen needed all three units to agree.
export const ruleOf = (record: Decision): Rule => record.rule ?? 'unanimous'

export function verdict(record: Decision) {
  const reports = record.rounds.at(-1)!
  const by = (vote: Vote) => reports.filter((report) => report.vote === vote)
  const winning = { approved: 'approve', rejected: 'reject', pending: undefined, deadlock: undefined }[
    record.outcome
  ] as Vote | undefined
  const carried: Report[] = winning ? by(winning) : []
  return {
    tally: [by('approve').length, by('reject').length] as const,
    carried,
    against: reports.filter((report) => !carried.includes(report) && report.vote !== 'offline'),
    offline: by('offline'),
    changed: reports.flatMap((report, index) => {
      const before = record.rounds[0][index].vote
      return before === report.vote ? [] : [{ unit: units[index], before, after: report.vote }]
    }),
  }
}

export function summary(record: Decision) {
  const { tally, carried, against, offline } = verdict(record)
  const names = (reports: Report[]) => reports.map((report) => report.unit).join(' and ')
  const parts = [record.outcome.toUpperCase() + ' ' + tally.join('–')]
  if (carried.length && against.length)
    parts.push(names(against) + (against.length > 1 ? ' dissent' : ' dissents'))
  if (offline.length) parts.push(names(offline) + ' offline')
  return parts.join(' / ')
}
