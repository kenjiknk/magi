import { useCallback, useEffect, useState } from 'react'
import { message, providers, type Provider, type Target } from './types'

export type Catalog = Partial<Record<Provider, string[]>>
// Asked at once. The OpenRouter catalogue waits for a key.
export const installed: Provider[] = ['ollama', 'local', 'claude', 'codex']

export function useInstalledModels() {
  const [catalog, list] = useState<Catalog>({})
  const [faults, blame] = useState<Partial<Record<Provider, string>>>({})
  const detect = useCallback(() => {
    list({})
    blame({})
    for (const provider of installed)
      window.magi.models(provider).then(
        (found) => list((old) => ({ ...old, [provider]: found })),
        (error) => blame((old) => ({ ...old, [provider]: message(error) })),
      )
  }, [])
  useEffect(detect, [detect])
  return { catalog, faults, detect }
}

const hints: Record<Provider, string> = {
  ollama: 'Runs on this computer. Free and private. Larger models stay in character better.',
  local: 'Runs on this computer. Free and private. Keep its server open during a vote.',
  claude: 'Hosted. Counts against your Claude account. Haiku answers fastest.',
  codex: 'Hosted. Counts against your Codex account.',
  openrouter: 'Hosted. Charged to your OpenRouter key.',
}

/** One list with every model that is ready to use, grouped by where it runs. */
export function ModelPicker({
  unit,
  target,
  catalog,
  choose,
  other,
  disabled,
}: {
  unit: string
  target: Target
  catalog: Catalog
  choose: (target: Target) => void
  other: { label: string; pick: () => void }
  disabled?: boolean
}) {
  const { provider, model } = target
  const groups = Object.keys(providers).map((id) => {
    const name = id as Provider
    const found = catalog[name] ?? []
    // The chosen model stays in the list while its program is closed.
    return [
      name,
      name === provider && model && !found.includes(model) ? [model, ...found] : found,
    ] as const
  })
  return (
    <>
      <select
        className="model"
        aria-label={unit + ' model'}
        disabled={disabled}
        value={model ? provider + '/' + model : ''}
        onChange={({ target: { value } }) => {
          if (value === 'other') return other.pick()
          const cut = value.indexOf('/')
          choose({ provider: value.slice(0, cut) as Provider, model: value.slice(cut + 1) })
        }}
      >
        <option value="" disabled>
          Choose a model…
        </option>
        {groups.map(
          ([name, models]) =>
            models.length > 0 && (
              <optgroup
                key={name}
                label={
                  providers[name].name + (providers[name].hosted ? ' · hosted' : ' · this computer')
                }
              >
                {models.map((id) => (
                  <option key={id} value={name + '/' + id}>
                    {id}
                  </option>
                ))}
              </optgroup>
            ),
        )}
        <option value="other">{other.label}</option>
      </select>
      {model && <p className="hint">{hints[provider]}</p>}
    </>
  )
}
