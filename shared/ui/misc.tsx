import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button } from './Button';

// ------------------------------------------------------------- EmptyState

/** One short sentence + at most one action. */
export function EmptyState({ message, action }: { message: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="flex flex-col items-start gap-2 px-1 py-4">
      <p className="text-body text-text-muted">{message}</p>
      {action && (
        <Button variant="text" className="-ml-4" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}

// ----------------------------------------------------------------- Loader

/** Signature element 3: five keys lit in sequence. Static "Loading…" with reduced motion. */
export function Loader({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 px-1 py-4 text-body text-text-muted">
      <span className="mm-loader-keys flex gap-[3px]" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="mm-scale-key block h-4 w-[7px] rounded-b-[2px] border border-text-muted/50 bg-key-ivory" style={{ animationDelay: `${i * 0.13}s` }} />
        ))}
      </span>
      <span className="mm-loader-text">{label}…</span>
      <span className="sr-only">{label}…</span>
    </div>
  );
}

/** Small spinner (desktop widget, inline refresh). */
export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" className="inline-block size-4 animate-spin rounded-full border-2 border-text-muted/30 border-t-text-muted">
      <span className="sr-only">{label}…</span>
    </span>
  );
}

// ----------------------------------------------------------- ScreenHeader

/** Screen title (Cormorant) + muted subtitle, then the single brass hinge line. */
export function ScreenHeader({ title, subtitle, trailing, hinge = true, compact, onDrag }: { title: string; subtitle?: string; trailing?: ReactNode; hinge?: boolean; compact?: boolean; onDrag?: () => void }) {
  if (compact) {
    // Desktop widget: hinge on top, smaller title; the header moves the window.
    return (
      <header
        onMouseDown={(e) => {
          if (onDrag && e.button === 0 && !(e.target as HTMLElement).closest('button,a,input')) onDrag();
        }}
        className="select-none"
      >
        {hinge && <div className="h-0.5 bg-accent" aria-hidden />}
        <div className="flex items-center justify-between gap-2 py-2 pr-2 pl-6">
          <div className="min-w-0">
            <h1 className="truncate font-display text-heading font-semibold text-text">{title}</h1>
            {subtitle && <p className="truncate text-small text-text-muted">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center">{trailing}</div>
        </div>
      </header>
    );
  }
  return (
    <header className="pt-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="flex items-end justify-between gap-4 px-5 pb-4">
        <div className="min-w-0">
          <h1 className="font-display text-title font-semibold text-text">{title}</h1>
          {subtitle && <p className="mt-1 text-body text-text-muted">{subtitle}</p>}
        </div>
        {trailing}
      </div>
      {hinge && <div className="mx-5 h-px bg-accent/40" aria-hidden />}
    </header>
  );
}

// ----------------------------------------------------------------- TabBar

export interface Tab {
  id: string;
  label: string;
  icon: LucideIcon;
  href: string;
  /** Count shown beside the label (e.g. pending suggestions). */
  count?: number;
}

/** Up to 4 tabs, icon + label. The active tab is brass. */
export function TabBar({ tabs, active }: { tabs: Tab[]; active: string }) {
  return (
    <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-20 border-t border-divider bg-bg pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-xl" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map(({ id, label, icon: Icon, href, count }) => {
          const on = id === active;
          return (
            <li key={id}>
              <a
                href={href}
                aria-current={on ? 'page' : undefined}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-1 text-small font-semibold ${on ? 'text-accent-text' : 'text-text-muted'}`}
              >
                {on && <span className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-accent" aria-hidden />}
                <Icon size={20} strokeWidth={1.5} className={on ? 'text-accent' : ''} aria-hidden />
                <span>
                  {label}
                  {count ? <span className="ml-1 tabular-nums">({count})</span> : null}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// ------------------------------------------------------------ Form fields

/** On/off switch as a full-width row (48px+ target). */
export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-4 py-3">
      <span className="min-w-0">
        <span className="block text-body text-text">{label}</span>
        {hint && <span className="block text-small text-text-muted">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${
          checked ? 'border-text bg-text' : 'border-text-muted/50 bg-surface-raised'
        }`}
      >
        <span className={`absolute top-[3px] size-5 rounded-full transition-[left] duration-150 ${checked ? 'left-[23px] bg-bg' : 'left-[3px] bg-text-muted'}`} />
      </span>
    </label>
  );
}

const FIELD = 'mt-1 w-full rounded-button border border-text-muted/50 bg-surface px-3 py-3 text-body text-text placeholder:text-text-muted focus:border-text';

export function TextField({
  label,
  hint,
  value,
  onChange,
  multiline,
  rows = 3,
  ...rest
}: { label: string; hint?: string; value: string; onChange: (v: string) => void; multiline?: boolean; rows?: number } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <label className="block px-4 py-3">
      <span className="block text-body text-text">{label}</span>
      {hint && <span className="block text-small text-text-muted">{hint}</span>}
      {multiline ? (
        <textarea rows={rows} spellCheck={false} className={FIELD} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className={FIELD} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
      )}
    </label>
  );
}

/** Grouped plain list for Settings: a caption and a card of rows. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="px-1 pb-2 text-small font-semibold text-text-muted">{title}</h2>
      <div className="rounded-card bg-surface [&>*+*]:border-t [&>*+*]:border-divider">{children}</div>
    </section>
  );
}

// ------------------------------------------------------------------ Toast

const ToastCtx = createContext<(message: string, tone?: 'success' | 'danger') => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ id: number; message: string; tone: 'success' | 'danger' } | null>(null);
  const show = useCallback((message: string, tone: 'success' | 'danger' = 'success') => {
    const id = Date.now();
    setT({ id, message, tone });
    setTimeout(() => setT((cur) => (cur && cur.id === id ? null : cur)), 3500);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-5">
        {t && (
          <p key={t.id} className="mm-rise flex items-center gap-2 rounded-full bg-surface-raised px-4 py-3 text-body text-text shadow-card">
            <span className={`size-2 rounded-full ${t.tone === 'danger' ? 'bg-danger-mark' : 'bg-success'}`} aria-hidden />
            {t.message}
          </p>
        )}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
