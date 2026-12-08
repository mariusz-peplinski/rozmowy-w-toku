import { useEffect, useMemo, useRef, useState } from 'react'
import type { Chat, ParticipantInput, ProviderAvailability } from '../../../shared/types'
import { ParticipantEditor, type ParticipantDraft } from './ParticipantEditor'
import { PALETTE, paletteHex } from '../../lib/palette'
import { Spinner } from '../../components/Spinner'
import { useModalDialog } from '../../components/useModalDialog'

function newKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `draft_${Math.random().toString(16).slice(2)}_${Date.now()}`
}

function pickColor(used: string[]): string {
  const taken = new Set(used.map((c) => c.toLowerCase()))
  const all = PALETTE.map(paletteHex)
  const free = all.filter((c) => !taken.has(c.toLowerCase()))
  const pool = free.length > 0 ? free : all
  return pool[Math.floor(Math.random() * pool.length)]!
}

function emptyDraft(color: string): ParticipantDraft {
  return {
    key: newKey(),
    type: 'claude',
    displayName: 'New agent',
    colorHex: color,
    persona: '',
    model: '',
    access: 'read',
    workspaceDir: '',
    ack: false,
  }
}

function defaultDrafts(): ParticipantDraft[] {
  return [
    {
      key: newKey(),
      type: 'claude',
      displayName: 'Claude',
      colorHex: paletteHex('yellow'),
      persona: 'You are a careful reviewer. Verify claims, question assumptions, point out risks.',
      model: '',
      access: 'read',
      workspaceDir: '',
      ack: false,
    },
    {
      key: newKey(),
      type: 'codex',
      displayName: 'Codex',
      colorHex: paletteHex('cyan'),
      persona: 'You are a pragmatic engineer. Be direct, rigorous, and helpful.',
      model: '',
      access: 'read',
      workspaceDir: '',
      ack: false,
    },
  ]
}

function draftsFromChat(chat: Chat): ParticipantDraft[] {
  return chat.participants.map((p) => ({
    key: p.id,
    id: p.id,
    type: p.type,
    displayName: p.displayName,
    colorHex: p.colorHex,
    persona: p.persona,
    model: p.model ?? '',
    access: p.access,
    workspaceDir: p.workspaceDir ?? '',
    ack: p.access === 'write',
  }))
}

function toInput(draft: ParticipantDraft): ParticipantInput {
  return {
    id: draft.id,
    type: draft.type,
    displayName: draft.displayName.trim(),
    colorHex: draft.colorHex,
    persona: draft.persona,
    access: draft.access,
    model: draft.model.trim() || undefined,
    workspaceDir: draft.workspaceDir.trim() || undefined,
  }
}

type ChatDialogProps = { onClose: () => void; onSaved: (chat: Chat) => void } & (
  | { mode: 'create'; chat?: undefined }
  | { mode: 'edit'; chat: Chat }
)

