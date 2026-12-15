import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Card } from './Card';

export interface SectionHeaderProps {
  title: string;
  count?: number;
  /** Red-felt dot: only for "Needs action". */
  dot?: boolean;
  /** One quiet action on the right, e.g. "Show all (12)". */
  action?: { label: string; onClick: () => void };
  /** Compact (desktop widget). */
  dense?: boolean;
}

export function SectionHeader({ title, count, dot, action, dense }: SectionHeaderProps) {
  return (
    <div className={`flex ${dense ? 'min-h-10' : 'min-h-12'} items-center justify-between gap-3 px-1`}>
      <h2 className="flex items-center gap-2 text-lead font-semibold text-text">
        {dot && <span className="size-2 rounded-full bg-danger-mark" aria-hidden />}
        {title}
        {count !== undefined && <span className="text-body font-normal tabular-nums text-text-muted">{count}</span>}
      </h2>
      {action && (
        <button type="button" onClick={action.onClick} className="min-h-12 px-2 text-body font-semibold text-text-muted hover:text-text">
          {action.label}
        </button>
      )}
    </div>
  );
}

export interface ListSectionProps<T> {
  title: string;
  items: T[];
  render: (item: T) => ReactNode;
  dot?: boolean;
  /** Rule 4: at most this many before "Show all (n)". */
  limit?: number;
  /** Shown instead of the list when empty (omit to hide the whole section). */
  empty?: ReactNode;
  /** Collapsed sections show only the header with its count. */
  collapsible?: boolean;
  defaultOpen?: boolean;
  /** Inside a padded Card: no card of its own; runs edge to edge with a divider above. */
  plain?: boolean;
  /** Compact (desktop widget): less space above. */
  dense?: boolean;
}

/** Header + a card of rows, capped at 5 with "Show all (n)". */
export function ListSection<T>({ title, items, render, dot, limit = 5, empty, collapsible, defaultOpen = true, plain, dense }: ListSectionProps<T>) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(defaultOpen);
  if (!items.length && empty === undefined) return null;
  const shown = all ? items : items.slice(0, limit);

  if (collapsible && !open) {
    return (
      <section className={plain ? '-mx-4 border-t border-divider px-3' : dense ? 'mt-3' : 'mt-6'}>
        <button
          type="button"
          aria-expanded={false}
          onClick={() => setOpen(true)}
          className="flex min-h-12 w-full items-center justify-between gap-3 px-1 text-left"
        >
          <span className="flex items-center gap-2 text-lead font-semibold text-text">
            {title}
            <span className="text-body font-normal tabular-nums text-text-muted">{items.length}</span>
          </span>
          <ChevronDown size={20} strokeWidth={1.5} className="text-text-muted" aria-hidden />
        </button>
      </section>
    );
  }

  return (
    <section className={plain ? '-mx-4 border-t border-divider px-3' : dense ? 'mt-3' : 'mt-6'}>
      <SectionHeader
        dense={dense}
        title={title}
        count={items.length || undefined}
        dot={dot}
        action={
          collapsible
            ? { label: 'Hide', onClick: () => setOpen(false) }
            : items.length > limit
              ? { label: all ? 'Show less' : `Show all (${items.length})`, onClick: () => setAll((a) => !a) }
              : undefined
        }
      />
      {items.length ? (
        plain ? (
          <div className="-mx-3">
            <ul>{shown.map(render)}</ul>
            {collapsible && items.length > limit && (
              <button type="button" onClick={() => setAll((a) => !a)} className="min-h-12 w-full border-t border-divider text-body font-semibold text-text-muted hover:text-text">
                {all ? 'Show less' : `Show all (${items.length})`}
              </button>
            )}
          </div>
        ) : (
        <Card padded={false}>
          <ul>{shown.map(render)}</ul>
          {collapsible && items.length > limit && (
            <button type="button" onClick={() => setAll((a) => !a)} className="min-h-12 w-full border-t border-divider text-body font-semibold text-text-muted hover:text-text">
              {all ? 'Show less' : `Show all (${items.length})`}
            </button>
          )}
        </Card>
        )
      ) : (
        empty
      )}
    </section>
  );
}
