const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export function formatRelative(iso: string): string {
  const then = new Date(iso)
  const ts = then.getTime()
  if (Number.isNaN(ts)) return ''

  const now = new Date()
  const diff = now.getTime() - ts
  if (diff < MINUTE) return 'just now'
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`

  const dayDiff = Math.round((startOfDay(now) - startOfDay(then)) / DAY)
  if (dayDiff <= 0) return `${Math.max(1, Math.floor(diff / HOUR))} h ago`
  if (dayDiff === 1) return 'yesterday'
  if (dayDiff < 7) return `${dayDiff} days ago`
  return then.toLocaleDateString()
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return ''
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
  const minutes = Math.floor(ms / 60_000)
  const seconds = Math.round((ms % 60_000) / 1000)
  return `${minutes}m ${seconds}s`
}
