import type { AccessLevel, AgentType, ProviderAvailability } from '../../../shared/types'
import { ACCESS_LEVELS, AGENT_TYPES, PROVIDERS } from '../../../shared/providers'
import { SWATCHES, paletteHex, swatchFor, tone } from '../../lib/palette'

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
  const id = `rw-p-${draft.key}`
  const listId = `models-${draft.key}`
  const swatch = swatchFor(draft.colorHex)

  async function pickDir() {
    const picked = await window.api.dialog.pickDirectory()
    if (picked) onChange({ workspaceDir: picked })
  }

  return (
    <section className={`mg-card mg-card--raised rw-agent${flash ? ' rw-agent--new' : ''}`} aria-labelledby={`${id}-title`}>
      <header className="mg-card__head rw-agent__head">
        <h4 className="mg-card__title" id={`${id}-title`}>
          <span className={`${tone('mg-tag', draft.colorHex)} mg-tag--inline`}>
            Agent {index + 1}: {provider.label}
          </span>
        </h4>
        {missing ? (
          <span className="mg-status mg-status--warn" title={`${provider.command} was not found on PATH`}>
            <span className="mg-status__glyph" aria-hidden="true">!</span>not installed
          </span>
        ) : null}
        <button type="button" className="mg-btn mg-btn--danger mg-btn--xs" onClick={onRemove} disabled={!canRemove || disabled}>
          <span className="mg-btn__glyph" aria-hidden="true">×</span>Remove
        </button>
      </header>

      <div className="mg-card__body rw-agent__body">
        <div className="rw-grid-2">
          <div className="mg-field">
            <label className="mg-label" htmlFor={`${id}-type`}>
              Type
            </label>
            <div className="mg-select">
              <select
                id={`${id}-type`}
                className="mg-input"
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
            </div>
            {provider.note ? <p className="mg-hint">{provider.note}</p> : null}
          </div>

          <div className="mg-field">
            <label className="mg-label" htmlFor={`${id}-name`}>
              Display name
            </label>
            <input
              id={`${id}-name`}
              className="mg-input"
              value={draft.displayName}
              onChange={(e) => onChange({ displayName: e.target.value })}
              placeholder="e.g. Reviewer"
              disabled={disabled}
              aria-invalid={draft.displayName.trim() ? undefined : true}
            />
            <p className="mg-hint">Used for @mentions.</p>
          </div>

          <div className="mg-field">
            <label className="mg-label" htmlFor={`${id}-model`}>
              Model
            </label>
            <input
              id={`${id}-model`}
              className="mg-input mg-input--mono"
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
            <p className="mg-hint">{provider.modelHint}</p>
          </div>

          <div className="mg-field">
            <span className="mg-label" id={`${id}-dir-label`}>
              Working directory override
            </span>
            <div className="rw-dir" role="group" aria-labelledby={`${id}-dir-label`}>
              <button type="button" className="mg-btn mg-btn--secondary mg-btn--sm" onClick={() => pickDir()} disabled={disabled}>
                Pick directory
              </button>
              {draft.workspaceDir ? (
                <button
                  type="button"
                  className="mg-btn mg-btn--ghost mg-btn--sm"
                  onClick={() => onChange({ workspaceDir: '' })}
                  disabled={disabled}
                >
                  <span className="mg-btn__glyph" aria-hidden="true">×</span>Clear
                </button>
              ) : null}
              <span className={draft.workspaceDir ? 'rw-dir__path' : 'rw-dir__path rw-dir__path--none'} title={draft.workspaceDir || undefined}>
                {draft.workspaceDir || 'inherits chat directory'}
              </span>
            </div>
          </div>
        </div>

        <div className="mg-field">
          <span className="mg-label" id={`${id}-color-label`}>
            Bubble color
          </span>
          <div className="mg-swatches" role="radiogroup" aria-labelledby={`${id}-color-label`}>
            {SWATCHES.map((c) => {
              const name = c === 'neutral' ? 'grey' : c
              return (
                <label key={c} className={`mg-swatch mg-swatch--${c}`} title={name}>
                  <input
                    type="radio"
                    name={`color-${draft.key}`}
                    value={c}
                    checked={swatch === c}
                    onChange={() => onChange({ colorHex: paletteHex(c) })}
                    disabled={disabled}
                  />
                  <span className="mg-swatch__box" aria-hidden="true" />
                  <span className="mg-sr">{name}</span>
                </label>
              )
            })}
          </div>
        </div>

        <fieldset className="mg-fieldset">
          <legend className="mg-label">Access</legend>
          <div className="rw-access">
            {ACCESS_LEVELS.map((level) => (
              <label key={level.value} className="mg-radio rw-access__opt">
                <input
                  type="radio"
                  name={`access-${draft.key}`}
                  checked={draft.access === level.value}
                  onChange={() => onChange({ access: level.value, ack: level.value === 'write' ? draft.ack : false })}
                  disabled={disabled}
                />
                <span className="mg-radio__box" aria-hidden="true" />
                <span className="rw-access__text">
                  <span>{level.label}</span>
                  <span className="rw-access__desc">{level.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mg-field">
          <label className="mg-label" htmlFor={`${id}-persona`}>
            Persona (role)
          </label>
          <textarea
            id={`${id}-persona`}
            className="mg-input mg-input--textarea"
            value={draft.persona}
            onChange={(e) => onChange({ persona: e.target.value })}
            placeholder="e.g. You are a nitpicky code reviewer with a pessimistic view on everything."
            disabled={disabled}
          />
        </div>

        {draft.access === 'write' ? (
          <div className="mg-alert mg-alert--warn" role="status">
            <span className="mg-alert__glyph" aria-hidden="true">!</span>
            <div className="mg-alert__body rw-agent__warn">
              <p>
                <span className="mg-alert__key">Full access is enabled</span>
                This CLI can edit files and run commands in the working directory without asking.
              </p>
              <label className="mg-check">
                <input
                  type="checkbox"
                  checked={draft.ack}
                  onChange={(e) => onChange({ ack: e.target.checked })}
                  disabled={disabled}
                />
                <span className="mg-check__box" aria-hidden="true" />
                I understand this can execute arbitrary code.
              </label>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}
