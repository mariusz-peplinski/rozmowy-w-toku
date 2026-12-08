import { constant } from 'magik-design-system/tokens/tokens.json'

// Participants keep a hex colour in their data (`colorHex`). The UI shows it as one of the seven
// Magik tag colours: the square before a name, on a chip and before an @mention.

export const PALETTE = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'violet'] as const
export type PaletteColor = (typeof PALETTE)[number]

const fills = constant as Record<string, string>

/** The hex stored when a colour is picked: the palette fill from the design tokens. */
export function paletteHex(color: PaletteColor): string {
  return fills[`mg-c-${color}-fill`] ?? '#888888'
}

function oklch(hex: string): { c: number; h: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1]!, 16)
  const lin = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  const [r, g, b] = lin
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const mm = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const A = 1.9779984951 * l - 2.428592205 * mm + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * mm - 0.808675766 * s
  return { c: Math.hypot(A, B), h: (Math.atan2(B, A) * 180) / Math.PI }
}

const PALETTE_HUES = PALETTE.map((color) => ({ color, h: oklch(paletteHex(color))?.h ?? 0 }))
const cache = new Map<string, PaletteColor | null>()

/** Nearest palette colour by OKLCH hue; null for greys (shown as a neutral tag). */
export function paletteFor(hex: string | undefined): PaletteColor | null {
  if (!hex) return null
  const key = hex.toLowerCase()
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  const c = oklch(key)
  let best: PaletteColor | null = null
  if (c && c.c >= 0.04) {
    let bestDist = Infinity
    for (const p of PALETTE_HUES) {
      const d = Math.abs(((c.h - p.h + 540) % 360) - 180)
      if (d < bestDist) {
        bestDist = d
        best = p.color
      }
    }
  }
  cache.set(key, best)
  return best
}

/** `mg-tag--cyan` / `mg-chip--cyan`; the neutral form for greys. */
export function tone(prefix: 'mg-tag' | 'mg-chip', hex: string | undefined): string {
  const color = paletteFor(hex)
  return color ? `${prefix} ${prefix}--${color}` : prefix
}
