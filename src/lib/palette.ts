import { constant } from 'magik-design-system/tokens/tokens.json'

// Participants keep a hex colour in their data (`colorHex`). The UI shows it as one of the seven Magik
// palette colours: the square before a name, on a chip and before an @mention. Magik.palette.nearest maps
// any stored hex (older versions had a free colour picker) to the closest one. A grey picked there stays
// neutral (a plain tag, no swatch checked) instead of landing on an arbitrary hue.

export const PALETTE = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'violet'] as const
export type PaletteColor = (typeof PALETTE)[number]

const fills = constant as Record<string, string>

/** The hex stored when a colour is picked: the palette fill from the design tokens. */
export function paletteHex(color: PaletteColor): string {
  return fills[`mg-c-${color}-fill`] ?? '#888888'
}

/** Nearest palette colour; null (a neutral tag) for a grey, no colour, or when magik.js did not run. */
export function paletteFor(hex: string | undefined): PaletteColor | null {
  const color = hex ? window.Magik?.palette.nearest(hex, { neutral: true }) : null
  return color && color !== 'neutral' ? color : null
}

/** `mg-tag--cyan` / `mg-chip--cyan`; the neutral form without a colour. */
export function tone(prefix: 'mg-tag' | 'mg-chip', hex: string | undefined): string {
  const color = paletteFor(hex)
  return color ? `${prefix} ${prefix}--${color}` : prefix
}
