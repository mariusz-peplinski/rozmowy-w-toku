import type { Participant, ParticipantId } from '../../../shared/types'

const EVERYONE = '@everyone'

export function isBoundaryChar(ch: string): boolean {
  return /[\s([{'"`.,;:!?]/.test(ch)
}

/** True when `tokenLower` occurs at `start` as a whole word (case-insensitive). */
function tokenAt(text: string, lower: string, start: number, tokenLower: string): boolean {
  if (!lower.startsWith(tokenLower, start)) return false
  const end = start + tokenLower.length
  return end >= text.length || isBoundaryChar(text[end]!)
}

/** Walks the text and calls `onAt` for every `@` that starts a word; the callback returns how many chars to skip. */
function scanMentions(text: string, onAt: (i: number, lower: string) => number): void {
  const lower = text.toLowerCase()
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '@' || (i > 0 && !isBoundaryChar(text[i - 1]!))) continue
    i += onAt(i, lower)
  }
}

export function extractMentionedParticipantIds(text: string, participants: Participant[]): Set<ParticipantId> {
  const candidates = participants
    .flatMap((p) => [`@${p.handle}`, `@${p.displayName.trim()}`].filter((t) => t.length > 1).map((t) => ({ id: p.id, token: t.toLowerCase() })))
    .sort((a, b) => b.token.length - a.token.length)

  const mentioned = new Set<ParticipantId>()
  scanMentions(text, (i, lower) => {
    if (tokenAt(text, lower, i, EVERYONE)) {
      for (const p of participants) mentioned.add(p.id)
      return EVERYONE.length - 1
    }
    const hit = candidates.find((c) => tokenAt(text, lower, i, c.token))
    if (!hit) return 0
    mentioned.add(hit.id)
    return hit.token.length - 1
  })
  return mentioned
}

export interface MentionRewrite {
  oldHandle: string
  oldDisplayName: string
  newHandle: string
  newDisplayName: string
}

/** Rewrites `@oldHandle` / `@Old Name` mentions after a participant is renamed. */
export function rewriteMentions(text: string, rewrites: MentionRewrite[]): string {
  const tokens = rewrites
    .flatMap((r) => [
      ...(r.oldHandle && r.oldHandle !== r.newHandle ? [{ token: `@${r.oldHandle}`.toLowerCase(), replaceWith: `@${r.newHandle}` }] : []),
      ...(r.oldDisplayName.trim() && r.oldDisplayName !== r.newDisplayName
        ? [{ token: `@${r.oldDisplayName.trim()}`.toLowerCase(), replaceWith: `@${r.newDisplayName.trim()}` }]
        : []),
    ])
    .sort((a, b) => b.token.length - a.token.length)
  if (tokens.length === 0) return text

  let out = ''
  let cursor = 0
  scanMentions(text, (i, lower) => {
    const hit = tokens.find((t) => tokenAt(text, lower, i, t.token))
    if (!hit) return 0
    out += text.slice(cursor, i) + hit.replaceWith
    cursor = i + hit.token.length
    return hit.token.length - 1
  })
  return cursor === 0 ? text : out + text.slice(cursor)
}
