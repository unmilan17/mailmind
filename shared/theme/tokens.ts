/**
 * "Grand Piano" design tokens: the ONLY place colours and sizes are defined.
 * theme.css mirrors these as CSS variables (a test keeps the two in sync),
 * and contrast.ts checks every text/background pair against WCAG AA.
 *
 * Materials, not illustrations: black lacquer, ivory keys, brass, red felt.
 */

export type ThemeName = 'lacquer' | 'ivory';

export interface ThemeTokens {
  bg: string;
  surface: string;
  surfaceRaised: string;
  text: string;
  textMuted: string;
  /** Brass: active nav, primary button, focus ring, one highlight per screen. */
  accent: string;
  /** Brass fill behind button text (darker in Ivory so the label passes AA). */
  accentFill: string;
  /** Text on accentFill. */
  onAccent: string;
  /** Brass when used for SMALL text (Ivory's brass is too light for that, so it falls back to text). */
  accentText: string;
  /** Red felt: only "Needs action" and destructive actions. */
  danger: string;
  dangerText: string;
  /** Small red-felt marks (the needs-action dot): must stand out like text. */
  dangerMark: string;
  onDanger: string;
  success: string;
  divider: string;
  /** Ivory and black piano keys (keyboard time selector). */
  keyIvory: string;
  keyIvoryText: string;
  keyBlack: string;
  keyBlackText: string;
  /** Lacquer sheen at the top of cards, and the card shadow. */
  sheen: string;
  shadow: string;
}

export const THEMES: Record<ThemeName, ThemeTokens> = {
  lacquer: {
    bg: '#0E0E10',
    surface: '#17171A',
    surfaceRaised: '#1F1F23',
    text: '#F4EFE4',
    textMuted: '#A9A398',
    accent: '#C9A45C',
    accentFill: '#C9A45C',
    onAccent: '#0E0E10',
    accentText: '#C9A45C',
    danger: '#8E2F2F',
    dangerText: '#E08080',
    dangerMark: '#E08080',
    onDanger: '#F4EFE4',
    success: '#7FA37A',
    divider: 'rgba(244,239,228,0.08)',
    keyIvory: '#F4EFE4',
    keyIvoryText: '#1A1A1C',
    keyBlack: '#0E0E10',
    keyBlackText: '#F4EFE4',
    sheen: 'rgba(255,255,255,0.05)',
    shadow: '0 1px 2px rgba(0,0,0,0.5), 0 8px 24px rgba(0,0,0,0.35)',
  },
  ivory: {
    bg: '#F6F1E7',
    surface: '#FFFDF8',
    surfaceRaised: '#FFFFFF',
    text: '#1A1A1C',
    textMuted: '#6B665C',
    accent: '#9C7A35',
    accentFill: '#7D5F26',
    onAccent: '#FFFDF8',
    accentText: '#1A1A1C',
    danger: '#8E2F2F',
    dangerText: '#8E2F2F',
    dangerMark: '#8E2F2F',
    onDanger: '#FFFDF8',
    success: '#3E6B3A',
    divider: 'rgba(26,26,28,0.08)',
    keyIvory: '#FFFDF8',
    keyIvoryText: '#1A1A1C',
    keyBlack: '#1A1A1C',
    keyBlackText: '#F4EFE4',
    sheen: 'rgba(255,255,255,0.7)',
    shadow: '0 1px 2px rgba(26,26,28,0.06), 0 6px 18px rgba(26,26,28,0.06)',
  },
};

/** The only five text sizes (px). */
export const TYPE_SCALE = { title: 32, heading: 22, lead: 17, body: 15, small: 13 } as const;

export const FONTS = {
  /** Screen titles and the digest heading only. */
  display: "'Cormorant Garamond', 'Times New Roman', serif",
  text: "'Source Sans 3 Variable', 'Segoe UI', system-ui, sans-serif",
} as const;

export const RADII = { card: 14, button: 10 } as const;

export const MOTION = { fast: 150, base: 200, slow: 250, press: 120, ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)' } as const;

/** CSS variable name for a token key: surfaceRaised → --surface-raised. */
export const cssVar = (key: string) => `--${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
