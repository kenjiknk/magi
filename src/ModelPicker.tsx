import { useCallback, useEffect, useRef, useState } from 'react'
import { message, providers, type Model, type Profile, type Provider, type Target } from './types'

export type Catalog = Partial<Record<Provider, Model[]>>
type Status = Partial<Record<Provider, string>>
const installed: Provider[] = ['ollama', 'local', 'claude', 'codex', 'opencode']

export function useModels(profile: Profile) {
  const [catalog, list] = useState<Catalog>({})
  const [faults, blame] = useState<Status>({})
  const { key } = profile
  const saved = profile.settings?.server
  const ask = useCallback(
    (provider: Provider, given?: string) =>
      window.magi.models(provider, given).then(
        (found) => {
          list((old) => ({ ...old, [provider]: found }))
          blame((old) => ({ ...old, [provider]: undefined }))
        },
        (error) => {
          list((old) => ({ ...old, [provider]: undefined }))
          blame((old) => ({ ...old, [provider]: message(error) }))
        },
      ),
    [],
  )
  const detect = useCallback(
    (given?: { key?: string; server?: string }) => {
      list({})
      blame({})
      for (const provider of installed) ask(provider)
      if (given?.server ?? saved) ask('custom', given?.server)
      // Its catalogue is on the internet, so it is only read by those who use it.
      if (given?.key || key) ask('openrouter', given?.key)
    },
    [ask, key, saved],
  )
  useEffect(() => detect(), [detect])
  return { catalog, faults, detect, ask, asked: installed }
}

const hints: Record<Provider, string> = {
  ollama: 'Free and private. Larger models stay in character better.',
  local: 'Free and private. Keep its server open during a vote.',
  custom: 'Runs on the server you entered in Settings.',
  claude: 'Hosted. Counts against your Claude account. Haiku answers fastest.',
  codex: 'Hosted. Counts against your Codex account.',
  opencode: 'Hosted. Uses the accounts connected in OpenCode. Free models have a usage limit.',
  openrouter: 'Hosted. Charged to your OpenRouter key.',
}
const where: Record<Provider, string> = {
  ollama: 'this computer',
  local: 'this computer',
  custom: 'your server',
  claude: 'hosted',
  codex: 'hosted',
  opencode: 'hosted',
  openrouter: 'hosted, needs a key',
}
const signedIn: Provider[] = ['claude', 'codex']

/** The model of one unit: a list to search, and its effort. */
export function ModelPicker({
  index,
  unit,
  target,
  catalog,
  choose,
  disabled,
}: {
  index: number
  unit: string
  target: Target
  catalog: Catalog
  choose: (target: Target) => void
  disabled?: boolean
}) {
  const { provider, model } = target
  const [open, setOpen] = useState(false)
  const [term, search] = useState('')
  const [active, point] = useState(0)
  const button = useRef<HTMLButtonElement>(null)

  const words = term.toLowerCase().split(/\s+/).filter(Boolean)
  const names = Object.keys(providers) as Provider[]
  let options = names.flatMap((name) =>
    (catalog[name] ?? [])
      .filter(({ id }) => {
        const text = (providers[name].name + ' ' + id).toLowerCase()
        return words.every((word) => text.includes(word))
      })
      .map(({ id }) => ({ provider: name, model: id })),
  )
  // A name that no list has can still be right, such as an older Claude model.
  const unlisted = !options.length && !!term.trim()
  if (unlisted) options = names.map((name) => ({ provider: name, model: term.trim() }))

  const known = catalog[provider]?.find(({ id }) => id === model)
  const efforts = known?.efforts ?? (target.effort ? [target.effort] : [])
  // These always get a level. The others may be left to the model.
  const effort = target.effort ?? (signedIn.includes(provider) ? 'low' : '')
  const id = 'models-' + index

  function close() {
    setOpen(false)
    search('')
    button.current?.focus()
  }
  function pick(next: { provider: Provider; model: string }) {
    const levels = catalog[next.provider]?.find((entry) => entry.id === next.model)?.efforts
    const keep = target.effort && levels?.includes(target.effort)
    choose({ ...next, ...(keep && { effort: target.effort }) })
    close()
  }

  return (
    <div className="picker">
      <div className="row">
        <button
          ref={button}
          className="chosen"
          aria-label={unit + ' model'}
          aria-expanded={open}
          disabled={disabled}
          onClick={() => {
            if (open) return close()
            point(
              Math.max(
                0,
                options.findIndex((o) => o.provider === provider && o.model === model),
              ),
            )
            setOpen(true)
          }}
        >
          {model ? (
            <>
              {model} <small>{providers[provider].name}</small>
            </>
          ) : (
            'Choose a model…'
          )}
        </button>
        {efforts.length > 0 && (
          <label className="effort">
            Effort
            <select
              aria-label={unit + ' effort'}
              disabled={disabled}
              value={effort}
              onChange={(e) =>
                choose({ provider, model, ...(e.target.value && { effort: e.target.value }) })
              }
            >
              {!signedIn.includes(provider) && <option value="">automatic</option>}
              {efforts.map((level) => (
                <option key={level}>{level}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {open && (
        <div
          className="choices"
          onKeyDown={(e) => {
            const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key]
            if (step) {
              const next = Math.min(Math.max(active + step, 0), options.length - 1)
              point(next)
              document.getElementById(id + '-' + next)?.scrollIntoView?.({ block: 'nearest' })
            } else if (e.key === 'Enter' && options[active]) pick(options[active])
            else if (e.key === 'Escape') close()
            else return
            e.preventDefault()
            e.stopPropagation()
          }}
        >
          <input
            autoFocus
            role="combobox"
            aria-label={'Search models for ' + unit}
            aria-expanded="true"
            aria-controls={id}
            aria-activedescendant={options[active] && id + '-' + active}
            placeholder="Type to search, or enter a model name"
            value={term}
            onChange={(e) => {
              search(e.target.value)
              point(0)
            }}
          />
          <div role="listbox" id={id} aria-label="Models">
            {unlisted && <p className="hint">Not in the lists. Use this name with:</p>}
            {!options.length && <p className="hint">Searching this computer…</p>}
            {options.map((option, n) => (
              <div key={option.provider + '/' + option.model}>
                {!unlisted && option.provider !== options[n - 1]?.provider && (
                  <div className="group">
                    {providers[option.provider].name} <small>{where[option.provider]}</small>
                  </div>
                )}
                <div
                  role="option"
                  id={id + '-' + n}
                  data-value={option.provider + '/' + option.model}
                  aria-selected={n === active}
                  onMouseMove={() => active !== n && point(n)}
                  onClick={() => pick(option)}
                >
                  {unlisted ? providers[option.provider].name : option.model}
                  {option.provider === provider && option.model === model && <small>in use</small>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {model && !open && (
        <p className="hint">
          {hints[provider]}
          {efforts.length > 1 && ' More effort takes longer.'}
        </p>
      )}
    </div>
  )
}
