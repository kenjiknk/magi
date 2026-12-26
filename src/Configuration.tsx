import { useCallback, useEffect, useState } from 'react'
import {
  defaults,
  providers,
  units,
  roles,
  sounds,
  message,
  type Profile,
  type Provider,
  type Rule,
} from './types'
import { ruleNames } from './verdict'

import { play } from './sound'

const families = {
  All: /./,
  Gemini: /^google\/gemini-/,
  Claude: /^anthropic\/claude-/,
  Codex: /^openai\/.*codex/,
}
type Family = keyof typeof families

function ModelCatalog({
  unit,
  models,
  model,
  provider,
  choose,
}: {
  unit: string
  models: string[]
  model: string
  provider: Provider
  choose: (model: string) => void
}) {
  const [family, setFamily] = useState<Family>('All')
  const available = provider === 'openrouter' ? models.filter((id) => families[family].test(id)) : models
  return (
    <div className="row model-catalog">
      {provider === 'openrouter' && (
        <select
          aria-label={unit + ' model family'}
          value={family}
          onChange={(event) => setFamily(event.target.value as Family)}
        >
          {Object.keys(families).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      )}
      <select
        aria-label={unit + ' catalog model'}
        value={available.includes(model) ? model : ''}
        onChange={(event) => {
          if (event.target.value) choose(event.target.value)
        }}
      >
        <option value="" disabled>
          {available.length ? 'Choose a model…' : 'No models in this list'}
        </option>
        {available.map((id) => (
          <option key={id}>{id}</option>
        ))}
      </select>
    </div>
  )
}

// Asked as soon as the window opens. The hosted catalogue waits for a key.
const installed: Provider[] = ['ollama', 'local', 'claude', 'codex']

export function Configuration({
  profile,
  change,
  close,
}: {
  profile: Profile
  change: (value: Profile) => void
  close: () => void
}) {
  const [draft, set] = useState(profile.settings ?? defaults)
  const [key, setKey] = useState('')
  const [forget, setForget] = useState(false)
  const [info, note] = useState('')
  const [catalog, list] = useState<Record<string, string[]>>({})
  const [faults, blame] = useState<Record<string, string>>({})
  // Units whose model is written by hand.
  const [typed, type] = useState<number[]>([])
  const [busy, wait] = useState(false)
  const unsaved =
    !!key || forget || JSON.stringify(draft) !== JSON.stringify(profile.settings ?? defaults)
  const detect = useCallback(() => {
    list(({ openrouter }) => (openrouter ? { openrouter } : ({} as Record<string, string[]>)))
    blame({})
    for (const provider of installed)
      window.magi.models(provider).then(
        (found) => list((old) => ({ ...old, [provider]: found })),
        (error) => blame((old) => ({ ...old, [provider]: message(error) })),
      )
  }, [])
  useEffect(detect, [detect])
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
  const update = (i: number, provider: Provider, model: string) =>
    set({ ...draft, config: draft.config.map((old, n) => (n === i ? { provider, model } : old)) })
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
            {draft.config.map(({ provider, model }, i) => (
              <section key={i}>
                <h3>
                  {units[i]} <small>{roles[i]}</small>
                </h3>
                <div className="row">
                  <select
                    aria-label={units[i] + ' provider'}
                    value={provider}
                    onChange={(e) => {
                      const next = e.target.value as Provider
                      type(typed.filter((unit) => unit !== i))
                      update(i, next, next === 'openrouter' ? '' : (catalog[next]?.[0] ?? ''))
                    }}
                  >
                    {Object.entries(providers).map(([id, { name }]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                  {provider !== 'openrouter' &&
                  !typed.includes(i) &&
                  (model ? catalog[provider]?.includes(model) : catalog[provider]?.length) ? (
                    <select
                      className="model"
                      aria-label={units[i] + ' model'}
                      value={model}
                      onChange={(e) => {
                        if (e.target.value === 'other') type([...typed, i])
                        else update(i, provider, e.target.value)
                      }}
                    >
                      <option value="" disabled>
                        Choose a model…
                      </option>
                      {catalog[provider].map((id) => (
                        <option key={id}>{id}</option>
                      ))}
                      <option value="other">Type another name…</option>
                    </select>
                  ) : (
                    <input
                      aria-label={units[i] + ' model'}
                      placeholder="Model ID"
                      value={model}
                      onChange={(e) => update(i, provider, e.target.value)}
                    />
                  )}
                  {provider === 'openrouter' && (
                    <button
                      onClick={() =>
                        action(async () => {
                          const options = await window.magi.models(provider, key)
                          list((old) => ({ ...old, [provider]: options }))
                          note(options.length + ' compatible models available.')
                        })
                      }
                    >
                      List models
                    </button>
                  )}
                  {i === 0 && (
                    <button
                      disabled={!model.trim()}
                      onClick={() => set({ ...draft, config: units.map(() => ({ provider, model })) })}
                    >
                      Use for all units
                    </button>
                  )}
                </div>
                {provider === 'openrouter' && !!catalog[provider]?.length && (
                  <ModelCatalog
                    key={provider}
                    unit={units[i]}
                    models={catalog[provider]}
                    model={model}
                    provider={provider}
                    choose={(selected) => update(i, provider, selected)}
                  />
                )}
              </section>
            ))}
            <section>
              <h3>
                Found on this computer <span lang="ja">検出</span>
              </h3>
              <dl className="detected">
                {installed.map((provider) => (
                  <div key={provider}>
                    <dt>
                      {providers[provider].name}
                      {providers[provider].hosted && <small>hosted</small>}
                    </dt>
                    <dd data-found={!!catalog[provider]?.length}>
                      {catalog[provider]
                        ? catalog[provider].join(', ') || 'No models downloaded.'
                        : (faults[provider] ?? 'Searching…')}
                    </dd>
                  </div>
                ))}
              </dl>
              <button onClick={detect}>Search again</button>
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
            <p>
              Ollama and local servers keep everything on this computer. Claude CLI and Codex CLI use the
              accounts they are signed in to, and OpenRouter needs a key. Hosted votes may use credits or
              count against account limits.
            </p>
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
          {busy ? 'Connecting…' : info || (unsaved ? 'Changes not saved yet.' : '')}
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
