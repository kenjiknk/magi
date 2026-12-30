import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import Panel from './Panel'
import LiveConsole from './LiveConsole'
import { Boot, READY } from './Boot'
import { Configuration } from './Configuration'
import { EvaAlertFlash } from './components/evangelion/alert-flash'
import { EvaShell } from './components/evangelion/shell'
import { Deliberation, type DeliberationTab } from './Deliberation'
import { Log } from './Log'
import { Manual } from './Manual'
import { ModelPicker, useModels } from './ModelPicker'
import { EvaStatusPlate } from './components/evangelion/sync/status-plate'
import { Incident } from './Incident'
import { isIntrusion } from './intrusion'
import { ruleOf, summary, voteKanji } from './verdict'
import { advance, deliberate, play, type SoundEvent } from './sound'
import { playTypingSample, typingSample } from './typing-sound'
import {
  defaults,
  isHosted,
  providers,
  units,
  roles,
  message,
  type Baseline,
  type Context,
  type Profile,
  type Phase,
  type Decision,
  type Update,
  type Report,
} from './types'

// Chooses the model of one unit from the panel. It is saved at once.
function UnitModel({
  index,
  profile,
  change,
  busy,
}: {
  index: number
  profile: Profile
  change: (value: Profile) => void
  busy: boolean
}) {
  const { catalog } = useModels(profile)
  const [status, note] = useState('')
  const settings = profile.settings ?? defaults
  return (
    <section className="unit-model">
      <h3>
        Model <span lang="ja">思考基盤</span>
      </h3>
      <ModelPicker
        index={index}
        unit={units[index]}
        target={settings.config[index]}
        catalog={catalog}
        disabled={busy}
        choose={async (chosen) => {
          // Before the first save the other units have no model yet, so they start with this one.
          const config = settings.config.map((unit, i) => (i === index || !unit.model ? chosen : unit))
          try {
            change(await window.magi.save({ ...settings, config }))
            note(
              profile.settings
                ? 'Saved. Used from the next vote.'
                : 'Saved for all three units. Open each one to change it.',
            )
          } catch (error) {
            note(message(error))
          }
        }}
      />
      <p role="status" className="hint">
        {busy ? 'The model can be changed after the vote.' : status}
      </p>
    </section>
  )
}

