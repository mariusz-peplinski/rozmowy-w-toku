import { visit } from 'unist-util-visit'
import type { Parent, PhrasingContent, Root } from 'mdast'

export const EVERYONE_TOKEN = '@everyone'

export interface MentionQuery {
  start: number
  end: number
  query: string
}

export type MentionSegment = { kind: 'text'; value: string } | { kind: 'mention'; value: string }

interface MentionToken {
  raw: string
  lower: string
}

export function findMentionQuery(text: string, caret: number): MentionQuery | null {
  const head = text.slice(0, caret)
  const m = head.match(/(?:^|\s)@([a-z0-9-]*)$/i)
  if (!m) return null
  const query = m[1] ?? ''
  return { start: caret - query.length - 1, end: caret, query }
}

function isBoundaryChar(ch: string): boolean {
  return /\s|[([{'"`]|[.,;:!?]/.test(ch)
}

function normalizeTokens(tokens: string[]): MentionToken[] {
  return tokens
    .filter(Boolean)
    .map((t) => ({ raw: t, lower: t.toLowerCase() }))
    .sort((a, b) => b.raw.length - a.raw.length)
}

function split(text: string, tokens: MentionToken[]): MentionSegment[] {
  if (!text || tokens.length === 0) return [{ kind: 'text', value: text }]
  const lower = text.toLowerCase()
  const parts: MentionSegment[] = []
  let cursor = 0
  let i = 0

  while (i < text.length) {
    if (text[i] !== '@' || (i > 0 && !isBoundaryChar(text[i - 1]!))) {
      i += 1
      continue
    }

    let matched: MentionToken | null = null
    for (const t of tokens) {
      if (!lower.startsWith(t.lower, i)) continue
      const end = i + t.raw.length
      if (end < text.length && !isBoundaryChar(text[end]!)) continue
      matched = t
      break
    }
    if (!matched) {
      i += 1
      continue
    }

    if (cursor < i) parts.push({ kind: 'text', value: text.slice(cursor, i) })
    const end = i + matched.raw.length
    parts.push({ kind: 'mention', value: text.slice(i, end) })
    cursor = end
    i = end
  }

  if (cursor < text.length) parts.push({ kind: 'text', value: text.slice(cursor) })
  return parts.length > 0 ? parts : [{ kind: 'text', value: text }]
}

export function splitMentionSegments(text: string, tokens: string[]): MentionSegment[] {
  return split(text, normalizeTokens(tokens))
}

export const MENTION_HREF_PREFIX = 'mention:'

export function createMentionRemarkPlugin(tokens: string[]) {
  const normalized = normalizeTokens(tokens)
  return () => (tree: Root) => {
    if (normalized.length === 0) return
    visit(tree, 'text', (node, index, parent) => {
      const parentNode = parent as Parent | undefined
      if (typeof index !== 'number' || !parentNode) return
      if (parentNode.type === 'link' || parentNode.type === 'inlineCode') return

      const parts = split(node.value ?? '', normalized)
      if (parts.length === 1 && parts[0]?.kind === 'text') return

      const replaced: PhrasingContent[] = parts.map((part) =>
        part.kind === 'text'
          ? { type: 'text', value: part.value }
          : {
              type: 'link',
              url: `${MENTION_HREF_PREFIX}${part.value.slice(1).toLowerCase()}`,
              title: null,
              children: [{ type: 'text', value: part.value }],
            },
      )

      parentNode.children.splice(index, 1, ...replaced)
      return index + replaced.length
    })
  }
}

export function withEveryone(text: string): string {
  const trimmed = text.trim()
  if (/(^|\s)@everyone\b/i.test(trimmed)) return trimmed
  return trimmed ? `${trimmed} ${EVERYONE_TOKEN}` : EVERYONE_TOKEN
}
