import { useCallback, useEffect, useState } from 'react'
import type { ChatId, DebugRunLog } from '../../../shared/types'
import { Spinner } from '../../components/Spinner'

function short(text: string, max = 8000): string {
  const t = text.trim()
  return t.length <= max ? t : `${t.slice(0, max)}…`
}

const STATUS: Record<DebugRunLog['status'], { kind: string; glyph: string }> = {
  running: { kind: 'run', glyph: '▖' },
  finished: { kind: 'done', glyph: '✓' },
  error: { kind: 'error', glyph: '×' },
  timeout: { kind: 'warn', glyph: '!' },
  // drawn in CSS by the library (a square); the glyph stays empty
  cancelled: { kind: 'stopped', glyph: '' },
}

function RunStatus(props: { status: DebugRunLog['status'] }) {
  const s = STATUS[props.status]
  return (
    <span className={`mg-status mg-status--${s.kind}`}>
      {props.status === 'running' ? (
        <Spinner className="mg-status__glyph" />
      ) : (
        <span className="mg-status__glyph" aria-hidden="true">
          {s.glyph}
        </span>
      )}
      {props.status}
    </span>
  )
}

function Block(props: { label: string; meta?: string; children: string }) {
  return (
    <figure className="mg-code mg-code--compact rw-debug__block">
      <figcaption className="mg-code__caption">
        <span>{props.label}</span>
        {props.meta ? <span className="rw-debug__meta">{props.meta}</span> : null}
      </figcaption>
      <pre className="mg-code__pre">{props.children}</pre>
    </figure>
  )
}

export function DebugPanel(props: { chatId: ChatId }) {
  const { chatId } = props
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
    refresh().catch(() => undefined)
    return window.api.events.onAgentRunStatus((evt) => {
      if (evt.chatId !== chatId) return
      refresh().catch(() => undefined)
    })
  }, [chatId, refresh])

  return (
    <aside className="mg-detail rw-debug" aria-labelledby="rw-debug-title">
      <div className="rw-debug__head">
        <h2 className="mg-rule mg-rule--sub rw-debug__title" id="rw-debug-title">
          Debug
        </h2>
        <button type="button" className="mg-btn mg-btn--secondary mg-btn--xs" onClick={() => refresh()} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
        <button type="button" className="mg-btn mg-btn--danger mg-btn--xs" onClick={() => clear()} disabled={loading}>
          <span className="mg-btn__glyph" aria-hidden="true">×</span>Clear
        </button>
      </div>

      <div className="rw-debug__body">
        {error ? (
          <div className="mg-alert mg-alert--error" role="alert">
            <span className="mg-alert__glyph" aria-hidden="true">×</span>
            <div className="mg-alert__body">
              <pre className="rw-alert__detail">{error}</pre>
            </div>
          </div>
        ) : null}

        {runs.length === 0 ? (
          <p className="mg-hint">No runs yet. Click an agent to see the executed command, prompt, and output here.</p>
        ) : null}

        {runs.map((r) => (
          <details key={r.id} className="mg-disclosure rw-debug__run" open={r.status === 'running'}>
            <summary className="mg-disclosure__summary">
              <RunStatus status={r.status} />
              <span className="rw-debug__who">{r.participantDisplayName}</span>
              <span className="mg-disclosure__meta">
                {r.provider} · access: {r.access} ·{' '}
                {new Date(r.tsStart).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}{' '}
                · {r.trigger === 'mention' ? `mention s${r.tagSessionIndex ?? '?'}` : 'manual'}
              </span>
            </summary>

            <div className="mg-disclosure__body rw-debug__blocks">
              <Block label="Command">{[r.command, ...r.args].join(' ')}</Block>
              <Block label="cwd">{r.cwd}</Block>
              <Block label="Prompt (preview)" meta={`${r.promptLength.toLocaleString()} chars`}>
                {r.promptPreview}
              </Block>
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
    </aside>
  )
}
