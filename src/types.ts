export const units = ['MELCHIOR-1', 'BALTHASAR-2', 'CASPER-3']
export const roles = ['The scientist', 'The mother', 'The woman']
export const sounds = [
  'startup',
  'submit',
  'vote',
  'approved',
  'rejected',
  'deadlock',
  'pending',
  'error',
] as const
export type Provider = 'ollama' | 'local' | 'custom' | 'openrouter' | 'claude' | 'codex' | 'opencode'
export const providers: Record<Provider, { name: string; hosted: boolean }> = {
  ollama: { name: 'Ollama', hosted: false },
  local: { name: 'Local server', hosted: false },
  custom: { name: 'Your server', hosted: true },
  claude: { name: 'Claude CLI', hosted: true },
  codex: { name: 'Codex CLI', hosted: true },
  opencode: { name: 'OpenCode', hosted: true },
  openrouter: { name: 'OpenRouter', hosted: true },
}
// A typed server can be on this computer too.
export const isHosted = ({ provider }: Target, server = '') =>
  provider === 'custom'
    ? !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/.test(server)
    : providers[provider].hosted
export type Model = { id: string; efforts: string[] }
export type Target = { provider: Provider; model: string; effort?: string }
export type Rule = 'majority' | 'unanimous'
export type Settings = {
  config: Target[]
  server?: string
  limit: number
  rule?: Rule
  crt: boolean
  motion: boolean
  volume: number
}
export type Profile = { settings?: Settings; key: boolean; secure: boolean; sounds: string[] }
export type Vote = 'approve' | 'conditional' | 'reject' | 'pending' | 'offline'
export type Exchange = { to: string; objection: string; reply: string }
export type Report = {
  unit: string
  vote: Vote
  rationale: string
  risk: string
  condition: string
  exchange?: Exchange
  // Why the unit gave no answer, or why only its first vote stands.
  fault?: string
}
export type Context = {
  attachments: { name: string; text: string }[]
  clarification?: { question: string; answer: string }
}
export type Baseline = {
  id: number
  proposal: string
  outcome: Decision['outcome']
  reports: Report[]
  config?: Target[]
}
export type DilemmaOptions = { context?: Context; baseId?: number; live?: boolean }
export type Decision = {
  id: number
  proposal: string
  time: number
  outcome: 'approved' | 'rejected' | 'pending' | 'deadlock'
  rule?: Rule
  rounds: Report[][]
  config: Target[]
  context?: Context
  baseline?: Baseline
}
export type Update = {
  index: number
  round: number
  status: Vote | 'working'
  retry?: boolean
  report?: Report
  preview?: { rationale?: string; reply?: string }
  startedAt?: number
  completedAt?: number
}
export type Stats = {
  total: number
  outcomes: Partial<Record<Decision['outcome'], number>>
  units: (Record<Vote, number> & { changed: number })[]
  pairs: { units: number[]; agreed: number; shared: number }[]
}
export type HostMetrics = {
  sampledAt: number
  cpu: number | null
  threads: number
  cores: (number | null)[]
  memory: { total: number; used: number }
  gpu: { busy: number; shared: number | null } | null
  network: { rx: number; tx: number }
  disk: { available: number; capacity: number } | null
  uptime: number
  processes: { count: number; rows: HostProcess[] } | null
}
export type HostProcess = {
  pid: number
  name: string
  state: string
  cpu: number | null
  memory: number | null
}
export type Phase = Decision['outcome'] | 'standby' | 'error' | 'review' | 'voting'
export const defaults: Settings = {
  config: units.map(() => ({ provider: 'ollama', model: '' })),
  limit: 1024,
  rule: 'majority',
  crt: true,
  motion: true,
  volume: 40,
}
declare global {
  interface Window {
    magi: {
      load(): Promise<Profile>
      metrics(): Promise<HostMetrics>
      save(s: Settings, key?: string): Promise<Profile>
      history(term: string): Promise<Decision[]>
      stats(): Promise<Stats>
      remove(id: number): Promise<void>
      start(proposal: string, consent: boolean, options?: DilemmaOptions): Promise<Decision | null>
      clarify(proposal: string, consent: boolean, context: Context): Promise<string | null>
      cancel(): Promise<void>
      models(provider: Provider, given?: string): Promise<Model[]>
      test(
        index: number,
        unit: Target,
        key?: string,
        server?: string,
      ): Promise<{ vote: Vote; rationale: string; time: number } | null>
      fullscreen(): Promise<void>
      listen(handler: (event: Update) => void): () => void
      sound(event: string): Promise<Uint8Array>
      importSound(event: string): Promise<Profile>
      clearSound(event: string): Promise<Profile>
    }
  }
}
export function message(error: unknown) {
  return String(error)
    .split('Error: ')
    .pop()!
    .replace('fetch failed', 'Connection failed. Check your provider and network.')
}
