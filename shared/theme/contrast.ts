/**
 * WCAG AA contrast check for every text/background pair the UI uses.
 * Run it: `npm run contrast` (also runs in the tests).
 */
import { THEMES, type ThemeName, type ThemeTokens } from './tokens.ts';

type Key = keyof ThemeTokens;

/** [text, background, kind]. "large" = 22px+ text or icons/borders (3:1); "body" = 4.5:1. */
export const PAIRS: [Key, Key, 'body' | 'large'][] = [
  ['text', 'bg', 'body'],
  ['text', 'surface', 'body'],
  ['text', 'surfaceRaised', 'body'],
  ['textMuted', 'bg', 'body'],
  ['textMuted', 'surface', 'body'],
  ['textMuted', 'surfaceRaised', 'body'],
  ['accentText', 'bg', 'body'],
  ['accentText', 'surface', 'body'],
  ['accent', 'bg', 'large'],
  ['accent', 'surface', 'large'],
  ['onAccent', 'accentFill', 'body'],
  ['dangerText', 'bg', 'body'],
  ['dangerText', 'surface', 'body'],
  ['dangerText', 'surfaceRaised', 'body'],
  ['onDanger', 'danger', 'body'],
  ['dangerMark', 'bg', 'large'],
  ['dangerMark', 'surface', 'large'],
  ['accent', 'surfaceRaised', 'large'],
  ['success', 'surface', 'body'],
  ['success', 'surfaceRaised', 'body'],
  ['keyIvoryText', 'keyIvory', 'body'],
  ['keyBlackText', 'keyBlack', 'body'],
];

const MIN = { body: 4.5, large: 3 } as const;

/** Parses #RRGGBB or rgba(r,g,b,a); alpha is composited over `under`. */
function rgb(color: string, under?: [number, number, number]): [number, number, number] {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as [number, number, number];
  const m = /^rgba?\(([^)]+)\)$/.exec(color.replace(/\s/g, ''));
  if (!m) throw new Error(`Unsupported colour: ${color}`);
  const [r, g, b, a = 1] = m[1].split(',').map(Number);
  const base = under ?? [255, 255, 255];
  return [r, g, b].map((c, i) => Math.round(c * a + base[i] * (1 - a))) as [number, number, number];
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(fg: string, bg: string): number {
  const b = rgb(bg);
  const [l1, l2] = [luminance(rgb(fg, b)), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

export interface ContrastResult {
  theme: ThemeName;
  fg: Key;
  bg: Key;
  kind: 'body' | 'large';
  ratio: number;
  ok: boolean;
}

export function checkContrast(): ContrastResult[] {
  const out: ContrastResult[] = [];
  for (const theme of Object.keys(THEMES) as ThemeName[]) {
    const t = THEMES[theme];
    for (const [fg, bg, kind] of PAIRS) {
      const ratio = contrastRatio(t[fg], t[bg]);
      out.push({ theme, fg, bg, kind, ratio, ok: ratio >= MIN[kind] });
    }
  }
  return out;
}

// CLI: node shared/theme/contrast.ts
if (typeof process !== 'undefined' && process.argv[1]?.replace(/\\/g, '/').endsWith('theme/contrast.ts')) {
  const rows = checkContrast();
  for (const r of rows) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.theme.padEnd(8)} ${`${r.fg} on ${r.bg}`.padEnd(30)} ${r.ratio.toFixed(2).padStart(5)}:1  (needs ${MIN[r.kind]})`);
  }
  const bad = rows.filter((r) => !r.ok).length;
  console.log(bad ? `\n${bad} pair(s) fail WCAG AA.` : `\nAll ${rows.length} pairs pass WCAG AA.`);
  process.exit(bad ? 1 : 0);
}
