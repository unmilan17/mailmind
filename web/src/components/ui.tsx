/** Small building blocks shared by the screens. */
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { ApiError } from '@mailmind/shared/client';
import { fmtAgo } from '../lib/format';

export function ScreenHeader({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-4 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-3">
      <div className="min-w-0">
        <h1 className="font-display text-[2rem] leading-[1.1] font-semibold tracking-[-0.02em] text-ink">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {action}
    </header>
  );
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-7">
      <div className="flex items-baseline justify-between gap-3 px-5 pb-2">
        <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
        {aside && <div className="text-sm text-muted">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

export function RefreshButton({ loading, onClick, label = 'Refresh' }: { loading: boolean; onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      aria-label={label}
      className="grid size-11 shrink-0 place-items-center rounded-full text-ink hover:bg-card disabled:opacity-60"
    >
      <svg viewBox="0 0 24 24" className={`size-6 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4" />
      </svg>
    </button>
  );
}

/** Shows load errors, and how old the saved copy on screen is. */
export function DataStatus({ error, at, loading, onRetry }: { error: ApiError | null; at: number | null; loading: boolean; onRetry: () => void }) {
  if (error) {
    return (
      <div role="alert" className="mx-5 mt-2 rounded-lg border border-alert/40 px-4 py-3 text-sm">
        <p className="font-semibold text-alert">{error.message}</p>
        <p className="mt-1 text-muted">
          {at ? `Showing the copy saved ${fmtAgo(at, Date.now())}. ` : ''}
          <button type="button" className="font-semibold text-ink underline underline-offset-2" onClick={onRetry}>
            Try again
          </button>
        </p>
      </div>
    );
  }
  if (loading && !at) return <Loading />;
  return null;
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <p className="px-5 py-8 text-muted" aria-live="polite">
      {label}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-3 text-muted">{children}</p>;
}

export function Button({
  children,
  kind = 'primary',
  className = '',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'secondary' | 'quiet' | 'danger' }) {
  const styles = {
    primary: 'bg-ink text-paper hover:opacity-90',
    secondary: 'border border-ink/30 text-ink hover:bg-card',
    quiet: 'text-ink underline-offset-2 hover:underline',
    danger: 'border border-alert/50 text-alert hover:bg-alert/5',
  }[kind];
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 font-semibold transition-opacity disabled:opacity-50 ${styles} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export const CATEGORY_COLOR: Record<string, string> = {
  Work: 'var(--cat-work)',
  Finance: 'var(--cat-finance)',
  Personal: 'var(--cat-personal)',
  'Shopping/Orders': 'var(--cat-shopping)',
  Other: 'var(--cat-other)',
  Skipped: 'var(--cat-skipped)',
};

// ------------------------------------------------------------------- toasts

const ToastContext = createContext<(msg: string, kind?: 'ok' | 'error') => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; msg: string; kind: 'ok' | 'error' } | null>(null);
  const show = useCallback((msg: string, kind: 'ok' | 'error' = 'ok') => {
    const id = Date.now();
    setToast({ id, msg, kind });
    setTimeout(() => setToast((t) => (t && t.id === id ? null : t)), 3500);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-5">
        {toast && (
          <p
            key={toast.id}
            className={`toast-in rounded-full px-5 py-3 text-sm font-semibold shadow-lg ${toast.kind === 'error' ? 'bg-alert text-white' : 'bg-ink text-paper'}`}
          >
            {toast.msg}
          </p>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
