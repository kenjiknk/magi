import { useState, type CSSProperties } from 'react'
import { EvaStatusPlate } from './components/evangelion/sync/status-plate'
import { ModelPicker, useModels } from './ModelPicker'
import {
  defaults,
  providers,
  units,
  roles,
  sounds,
  message,
  type Profile,
  type Target,
  type Rule,
} from './types'
import { ruleNames } from './verdict'

import { play } from './sound'

export function Configuration({
  profile,
  change,
  close,
}: {
  profile: Profile
  change: (value: Profile) => void
  close: () => void
}) {
  const { catalog, faults, detect, ask, asked } = useModels(profile)
  const [edited, set] = useState(profile.settings ?? defaults)
  // On the first visit a model that costs nothing is already chosen, if there is one.
  const free = (['ollama', 'local'] as const).find((provider) => catalog[provider]?.length)
  const suggested = !profile.settings && !!free && edited.config === defaults.config
  const draft = suggested
    ? { ...edited, config: units.map(() => ({ provider: free, model: catalog[free]![0].id })) }
    : edited
  const [key, setKey] = useState('')
  const [forget, setForget] = useState(false)
  const [info, note] = useState('')
  const [busy, wait] = useState(false)
  const unsaved =
    !!key || forget || JSON.stringify(draft) !== JSON.stringify(profile.settings ?? defaults)
  const [tab, select] = useState('Units')
  async function action(fn: () => Promise<void>) {
    note('')
    wait(true)
    try {
      await fn()
    } catch (error) {
      note(message(error))
    } finally {
      wait(false)
    }
  }
  const update = (i: number, unit: Target) =>
    set({ ...draft, config: draft.config.map((old, n) => (n === i ? unit : old)) })
  const given = { key: key || undefined, server: draft.server?.trim() || undefined }
  const shown = [
    ...asked,
    ...(['custom', 'openrouter'] as const).filter((name) => catalog[name] || faults[name]),
  ]
  return (
    <>
      <nav>
        {['Units', 'Display & sound'].map((name) => (
          <button
            key={name}
            aria-pressed={tab === name}
            onClick={() => {
              select(name)
              note('')
            }}
          >
            {name}
          </button>
        ))}
      </nav>
      <fieldset disabled={busy}>
        {tab === 'Units' ? (
          <>
            {draft.config.map((unit, i) => (
              <section key={i}>
                <h3>
                  {units[i]} <small>{roles[i]}</small>
                </h3>
                <ModelPicker
                  index={i}
                  unit={units[i]}
                  target={unit}
                  catalog={catalog}
                  choose={(next) => update(i, next)}
                  given={given}
                />
                {i === 0 && (
                  <button
                    className="spread"
                    disabled={!unit.model}
                    onClick={() => set({ ...draft, config: units.map(() => unit) })}
                  >
                    Use for all units
                  </button>
                )}
              </section>
            ))}
            <section>
              <h3>
                Models found <span lang="ja">検出</span>
              </h3>
              <div className="detected">
                {shown.map((provider) => {
                  const found = catalog[provider]
                  const count = found?.length ?? 0
                  return (
                    <EvaStatusPlate
                      key={provider}
                      live={false}
                      tone={count ? 'ok' : found || faults[provider] ? 'neutral' : 'warn'}
                      label={
                        providers[provider].name +
                        (count ? ' ' + count : found || faults[provider] ? ' none' : ' …')
                      }
                    />
                  )
                })}
              </div>
              {shown.map(
                (provider) =>
                  faults[provider] && (
                    <p key={provider} className="hint">
                      {faults[provider]}
                    </p>
                  ),
              )}
              <div className="row">
                <label>
                  Another server <small>any that speaks the OpenAI format, without a key</small>
                  <input
                    placeholder="http://192.168.0.10:8000/v1"
                    value={draft.server ?? ''}
                    onChange={(e) => set({ ...draft, server: e.target.value || undefined })}
                    onBlur={() => given.server && ask('custom', given.server)}
                  />
                </label>
                <button onClick={() => detect(given)}>Search again</button>
              </div>
            </section>
            <section>
              <h3>
                Decision rule <span lang="ja">決議方式</span>
              </h3>
              <div className="segments" role="group" aria-label="Decision rule">
                {(Object.keys(ruleNames) as Rule[]).map((rule) => (
                  <button
                    key={rule}
                    aria-pressed={(draft.rule ?? 'majority') === rule}
                    onClick={() => set({ ...draft, rule })}
                  >
                    {ruleNames[rule][0]} <span lang="ja">{ruleNames[rule][1]}</span>
                  </button>
                ))}
              </div>
              <p>
                Two of three votes carry a majority. For critical decisions, ask for all three: a split
                then ends in deadlock.
              </p>
            </section>
            <div className="row">
              <label>
                OpenRouter API key
                <input
                  type="password"
                  autoComplete="off"
                  disabled={forget}
                  placeholder={
                    profile.key ? 'Key set • leave blank to keep' : 'Only needed for OpenRouter'
                  }
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  onBlur={() => key && ask('openrouter', key)}
                />
              </label>
              <label>
                Token limit <small>not used by the CLIs</small>
                <input
                  type="number"
                  min={256}
                  max={4096}
                  value={draft.limit}
                  onChange={(e) => set({ ...draft, limit: Number(e.target.value) })}
                />
              </label>
            </div>
            <p>
              {profile.secure
                ? 'Keyring encryption available.'
                : 'No keyring detected. The key stays in memory for this session.'}
            </p>
            {profile.key && (
              <label>
                <input type="checkbox" checked={forget} onChange={(e) => setForget(e.target.checked)} />{' '}
                Forget key on save
              </label>
            )}
          </>
        ) : (
          <>
            <section className="row">
              <label>
                <input
                  type="checkbox"
                  checked={draft.crt}
                  onChange={(e) => set({ ...draft, crt: e.target.checked })}
                />{' '}
                CRT filter
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={draft.motion}
                  onChange={(e) => set({ ...draft, motion: e.target.checked })}
                />{' '}
                Motion
              </label>
              <label>
                Volume {draft.volume}%{' '}
                <input
                  type="range"
                  style={{ '--level': draft.volume + '%' } as CSSProperties}
                  value={draft.volume}
                  onChange={(e) => set({ ...draft, volume: Number(e.target.value) })}
                />
              </label>
            </section>
            <p>
              Import isolated WAV, MP3 or OGG effects up to 5 MB. Changes to clips apply immediately. The
              built-in sound plays unless you import a replacement.
            </p>
            {sounds.map((event) => (
              <div className="row clip" key={event}>
                <strong>{event}</strong>
                <button
                  onClick={() => action(() => play(event, draft.volume, profile.sounds.includes(event)))}
                >
                  Test
                </button>
                {profile.sounds.includes(event) && (
                  <button
                    onClick={() => action(async () => change(await window.magi.clearSound(event)))}
                  >
                    Restore default
                  </button>
                )}
                <button onClick={() => action(async () => change(await window.magi.importSound(event)))}>
                  {profile.sounds.includes(event) ? 'Replace' : 'Import'}
                </button>
              </div>
            ))}
          </>
        )}
      </fieldset>
      <div className="row actions">
        <span role="status">
          {busy
            ? 'Connecting…'
            : info ||
              (suggested
                ? 'A model on this computer is suggested. Save to use it.'
                : unsaved
                  ? 'Changes not saved yet.'
                  : '')}
        </span>
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            action(async () => {
              change(await window.magi.save(draft, forget ? '' : key || undefined))
              close()
            })
          }
        >
          Save settings
        </button>
      </div>
    </>
  )
}
