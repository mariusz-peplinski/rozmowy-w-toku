import { Folder, Trash2, X } from 'lucide-react'
import type { AccessLevel, AgentType, ProviderAvailability } from '../../../shared/types'
import { ACCESS_LEVELS, AGENT_TYPES, PROVIDERS } from '../../../shared/providers'

export interface ParticipantDraft {
  key: string
  id?: string
  type: AgentType
  displayName: string
  colorHex: string
  persona: string
  model: string
  access: AccessLevel
  workspaceDir: string
  ack: boolean
}

export function ParticipantEditor(props: {
  draft: ParticipantDraft
  index: number
  flash: boolean
  canRemove: boolean
  disabled: boolean
  availability: ProviderAvailability | null
  onChange: (patch: Partial<ParticipantDraft>) => void
  onRemove: () => void
}) {
  const { draft, index, flash, canRemove, disabled, availability, onChange, onRemove } = props
  const provider = PROVIDERS[draft.type]
  const missing = availability ? !availability[draft.type]?.available : false
  const listId = `models-${draft.key}`

  async function pickDir() {
    const picked = await window.api.dialog.pickDirectory()
    if (picked) onChange({ workspaceDir: picked })
  }

  return (
    <div className={`rounded-box border border-base-300 bg-base-200 p-4 space-y-4${flash ? ' participantFlash' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold">
          <span className="h-3 w-3 rounded-full" style={{ backgroundColor: draft.colorHex }} />
          <span>
            Agent {index + 1}: {provider.label}
          </span>
          {missing ? (
            <span className="badge badge-warning badge-sm" title={`${provider.command} was not found on PATH`}>
              not installed
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm text-error"
          onClick={onRemove}
          disabled={!canRemove || disabled}
        >
          <Trash2 className="h-4 w-4" />
          Remove
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <fieldset className="fieldset p-0">
          <legend className="fieldset-legend">Type</legend>
          <select
            className="select w-full"
            value={draft.type}
            onChange={(e) => onChange({ type: e.target.value as AgentType })}
            disabled={disabled}
          >
            {AGENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {PROVIDERS[t].label}
              </option>
            ))}
          </select>
          {provider.note ? <p className="mt-1 text-xs opacity-70">{provider.note}</p> : null}
        </fieldset>

        <fieldset className="fieldset p-0">
          <legend className="fieldset-legend">Display name</legend>
          <input
            className="input w-full"
            value={draft.displayName}
            onChange={(e) => onChange({ displayName: e.target.value })}
            placeholder="e.g. Reviewer"
            disabled={disabled}
          />
          <p className="mt-1 text-xs opacity-70">Used for @mentions.</p>
        </fieldset>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <fieldset className="fieldset p-0">
          <legend className="fieldset-legend">Model</legend>
          <input
            className="input w-full"
            list={listId}
            value={draft.model}
            onChange={(e) => onChange({ model: e.target.value })}
            placeholder="CLI default"
            disabled={disabled}
          />
          <datalist id={listId}>
            {provider.models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <p className="mt-1 text-xs opacity-70">{provider.modelHint}</p>
        </fieldset>

        <fieldset className="fieldset p-0">
          <legend className="fieldset-legend">Bubble color</legend>
          <div className="flex items-center gap-3">
            <input
              type="color"
              className="h-10 w-16 rounded-box border border-base-300 bg-base-100"
              value={draft.colorHex}
              onChange={(e) => onChange({ colorHex: e.target.value })}
              disabled={disabled}
              aria-label="Bubble color"
            />
            <span className="font-mono text-xs opacity-70">{draft.colorHex}</span>
          </div>
        </fieldset>
      </div>

      <fieldset className="fieldset p-0">
        <legend className="fieldset-legend">Access</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {ACCESS_LEVELS.map((level) => (
            <label
              key={level.value}
              className={`flex cursor-pointer gap-2 rounded-box border p-2 ${
                draft.access === level.value ? 'border-primary bg-base-100' : 'border-base-300'
              }`}
            >
              <input
                type="radio"
                className="radio radio-sm mt-0.5"
                name={`access-${draft.key}`}
                checked={draft.access === level.value}
                onChange={() => onChange({ access: level.value, ack: level.value === 'write' ? draft.ack : false })}
                disabled={disabled}
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{level.label}</span>
                <span className="block text-xs opacity-70">{level.description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="fieldset p-0">
        <legend className="fieldset-legend">Working directory override</legend>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => pickDir()} disabled={disabled}>
            <Folder className="h-4 w-4" />
            Pick directory
          </button>
          {draft.workspaceDir ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onChange({ workspaceDir: '' })}
              disabled={disabled}
            >
              <X className="h-4 w-4" />
              Clear
            </button>
          ) : null}
          <span className="min-w-0 flex-1 truncate font-mono text-xs opacity-70" title={draft.workspaceDir || undefined}>
            {draft.workspaceDir || 'inherits chat directory'}
          </span>
        </div>
      </fieldset>

      <fieldset className="fieldset p-0">
        <legend className="fieldset-legend">Persona (role)</legend>
        <textarea
          className="textarea min-h-24 w-full"
          value={draft.persona}
          onChange={(e) => onChange({ persona: e.target.value })}
          placeholder="e.g. You are a nitpicky code reviewer with a pessimistic view on everything."
          disabled={disabled}
        />
      </fieldset>

      {draft.access === 'write' ? (
        <div className="alert alert-warning items-start">
          <div>
            <div className="font-semibold">Full access is enabled</div>
            <div className="text-sm">
              This CLI can edit files and run commands in the working directory without asking.
            </div>
            <label className="mt-2 flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="checkbox checkbox-sm"
                checked={draft.ack}
                onChange={(e) => onChange({ ack: e.target.checked })}
                disabled={disabled}
              />
              <span className="text-sm">I understand this can execute arbitrary code.</span>
            </label>
          </div>
        </div>
      ) : null}
    </div>
  )
}