function Analysis({ index, reports, model }: { index: number; reports: Report[]; model?: string }) {
  return (
    <>
      <h3>
        {roles[index]}
        {reports.length > 0 && ' / ' + model}
      </h3>
      {!reports.length && <p>The report of this unit appears here after a vote.</p>}
      {reports.map((r, n) => (
        <section key={n}>
          <div className="report-head">
            <h3>
              Round 0{n + 1} / {r.vote}
            </h3>
            <EvaStatusPlate
              live={false}
              tone={voteTone[r.vote]}
              label={r.vote.toUpperCase()}
              labelJp={<span lang="ja">{voteKanji[r.vote]}</span>}
            />
          </div>
          {r.fault && (
            <p role="note">
              {r.vote === 'offline' ? 'No answer. ' : 'The review failed, so the first vote stands. '}
              {r.fault}
            </p>
          )}
          {r.vote !== 'offline' && (
            <>
              <p>{r.rationale}</p>
              {r.risk && (
                <>
                  <strong>Main risk</strong>
                  <p>{r.risk}</p>
                </>
              )}
              {r.condition && (
                <>
                  <strong>{r.vote === 'conditional' ? 'Only if' : 'Reconsider if'}</strong>
                  <p>{r.condition}</p>
                </>
              )}
              {r.exchange && (
                <>
                  <strong>To {r.exchange.to}</strong>
                  <p>{r.exchange.reply}</p>
                </>
              )}
            </>
          )}
        </section>
      ))}
    </>
  )
}
const titles = {
  settings: ['SYSTEM CONFIGURATION', '系統設定'],
  history: ['DECISION LOG', '決議記録'],
  deliberation: ['DELIBERATION', '審議'],
  consent: ['EXTERNAL TRANSMISSION', '外部送信'],
  manual: ['OPERATIONS MANUAL', '操作手引'],
}
type Overlay = 'settings' | 'history' | 'consent' | 'deliberation' | 'manual' | number
const voteTone = {
  approve: 'ok',
  conditional: 'warn',
  reject: 'alert',
  pending: 'warn',
  offline: 'alert',
} as const
const emptyContext: Context = { attachments: [] }
export default function App() {
  const [profile, change] = useState<Profile>({ key: false, sounds: [], secure: false })
  const [proposal, edit] = useState('')
  const [overlay, show] = useState<Overlay>()
  const [record, select] = useState<Decision>()
  const [context, setContext] = useState<Context>(emptyContext)
  const [branch, setBranch] = useState<Baseline>()
  const [tab, switchTab] = useState<DeliberationTab>('Context')
  const [activeReply, selectReply] = useState<string>()
  const [question, setQuestion] = useState('')
  const [checkError, setCheckError] = useState('')
  const [ready, setReady] = useState(false)
  const [checking, setChecking] = useState(false)
  const [events, update] = useState<Update[]>([])
  const [error, warn] = useState('')
  const [running, run] = useState(false)
  const [live, setLive] = useState(false)
  const [alarm, raise] = useState<'deadlock' | 'error'>()
  const silence = useCallback(() => raise(undefined), [])
  const [intruded, intrude] = useState(false)
  const repel = useCallback(() => {
    intrude(false)
    edit('')
  }, [])
  const [audioError, mute] = useState(false)
  const [boot, setBoot] = useState<'wait' | 'on' | 'off'>('wait')
  const skipBoot = useCallback(() => advance(READY), [])
  const endBoot = useCallback(() => setBoot('off'), [])
  const input = useRef<HTMLTextAreaElement>(null)
  const prompt = useRef<HTMLLabelElement>(null)
  const typingKeys = useRef(new Map<string, string>())
  const modal = useRef<HTMLDialogElement>(null)
  const busy = useRef(false)
  const settings = profile.settings ?? defaults
  const config = record?.config ?? settings.config
  const localCount = config.filter((c) => !isHosted(c, settings.server)).length
  const remoteProviders = settings.config.filter((unit) => isHosted(unit, settings.server))
  const remoteCount = remoteProviders.length
  const remoteNames = [...new Set(remoteProviders.map((unit) => providers[unit.provider].name))].join(
    ' and ',
  )
  const round =
    record?.rounds.length ??
    (events.some((e) => e.round === 1) ? 2 : running ? 1 : events.length ? 1 : 0)
  const phase: Phase = error
    ? 'error'
    : (record?.outcome ?? (running ? (round === 2 ? 'review' : 'voting') : 'standby'))
  const updates: Update[] = record
    ? record.rounds[round - 1].map((report, index) => ({
        index,
        round: round - 1,
        status: report.vote,
        report,
      }))
    : events.filter((e) => e.round === round - 1)
  const replies = (
    record?.rounds[1] ??
    events.flatMap((event) => (event.round === 1 && event.report ? [event.report] : []))
  ).filter((report) => report.exchange)
  const latestReply = replies.at(-1)
  const checker = settings.config[0]
  const checkRemote = isHosted(checker, settings.server) ? providers[checker.provider].name : ''
  const directory = 'operator@magi:~/dilemma$'
  const close = () => {
    if (checking) void window.magi.cancel()
    show(undefined)
  }
  function openDeliberation(next: DeliberationTab, from?: string) {
    switchTab(next)
    selectReply(from)
    show('deliberation')
  }
  const review = () =>
    openDeliberation(
      record ? 'Verdict' : replies.length || running ? 'Exchanges' : branch ? 'Compare' : 'Context',
    )
  function restoreContext(next: Context) {
    setContext(next)
    setQuestion(next.clarification?.question ?? '')
    setReady(false)
    setCheckError('')
  }
  function sentContext() {
    const clarification = context.clarification
    return { attachments: context.attachments, ...(clarification?.answer.trim() && { clarification }) }
  }
  async function checkDilemma() {
    if (busy.current || !proposal.trim() || !profile.settings) return
    busy.current = true
    setChecking(true)
    setCheckError('')
    setReady(false)
    try {
      const result = await window.magi.clarify(proposal.trim(), !!checkRemote, sentContext())
      if (result !== null) {
        setReady(!result)
        setQuestion(result)
      }
    } catch (error) {
      setCheckError(message(error))
    } finally {
      busy.current = false
      setChecking(false)
    }
  }
  function sound(name: SoundEvent, p = profile) {
    return play(name, (p.settings ?? defaults).volume, p.sounds.includes(name)).catch(() => mute(true))
  }
  useEffect(() => {
    window.magi
      .load()
      .then(async (p) => {
        change(p)
        const started = sound('startup', p)
        const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        if (still || !(p.settings ?? defaults).motion) {
          setBoot('off')
          void started.then(skipBoot)
          return
        }
        // The picture waits for the sound, but not for a missing audio device.
        await Promise.race([started, new Promise((resolve) => setTimeout(resolve, 800))])
        setBoot('on')
      })
      .catch((e) => {
        setBoot('off')
        warn(message(e))
      })
  }, [])
  useEffect(
    () =>
      window.magi.listen((e) => {
        update((old) => [...old.filter((v) => v.round !== e.round || v.index !== e.index), e])
        if (e.report) sound(e.report.fault ? 'error' : 'vote')
      }),
    [profile],
  )
  // The alarm is a flourish: any key or click clears it.
  useEffect(() => {
    if (!alarm) return
    window.addEventListener('pointerdown', silence)
    window.addEventListener('keydown', silence)
    return () => {
      window.removeEventListener('pointerdown', silence)
      window.removeEventListener('keydown', silence)
    }
  }, [alarm, silence])
  useEffect(() => {
    if (running) return deliberate(settings.volume)
  }, [running, settings.volume])
  useEffect(() => {
    if (overlay === undefined) {
      modal.current?.close()
      return
    }
    modal.current?.showModal()
    // Without this the browser selects the first button, which closes the window.
    modal.current?.querySelector<HTMLElement>('[data-focus], h2')?.focus()
  }, [overlay])
  // The terminal is ready to type into as soon as the start-up ends.
  useEffect(() => {
    if (boot === 'off' && !running && !intruded) input.current?.focus()
  }, [boot, running, intruded])
  function reset() {
    select(undefined)
    warn('')
    update([])
  }
  // The prompt remembers earlier proposals, as a shell does.
  const recalled = useRef<{ list: string[]; at: number }>(undefined)
  async function recall(step: 1 | -1) {
    let memory = recalled.current
    if (!memory) {
      const entries = await window.magi.history('')
      memory = { list: [...new Set(entries.map((entry) => entry.proposal))], at: -1 }
    }
    const at = Math.min(memory.at + step, memory.list.length - 1)
    recalled.current = at < 0 ? undefined : { ...memory, at }
    if (at === memory.at) return
    reset()
    edit(memory.list[at] ?? '')
    restoreContext({ attachments: context.attachments })
  }
  function view(entry: Decision) {
    reset()
    select(entry)
    edit(entry.proposal)
    setBranch(undefined)
    restoreContext(entry.context ?? emptyContext)
    close()
  }
  function startVariant(source: Decision) {
    const reports = source.rounds.at(-1)
    if (!reports) return
    reset()
    edit(source.proposal)
    restoreContext(source.context ?? emptyContext)
    setBranch({
      id: source.id,
      proposal: source.proposal,
      outcome: source.outcome,
      reports,
      config: source.config,
    })
    close()
    input.current?.focus()
  }
  function sayAlarm(kind: 'deadlock' | 'error') {
    if (settings.motion && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) raise(kind)
  }
  async function submit(consent = false) {
    if (busy.current || !proposal.trim()) return
    if (isIntrusion(proposal)) {
      reset()
      intrude(true)
      return
    }
    if (!profile.settings) {
      show('settings')
      return
    }
    if (!consent && remoteCount > 0) {
      show('consent')
      return
    }
    close()
    reset()
    run(true)
    busy.current = true
    sound('submit')
    try {
      const snapshot = sentContext()
      const result =
        snapshot.attachments.length || snapshot.clarification || branch || live
          ? await window.magi.start(proposal.trim(), consent, {
              context: snapshot,
              baseId: branch?.id,
              live,
            })
          : await window.magi.start(proposal.trim(), consent)
      if (result) {
        select(result)
        setBranch(undefined)
        sound(result.outcome)
        if (result.outcome === 'deadlock') sayAlarm('deadlock')
      } else update([])
    } catch (e) {
      warn(message(e))
      sound('error')
      sayAlarm('error')
    } finally {
      busy.current = false
      run(false)
    }
  }
  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      if (intruded) {
        if (e.key === 'Escape') repel()
        else if (e.key === 'F11') window.magi.fullscreen()
        else return
        e.preventDefault()
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        if (overlay !== undefined) close()
        else if (running) window.magi.cancel()
        else input.current?.blur()
        return
      }
      if (overlay !== undefined) return
      if (e.key === 'F11') window.magi.fullscreen()
      else if (e.key === 'F1') show('manual')
      else if (e.key === 'F2') setLive((value) => !value)
      else if (e.key === 'F3') review()
      else if ((e.key === 'F5' || (e.ctrlKey && e.key === ',')) && !running) show('settings')
      else if ((e.key === 'F4' || (e.ctrlKey && e.key === 'h')) && !running) show('history')
      else if (
        e.key === 'Enter' &&
        (e.ctrlKey || (e.target === input.current && !e.shiftKey && !e.isComposing))
      )
        submit()
      else if (/^[123]$/.test(e.key) && (e.ctrlKey || e.target !== input.current))
        show(Number(e.key) - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })
  const liveEvents: Update[] =
    events.length || !record
      ? events
      : record.rounds.flatMap((results, r) =>
          results.map((report, index) => ({ index, round: r, status: report.vote, report })),
        )
  const display = (
    <div className="display">
      <Panel
        phase={phase}
        open={show}
        updates={updates}
        id={record?.id}
        localCount={localCount}
        limit={settings.limit}
        rule={record ? ruleOf(record) : (settings.rule ?? 'majority')}
        exchange={latestReply}
        openExchange={(from) => openDeliberation('Exchanges', from)}
      />
    </div>
  )
  return (
    <main
      className={
        (live ? 'live-mode ' : '') +
        (settings.crt ? 'crt ' : '') +
        (settings.motion ? 'motion ' : '') +
        (boot === 'on' ? 'booting' : '')
      }
    >
      {boot === 'wait' && <div className="boot-wait" />}
      {intruded && (
        <Incident
          still={!settings.motion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches}
          volume={settings.volume}
          sound={(name) => void sound(name)}
          end={repel}
        />
      )}
      {boot === 'on' && <Boot profile={profile} skip={skipBoot} end={endBoot} />}
      <div className="workstation">
        {live ? (
          <LiveConsole config={config} events={liveEvents} round={round} running={running}>
            {display}
          </LiveConsole>
        ) : (
          display
        )}
        <div className="console">
          <div className="command" style={{ '--prompt': directory.length + 1 + 'ch' } as CSSProperties}>
            <label ref={prompt} className="prompt" htmlFor="dilemma">
              {directory}
            </label>
            <textarea
              ref={input}
              id="dilemma"
              rows={2}
              aria-label="Dilemma"
              maxLength={8000}
              disabled={running || checking || intruded}
              value={proposal}
              onKeyDown={(event) => {
                const arrow = { ArrowUp: 1, ArrowDown: -1 }[event.key] as 1 | -1 | undefined
                if (arrow && (!proposal || recalled.current)) {
                  event.preventDefault()
                  void recall(arrow)
                }
                const sample = typingSample(event.nativeEvent)
                if (!sample || !settings.volume) return
                typingKeys.current.set(event.code, sample)
                playTypingSample(sample, true, settings.volume)
              }}
              onKeyUp={(event) => {
                const sample = typingKeys.current.get(event.code)
                if (!sample) return
                typingKeys.current.delete(event.code)
                playTypingSample(sample, false, settings.volume)
              }}
              onBlur={() => typingKeys.current.clear()}
              onScroll={(event) => {
                // The prompt scrolls away with the first line.
                prompt.current!.hidden = event.currentTarget.scrollTop > 0
              }}
              spellCheck={false}
              onChange={(e) => {
                recalled.current = undefined
                reset()
                edit(e.target.value)
                if (!branch) restoreContext({ attachments: context.attachments })
                else setReady(false)
              }}
            />
            <div className="output">
              <span role="status" className={error ? 'error' : running ? 'busy' : ''}>
                {error ||
                  (running
                    ? 'Round 0' +
                      round +
                      ' / ' +
                      updates.filter((t) => t.report).length +
                      ' of 3 reports received'
                    : record
                      ? summary(record)
                      : !profile.settings
                        ? 'No models selected. F5 opens Settings, F1 the manual.'
                        : audioError
                          ? 'Check audio clips'
                          : '')}
              </span>
              {running ? (
                <button className="danger" onClick={() => window.magi.cancel()}>
                  <kbd>Esc</kbd> Cancel
                </button>
              ) : (
                <button className="primary" disabled={!proposal.trim()} onClick={() => submit()}>
                  <kbd>Enter</kbd> Submit{remoteCount ? ' · ' + remoteNames : ''}
                </button>
              )}
            </div>
          </div>
          <footer>
            <button onClick={() => show('manual')}>
              <kbd>F1</kbd> Manual
            </button>
            <button aria-pressed={live} onClick={() => setLive((value) => !value)}>
              <kbd>F2</kbd> Live Console
            </button>
            <button onClick={review}>
              <kbd>F3</kbd> Deliberation
              {context.attachments.length ? ' · ' + context.attachments.length : ''}
            </button>
            <button onClick={() => show('history')} disabled={running}>
              <kbd>F4</kbd> Log
            </button>
            <button onClick={() => show('settings')} disabled={running}>
              <kbd>F5</kbd> Settings
            </button>
            <button onClick={() => window.magi.fullscreen()}>
              <kbd>F11</kbd> Screen
            </button>
          </footer>
        </div>
      </div>
      {alarm && (
        <EvaAlertFlash
          variant={alarm === 'error' ? 'emergency' : 'danger'}
          word={alarm === 'error' ? 'EMERGENCY' : 'DEADLOCK'}
          jp={alarm === 'error' ? '非常事態' : '膠着'}
          rate={1}
          duration={2600}
          onDone={silence}
        />
      )}
      <dialog ref={modal} aria-labelledby="heading" onCancel={close}>
        {overlay !== undefined && (
          <EvaShell className="dialog-stage">
            <header>
              <h2 id="heading" tabIndex={-1}>
                {typeof overlay === 'number' ? units[overlay].replace('-', '·') : titles[overlay][0]}{' '}
                <span lang="ja">{typeof overlay === 'number' ? '個別報告' : titles[overlay][1]}</span>
              </h2>
              <button onClick={close}>
                Close <kbd>Esc</kbd>
              </button>
            </header>
            {overlay === 'settings' && <Configuration profile={profile} change={change} close={close} />}
            {overlay === 'manual' && <Manual />}
            {overlay === 'history' && (
              <Log
                read={view}
                deleted={(id) => {
                  if (record?.id === id) {
                    reset()
                    edit('')
                    restoreContext(emptyContext)
                  }
                }}
              />
            )}
            {overlay === 'deliberation' && (
              <Deliberation
                tab={tab}
                switchTab={switchTab}
                contextProps={{
                  context,
                  change: (next) => {
                    setContext(next)
                    setReady(false)
                  },
                  question,
                  check: checkDilemma,
                  checking,
                  checkError,
                  ready,
                  checkAllowed:
                    !!profile.settings && !!proposal.trim() && !context.clarification?.answer.trim(),
                  clearQuestion: () => restoreContext({ attachments: context.attachments }),
                  busy: running || checking,
                  remote: checkRemote,
                }}
                replies={replies}
                selected={activeReply}
                record={record}
                branch={branch}
                clearVariant={() => setBranch(undefined)}
                startVariant={startVariant}
              />
            )}
            {overlay === 'consent' && (
              <>
                <p>
                  This vote sends your proposal and any attached text to {remoteNames}. It makes up to{' '}
                  {2 * remoteCount} requests, plus one repeat for each that fails, and they may count
                  against your balance or account limits. If the units disagree, each model also receives
                  the first reports of the others.
                </p>
                <button className="primary" onClick={() => submit(true)}>
                  Allow for this vote
                </button>
              </>
            )}
            {typeof overlay === 'number' && (
              <>
                <UnitModel index={overlay} profile={profile} change={change} busy={running} />
                <Analysis
                  index={overlay}
                  model={config[overlay].model}
                  reports={
                    record
                      ? record.rounds.map((rs) => rs[overlay])
                      : events.flatMap((e) => (e.index === overlay && e.report ? [e.report] : []))
                  }
                />
              </>
            )}
          </EvaShell>
        )}
      </dialog>
    </main>
  )
}
