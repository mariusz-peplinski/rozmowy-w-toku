import { constant } from 'magik-design-system/tokens/tokens.json'

// Participants keep a hex colour in their data (`colorHex`). The UI shows it as one of the seven Magik
// palette colours: the square before a name, on a chip and before an @mention. Magik.palette.nearest maps
// any stored hex (older versions had a free colour picker) to the closest one. A grey stays neutral (a plain
// tag, the grey swatch in the chooser) instead of landing on an arbitrary hue.

export const PALETTE = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'violet'] as const
export type PaletteColor = (typeof PALETTE)[number]

/** The persona colour chooser: Magik's neutral grey first, then the seven (its docs/components.md, Swatches). */
export const SWATCHES = ['neutral', ...PALETTE] as const
export type Swatch = (typeof SWATCHES)[number]

const fills = constant as Record<string, string>

/** The hex stored when a swatch is picked: its fill from the design tokens (grey: `--mg-c-neutral-fill`). */
export function paletteHex(swatch: Swatch): string {
  return fills[`mg-c-${swatch}-fill`] ?? '#888888'
}

/** The swatch a stored colour shows as: a palette colour or 'neutral' (a grey); null for no colour or when
 *  magik.js did not run. */
export function swatchFor(hex: string | undefined): Swatch | null {
  return hex ? (window.Magik?.palette.nearest(hex, { neutral: true }) ?? null) : null
}

/** Nearest palette colour; null (a neutral tag) for a grey, no colour, or when magik.js did not run. */
export function paletteFor(hex: string | undefined): PaletteColor | null {
  const swatch = swatchFor(hex)
  return swatch && swatch !== 'neutral' ? swatch : null
}

/** `mg-tag--cyan` / `mg-chip--cyan`; the neutral form without a colour. */
export function tone(prefix: 'mg-tag' | 'mg-chip', hex: string | undefined): string {
  const color = paletteFor(hex)
  return color ? `${prefix} ${prefix}--${color}` : prefix
}
