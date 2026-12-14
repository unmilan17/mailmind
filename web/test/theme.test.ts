import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkContrast } from '@mailmind/shared/theme/contrast';
import { THEMES, cssVar, type ThemeName } from '@mailmind/shared/theme/tokens';

describe('Grand Piano theme', () => {
  it('every text/background pair meets WCAG AA in both themes', () => {
    const failures = checkContrast()
      .filter((r) => !r.ok)
      .map((r) => `${r.theme}: ${r.fg} on ${r.bg} = ${r.ratio.toFixed(2)}:1`);
    expect(failures).toEqual([]);
  });

  it('theme.css mirrors tokens.ts exactly (no hand-edited drift)', () => {
    const css = readFileSync(new URL('../../shared/theme/theme.css', import.meta.url), 'utf8');
    const block = (selector: string) => {
      const start = css.indexOf(selector);
      return css.slice(start, css.indexOf('}', start));
    };
    const blocks: Record<ThemeName, string> = { lacquer: block("[data-theme='lacquer']"), ivory: block("[data-theme='ivory']") };
    for (const theme of Object.keys(THEMES) as ThemeName[]) {
      for (const [key, value] of Object.entries(THEMES[theme])) {
        expect(blocks[theme], `${theme} ${cssVar(key)}`).toContain(`${cssVar(key)}: ${value};`);
      }
    }
  });

  it('components use no hard-coded colours or off-scale text sizes', () => {
    const dir = new URL('../../shared/ui/', import.meta.url);
    const files = ['Button.tsx', 'Card.tsx', 'ListRow.tsx', 'Section.tsx', 'Chip.tsx', 'Sheet.tsx', 'KeyboardSelector.tsx', 'misc.tsx', 'layout.tsx'];
    for (const f of files) {
      const src = readFileSync(new URL(f, dir), 'utf8');
      expect(src, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/); // colours come from tokens
      expect(src, f).not.toMatch(/text-\[\d/); // no arbitrary font sizes
      expect(src, f).not.toMatch(/\btext-(xs|sm|base|lg|xl|\dxl)\b/); // Tailwind default sizes are off
    }
  });
});

describe('screens use only shared components', () => {
  it('no screen or app file sets its own styling (className / style)', () => {
    const files = ['App.tsx', 'components/details.tsx', 'screens/Today.tsx', 'screens/Summarize.tsx', 'screens/Suggested.tsx', 'screens/Settings.tsx', 'screens/Connect.tsx'];
    for (const f of files) {
      const src = readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
      expect(src, f).not.toMatch(/className=|style=\{/);
    }
  });
});
