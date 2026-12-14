import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';

export interface ListRowProps {
  /** Sender (emails) or title (events). */
  title: string;
  /** One-line gist; truncated. */
  gist?: string;
  /** Right-hand time, tabular. */
  time?: string;
  /** Left column (events: start time, tabular). */
  lead?: string;
  /** Red-felt "needs action" dot (also announced to screen readers). */
  needsAction?: boolean;
  /** At most ONE chip. */
  badge?: ReactNode;
  /** Opens the detail sheet. */
  onOpen?: () => void;
  /** Dim rows that are over. */
  muted?: boolean;
}

/** One email or event: title, one-line gist, time. Details live in a sheet. */
export function ListRow({ title, gist, time, lead, needsAction, badge, onOpen, muted }: ListRowProps) {
  const body = (
    <>
      {needsAction && (
        <span className="mt-[7px] size-2 shrink-0 rounded-full bg-danger-mark" aria-hidden />
      )}
      {lead !== undefined && <span className="w-14 shrink-0 text-body font-semibold tabular-nums text-text">{lead}</span>}
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-body font-semibold text-text">
            {needsAction && <span className="sr-only">Needs action: </span>}
            {title}
          </span>
          {time && <span className="shrink-0 text-body tabular-nums text-text-muted">{time}</span>}
        </span>
        {(gist || badge) && (
          <span className="mt-0.5 flex min-w-0 items-center gap-2">
            {gist && <span className="min-w-0 flex-1 truncate text-body text-text-muted">{gist}</span>}
            {badge}
          </span>
        )}
      </span>
      {onOpen && <ChevronRight size={20} strokeWidth={1.5} className="mt-0.5 shrink-0 text-text-muted" aria-hidden />}
    </>
  );
  const cls = `mm-rise flex w-full min-h-14 items-start gap-3 px-4 py-3 text-left ${muted ? 'opacity-60' : ''}`;
  return (
    <li className="border-b border-divider last:border-b-0">
      {onOpen ? (
        <button type="button" onClick={onOpen} className={`${cls} transition-colors duration-150 hover:bg-surface-raised`}>
          {body}
        </button>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}
