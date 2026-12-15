/** Layout and text primitives, so screens never need their own styling. */
import type { ReactNode } from 'react';
import { Info } from 'lucide-react';
import { Chip } from './Chip';

/** Screen body: 20px side padding, room for the tab bar (`flush`: no bottom room). Widget: 24px, scrolls inside the window. */
export function Page({ children, flush, widget }: { children: ReactNode; flush?: boolean; widget?: boolean }) {
  if (widget) return <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-3">{children}</div>;
  return <div className={`mx-auto max-w-xl px-5 ${flush ? '' : 'pb-[calc(6rem+env(safe-area-inset-bottom))]'}`}>{children}</div>;
}

/** Desktop widget frame: fills the window; header, scrolling body, footer. */
export function WidgetFrame({ children }: { children: ReactNode }) {
  return <div className="flex h-dvh flex-col overflow-hidden">{children}</div>;
}

/** Pinned to the bottom of the widget. */
export function WidgetFooter({ children }: { children: ReactNode }) {
  return <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-divider px-3 py-1">{children}</footer>;
}

const GAPS = { 1: 'gap-1', 2: 'gap-2', 3: 'gap-3', 4: 'gap-4', 6: 'gap-6' } as const;

/** Vertical (or horizontal) stack on the 8px grid. */
export function Stack({ children, gap = 2, row, wrap, top = 0 }: { children: ReactNode; gap?: keyof typeof GAPS; row?: boolean; wrap?: boolean; top?: 0 | 2 | 4 | 6 }) {
  const mt = { 0: '', 2: 'mt-2', 4: 'mt-4', 6: 'mt-6' }[top];
  return <div className={`flex ${row ? 'flex-row items-center' : 'flex-col'} ${wrap ? 'flex-wrap' : ''} ${GAPS[gap]} ${mt}`}>{children}</div>;
}

export type TextKind = 'lead' | 'body' | 'muted' | 'small' | 'strong' | 'success';

const TEXT: Record<TextKind, string> = {
  lead: 'text-lead text-text',
  body: 'text-body text-text',
  strong: 'text-body font-semibold text-text',
  muted: 'text-body text-text-muted',
  small: 'text-small text-text-muted',
  success: 'text-body font-semibold text-success',
};

/** Body text (max ~65 characters per line). */
export function Text({ children, kind = 'body', as: Tag = 'p' }: { children: ReactNode; kind?: TextKind; as?: 'p' | 'span' | 'div' }) {
  return <Tag className={`max-w-[65ch] break-words ${TEXT[kind]}`}>{children}</Tag>;
}

/** External link styled as quiet text (opens in a new tab). */
export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center text-body font-semibold text-text underline decoration-text-muted/50 underline-offset-4 hover:decoration-text">
      {children}
    </a>
  );
}

/** Neutral message (errors, stale data, updates). Not red: red felt is for "needs action". */
export function Notice({ children, action }: { children: ReactNode; action?: { label: string; onClick: () => void } }) {
  return (
    <div role="status" className="mt-4 flex items-start gap-3 rounded-card border border-divider bg-surface px-4 py-3">
      <Info size={20} strokeWidth={1.5} className="mt-0.5 shrink-0 text-text-muted" aria-hidden />
      <div className="min-w-0 flex-1 text-body text-text">{children}</div>
      {action && (
        <button type="button" onClick={action.onClick} className="-my-2 min-h-12 shrink-0 px-2 text-body font-semibold text-text underline underline-offset-4">
          {action.label}
        </button>
      )}
    </div>
  );
}

/** Label + value row for plain settings lists. */
export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex min-h-12 items-baseline justify-between gap-4 px-4 py-3">
      <span className="shrink-0 text-body text-text-muted">{label}</span>
      <span className="min-w-0 text-right text-body break-words text-text">{value}</span>
    </div>
  );
}

/** A labelled range slider (0–1 values shown as %). */
export function Slider({ label, hint, value, min, max, step = 0.05, onChange }: { label: string; hint?: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="block px-4 py-3">
      <span className="flex items-baseline justify-between gap-4">
        <span className="text-body text-text">{label}</span>
        <span className="text-body tabular-nums text-text">{Math.round(value * 100)}%</span>
      </span>
      {hint && <span className="block text-small text-text-muted">{hint}</span>}
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-2 h-8 w-full accent-[var(--text)]" />
    </label>
  );
}

/** A row of choice chips (single or multiple selection). */
export function ChoiceRow<T extends string>({ label, hint, options, selected, onToggle }: { label: string; hint?: string; options: { id: T; label: string }[]; selected: T[]; onToggle: (id: T) => void }) {
  return (
    <fieldset className="px-4 py-3">
      <legend className="text-body text-text">{label}</legend>
      {hint && <span className="block text-small text-text-muted">{hint}</span>}
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => (
          <Chip key={o.id} selected={selected.includes(o.id)} onClick={() => onToggle(o.id)}>
            {o.label}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

/** Makes a block of content tappable (e.g. a card's text opens its detail sheet). */
export function Pressable({ children, onPress, label }: { children: ReactNode; onPress: () => void; label?: string }) {
  return (
    <button type="button" aria-label={label} onClick={onPress} className="block min-h-12 w-full rounded-button text-left">
      {children}
    </button>
  );
}

/** A full-width button row inside a Group (settings actions). Danger = red felt text. */
export function ActionRow({ label, onClick, danger }: { label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-12 w-full items-center px-4 py-3 text-left text-body font-semibold hover:bg-surface-raised ${danger ? 'text-danger-text' : 'text-text'}`}
    >
      {label}
    </button>
  );
}

/** Pinned above the tab bar while visible (e.g. "Save changes"). */
export function StickyBar({ children }: { children: ReactNode }) {
  return (
    <div className="mm-rise sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 -mx-5 mt-6 flex flex-wrap gap-2 border-t border-divider bg-bg px-5 py-3">
      {children}
    </div>
  );
}
