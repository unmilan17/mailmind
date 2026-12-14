import type { ReactNode } from 'react';

export type ChipTone = 'neutral' | 'success' | 'danger';

const TONES: Record<ChipTone, string> = {
  neutral: 'border-divider text-text-muted',
  success: 'border-success/40 text-success',
  danger: 'border-danger-mark/50 text-danger-text',
};

/** Small rounded label. At most one per row. Interactive chips get a 48px target. */
export function Chip({ children, tone = 'neutral', selected, onClick }: { children: ReactNode; tone?: ChipTone; selected?: boolean; onClick?: () => void }) {
  const cls = `inline-flex items-center rounded-full border px-3 text-small font-semibold whitespace-nowrap ${
    selected ? 'border-text bg-text text-bg' : TONES[tone]
  }`;
  if (!onClick) return <span className={`${cls} min-h-6`}>{children}</span>;
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className={`${cls} min-h-12 px-4`}>
      {children}
    </button>
  );
}
