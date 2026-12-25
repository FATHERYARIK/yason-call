/** One accent colour from the settings, made readable on both themes. */
type Rgb = [number, number, number]
const parse = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb
const hex = (c: Rgb) => '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')
const lum = (c: Rgb) => { const [r, g, b] = c.map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const contrast = (a: string, b: string) => { const [x, y] = [lum(parse(a)), lum(parse(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const mix = (a: string, b: string, t: number) => { const x = parse(a), y = parse(b); return hex(x.map((v, i) => v + (y[i] - v) * t) as Rgb) }
/** the accent moved towards white or black until text in it can be read on every plate it stands on (WCAG AA, 4.5:1) */
function readable(accent: string, plates: (c: string) => string[], towards: string) {
  for (let t = 0; t <= 1; t += 0.05) { const c = mix(accent, towards, t); if (plates(c).every((bg) => contrast(c, bg) >= 4.6)) return c }
  return towards
}
export const onAccent = (accent: string) => (contrast('#ffffff', accent) >= 4 ? '#ffffff' : '#131419')
/** a link in a letter, whose ground is always white */
export const linkOnWhite = (accent: string) => readable(accent, () => ['#ffffff'], '#000000')
export function accentVars(accent: string): Record<string, string> {
  const on = onAccent(accent)
  return {
    '--accent': accent, '--on-accent': on, '--accent-hover': mix(accent, on === '#ffffff' ? '#000000' : '#ffffff', 0.12),
    // the plates: --fill and --accent-bg over --card, as styles/base.css mixes them
    '--accent-text-light': readable(accent, () => ['#eef0f4', mix('#ffffff', accent, 0.11)], '#000000'),
    '--accent-text-dark': readable(accent, (c) => ['#23252d', mix('#1a1b21', c, 0.15)], '#ffffff'),
  }
}
