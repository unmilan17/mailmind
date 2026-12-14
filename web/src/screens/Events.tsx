/** Upcoming events on the MailMind calendar. */
import { useState } from 'react';
import { useApi } from '../lib/api';
import { fmtAgo } from '../lib/format';
import { DataStatus, Empty, RefreshButton, ScreenHeader } from '../components/ui';
import { EventDays } from './Today';

const SPANS = [14, 30, 60] as const;

export function Events() {
  const [days, setDays] = useState<(typeof SPANS)[number]>(30);
  const { data, at, error, loading, reload } = useApi('events', { days });
  const sugg = useApi('suggestions');
  const now = Date.now();
  const pending = sugg.data?.length ?? 0;

  return (
    <>
      <ScreenHeader
        title="Events"
        sub={at ? `Next ${days} days. Updated ${fmtAgo(at, now)}` : `Next ${days} days`}
        action={<RefreshButton loading={loading} onClick={() => reload()} />}
      />
      <div className="flex gap-2 px-5 pb-3" role="group" aria-label="How far ahead">
        {SPANS.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={days === d}
            onClick={() => setDays(d)}
            className={`min-h-10 rounded-full px-4 text-[0.95rem] font-semibold ${days === d ? 'bg-ink text-paper' : 'border border-line text-text'}`}
          >
            {d} days
          </button>
        ))}
      </div>

      {pending > 0 && (
        <a href="#/suggestions" className="mx-5 mb-4 flex items-center justify-between rounded-xl border border-ink/25 bg-card px-4 py-3 hover:border-ink">
          <span className="font-semibold text-text">
            {pending} {pending === 1 ? 'suggestion' : 'suggestions'} to review
          </span>
          <span aria-hidden className="text-xl text-ink">›</span>
        </a>
      )}

      <DataStatus error={error} at={at} loading={loading} onRetry={() => reload()} />
      {data && (data.length ? <EventDays events={data} now={now} /> : <Empty>No events in the next {days} days.</Empty>)}
      <div className="h-6" />
    </>
  );
}