export function ChatDialog(props: ChatDialogProps) {
  const { mode, chat, onClose, onSaved } = props
  const [title, setTitle] = useState(chat?.title ?? '')
  const [context, setContext] = useState(chat?.context ?? '')
  const [workspaceDir, setWorkspaceDir] = useState(chat?.workspaceDir ?? '')
  const [drafts, setDrafts] = useState<ParticipantDraft[]>(() => (chat ? draftsFromChat(chat) : defaultDrafts()))
  const [flashKey, setFlashKey] = useState<string | null>(null)
  const [availability, setAvailability] = useState<ProviderAvailability | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const savedRef = useRef<Chat | null>(null)

  // Every close (Escape, backdrop, Cancel, after saving) arrives here once the fade has finished.
  const dialog = useModalDialog(() => {
    if (savedRef.current) onSaved(savedRef.current)
    else onClose()
  })

  const blocked = useMemo(
    () =>
      drafts.length === 0 ||
      drafts.some((d) => !d.displayName.trim() || (d.access === 'write' && !d.ack)),
    [drafts],
  )

  useEffect(() => {
    let cancelled = false
    window.api.providers
      .check()
      .then((next) => {
        if (!cancelled) setAvailability(next)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!flashKey) return
    const t = window.setTimeout(() => setFlashKey(null), 1200)
    return () => window.clearTimeout(t)
  }, [flashKey])

  // While saving, Escape must not close the dialog. magik.js closes modals from a capturing
  // `cancel` listener, so stop the key before it becomes a cancel; the backdrop is set to static below.
  useEffect(() => {
    if (!busy) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [busy])

  function patchDraft(key: string, patch: Partial<ParticipantDraft>) {
    setDrafts((prev) => prev.map((d) => (d.key === key ? { ...d, ...patch } : d)))
  }

  function addDraft() {
    setDrafts((prev) => {
      const next = emptyDraft(pickColor(prev.map((d) => d.colorHex)))
      setFlashKey(next.key)
      return [next, ...prev]
    })
  }

  async function pickChatDir() {
    const picked = await window.api.dialog.pickDirectory()
    if (picked) setWorkspaceDir(picked)
  }

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      const participants = drafts.map(toInput)
      const dir = workspaceDir.trim() || undefined
      const saved =
        mode === 'edit'
          ? await window.api.chats.update({
              chatId: chat.id,
              title: title.trim() || chat.title,
              context,
              workspaceDir: dir,
              participants,
            })
          : await window.api.chats.create({
              title: title.trim() || undefined,
              context,
              workspaceDir: dir,
              participants,
            })
      savedRef.current = saved
      dialog.close('saved')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog.ref}
      className="mg-dialog mg-dialog--lg rw-chat-dialog"
      aria-labelledby="rw-chat-dialog-title"
      data-mg-backdrop={busy ? 'static' : undefined}
    >
      <div className="mg-dialog__body">
        <h2 className="mg-dialog__title" id="rw-chat-dialog-title">
          {mode === 'edit' ? 'Edit chat' : 'New chat'}
        </h2>

        {error ? (
          <div className="mg-alert mg-alert--error" role="alert">
            <span className="mg-alert__glyph" aria-hidden="true">×</span>
            <div className="mg-alert__body">
              <span className="mg-alert__key">Could not save the chat</span>
              <pre className="rw-alert__detail">{error}</pre>
            </div>
          </div>
        ) : null}

        <div className="rw-form">
          <div className="mg-field">
            <label className="mg-label" htmlFor="rw-chat-title">
              Title{mode === 'create' ? ' (optional)' : ''}
            </label>
            <input
              id="rw-chat-title"
              className="mg-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Refactor discussion"
              disabled={busy}
              data-autofocus
            />
          </div>

          <div className="mg-field">
            <label className="mg-label" htmlFor="rw-chat-context">
              Chat context
            </label>
            <textarea
              id="rw-chat-context"
              className="mg-input mg-input--textarea"
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder="What is this discussion about? Add constraints, goals, and relevant context here."
              disabled={busy}
              aria-describedby="rw-chat-context-hint"
            />
            <p className="mg-hint" id="rw-chat-context-hint">
              Sent to every agent with each message.
            </p>
          </div>

          <div className="mg-field">
            <span className="mg-label" id="rw-chat-dir-label">
              Working directory (optional)
            </span>
            <div className="rw-dir" role="group" aria-labelledby="rw-chat-dir-label">
              <button type="button" className="mg-btn mg-btn--secondary mg-btn--sm" onClick={() => pickChatDir()} disabled={busy}>
                Pick directory
              </button>
              {workspaceDir ? (
                <button type="button" className="mg-btn mg-btn--ghost mg-btn--sm" onClick={() => setWorkspaceDir('')} disabled={busy}>
                  <span className="mg-btn__glyph" aria-hidden="true">×</span>Clear
                </button>
              ) : null}
              <span className={workspaceDir ? 'rw-dir__path' : 'rw-dir__path rw-dir__path--none'} title={workspaceDir || undefined}>
                {workspaceDir || 'No directory selected'}
              </span>
            </div>
            <p className="mg-hint">Agents with read or write access run inside this directory. Each agent can override it below.</p>
          </div>
        </div>

        <div className="rw-participants__head">
          <div className="rw-participants__title">
            <h3 className="mg-rule mg-rule--sub">Participants ({drafts.length})</h3>
            <p className="mg-hint">Each agent is a separate CLI process.</p>
          </div>
          <button type="button" className="mg-btn mg-btn--secondary mg-btn--sm" onClick={addDraft} disabled={busy}>
            <span className="mg-btn__glyph" aria-hidden="true">+</span>Add agent
          </button>
        </div>

        {drafts.map((d, i) => (
          <ParticipantEditor
            key={d.key}
            draft={d}
            index={i}
            flash={d.key === flashKey}
            canRemove={drafts.length > 1}
            disabled={busy}
            availability={availability}
            onChange={(patch) => patchDraft(d.key, patch)}
            onRemove={() => setDrafts((prev) => prev.filter((p) => p.key !== d.key))}
          />
        ))}
      </div>

      <div className="mg-dialog__footer">
        <button type="button" className="mg-btn mg-btn--secondary" onClick={() => dialog.close('cancel')} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className="mg-btn mg-btn--primary"
          onClick={() => submit()}
          disabled={busy || blocked}
          title={blocked ? 'Every agent needs a name, and full access must be acknowledged.' : undefined}
        >
          {busy ? <Spinner className="mg-btn__glyph" /> : null}
          {mode === 'edit' ? 'Save changes' : 'Create chat'}
        </button>
      </div>
    </dialog>
  )
}
