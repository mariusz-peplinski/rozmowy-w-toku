import { useCallback, useEffect, useState } from 'react'
import type { ChatId, DebugRunLog } from '../../../shared/types'

function short(text: string, max = 8000): string {
  const t = text.trim()
  return t.length <= max ? t : `${t.slice(0, max)}…`
}

function badgeClass(status: DebugRunLog['status']): string {
  if (status === 'running') return 'badge-warning'
  if (status === 'timeout') return 'badge-warning'
  if (status === 'error') return 'badge-error'
  if (status === 'cancelled') return 'badge-neutral'
  return 'badge-success'
}

function Block(props: { label: string; children: string }) {
  return (
    <div>
      <div className="text-xs font-semibold opacity-70">{props.label}</div>
      <pre className="overflow-auto rounded-box border border-base-300 bg-base-300 p-3 font-mono text-xs">
        {props.children}
      </pre>
    </div>
  )
}

export function DebugPanel(props: { chatId: ChatId; open: boolean }) {
  const { chatId, open } = props
  const [runs, setRuns] = useState<DebugRunLog[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setRuns(await window.api.debug.listRuns(chatId))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [chatId])

  const clear = useCallback(async () => {
    await window.api.debug.clearRuns(chatId)
    await refresh()
  }, [chatId, refresh])

  useEffect(() => {
    if (!open) return
    refresh().catch(() => undefined)
    return window.api.events.onAgentRunStatus((evt) => {
      if (evt.chatId !== chatId) return
      refresh().catch(() => undefined)
    })
  }, [open, chatId, refresh])

  if (!open) return null

  return (
    <div className="space-y-3 border-b border-base-300 bg-base-100 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-semibold opacity-70">Debug</div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-outline btn-sm" onClick={() => refresh()} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
          <button className="btn btn-ghost btn-sm text-error" onClick={() => clear()} disabled={loading}>
            Clear
          </button>
        </div>
      </div>

      {error ? (
        <div className="alert alert-error">
          <div className="whitespace-pre-wrap font-mono text-xs">{error}</div>
        </div>
      ) : null}

      {runs.length === 0 ? (
        <div className="text-sm opacity-70">
          No runs yet. Click an agent to see the executed command, prompt, and output here.
        </div>
      ) : null}

      <div className="space-y-2">
        {runs.map((r) => (
          <details
            key={r.id}
            className="collapse collapse-arrow border border-base-300 bg-base-200"
            open={r.status === 'running'}
          >
            <summary className="collapse-title">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`badge ${badgeClass(r.status)}`}>{r.status}</span>
                <span className="font-mono text-xs opacity-80">{r.provider}</span>
                <span className="text-sm font-semibold">{r.participantDisplayName}</span>
                <span className="badge badge-ghost badge-sm">access: {r.access}</span>
                <span className="text-[11px] opacity-60">
                  {new Date(r.tsStart).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
                <span className="text-[11px] opacity-60">
                  {r.trigger === 'mention' ? `mention s${r.tagSessionIndex ?? '?'}` : 'manual'}
                </span>
              </div>
            </summary>

            <div className="collapse-content space-y-3">
              <Block label="Command">{[r.command, ...r.args].join(' ')}</Block>
              <Block label="cwd">{r.cwd}</Block>

              <div>
                <div className="text-xs font-semibold opacity-70">Prompt (preview)</div>
                <div className="mb-1 text-[11px] opacity-60">{r.promptLength.toLocaleString()} chars</div>
                <pre className="overflow-auto rounded-box border border-base-300 bg-base-300 p-3 font-mono text-xs">
                  {r.promptPreview}
                </pre>
              </div>

              {r.error ? <Block label="Error">{r.error}</Block> : null}
              {r.stdout ? <Block label="stdout">{short(r.stdout)}</Block> : null}
              {r.stderr ? <Block label="stderr">{short(r.stderr)}</Block> : null}

              <Block label="Exit">
                {JSON.stringify({ exitCode: r.exitCode ?? null, timedOut: r.timedOut ?? false }, null, 2)}
              </Block>
            </div>
          </details>
        ))}
      </div>
    </div>
  )
}
