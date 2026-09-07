import { useEffect, useMemo, useState } from 'react'
import { Folder, Plus, X } from 'lucide-react'
import type { Chat, ParticipantInput, ProviderAvailability } from '../../../shared/types'
import { ParticipantEditor, type ParticipantDraft } from './ParticipantEditor'

const COLOR_PALETTE = [
  '#ffcc00',
  '#74d6ff',
  '#a78bfa',
  '#34d399',
  '#fb7185',
  '#60a5fa',
  '#f97316',
  '#22c55e',
  '#e879f9',
  '#fda4af',
] as const

function newKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `draft_${Math.random().toString(16).slice(2)}_${Date.now()}`
}

function pickColor(used: string[]): string {
  const taken = new Set(used.map((c) => c.toLowerCase()))
  const free = COLOR_PALETTE.filter((c) => !taken.has(c.toLowerCase()))
  const pool = free.length > 0 ? free : COLOR_PALETTE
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
      colorHex: '#ffcc00',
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
      colorHex: '#74d6ff',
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

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [busy, onClose])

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
      onSaved(saved)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog open className="modal" onCancel={onClose} onClose={onClose}>
      <div className="modal-box max-h-[88vh] w-11/12 max-w-5xl">
        <h3 className="text-lg font-bold">{mode === 'edit' ? 'Edit chat' : 'New chat'}</h3>

        <div className="mt-4 space-y-5">
          {error ? (
            <div className="alert alert-error">
              <div>
                <div className="font-semibold">Could not save the chat</div>
                <div className="whitespace-pre-wrap font-mono text-xs">{error}</div>
              </div>
            </div>
          ) : null}

          <div className="rounded-box border border-base-300 bg-base-200 p-4 space-y-4">
            <fieldset className="fieldset p-0">
              <legend className="fieldset-legend">Title{mode === 'create' ? ' (optional)' : ''}</legend>
              <input
                className="input w-full"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Refactor discussion"
                disabled={busy}
              />
            </fieldset>

            <fieldset className="fieldset p-0">
              <legend className="fieldset-legend">Chat context</legend>
              <textarea
                className="textarea min-h-28 w-full"
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="What is this discussion about? Add constraints, goals, and relevant context here."
                disabled={busy}
              />
              <p className="mt-1 text-xs opacity-70">Sent to every agent with each message.</p>
            </fieldset>

            <fieldset className="fieldset p-0">
              <legend className="fieldset-legend">Working directory (optional)</legend>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => pickChatDir()} disabled={busy}>
                  <Folder className="h-4 w-4" />
                  Pick directory
                </button>
                {workspaceDir ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setWorkspaceDir('')}
                    disabled={busy}
                  >
                    <X className="h-4 w-4" />
                    Clear
                  </button>
                ) : null}
                <span className="min-w-0 flex-1 truncate font-mono text-xs opacity-70" title={workspaceDir || undefined}>
                  {workspaceDir || 'No directory selected'}
                </span>
              </div>
              <p className="mt-1 text-xs opacity-70">
                Agents with read or write access run inside this directory. Each agent can override it below.
              </p>
            </fieldset>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-semibold">Participants ({drafts.length})</div>
              <div className="text-sm opacity-70">Each agent is a separate CLI process.</div>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={addDraft} disabled={busy}>
              <Plus className="h-4 w-4" />
              Add agent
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

        <div className="modal-action">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => submit()}
            disabled={busy || blocked}
            title={blocked ? 'Every agent needs a name, and full access must be acknowledged.' : undefined}
          >
            {busy ? <span className="loading loading-spinner loading-xs" /> : null}
            {mode === 'edit' ? 'Save changes' : 'Create chat'}
          </button>
        </div>
      </div>

      <form method="dialog" className="modal-backdrop">
        <button type="button" onClick={() => (busy ? undefined : onClose())}>
          close
        </button>
      </form>
    </dialog>
  )
}
