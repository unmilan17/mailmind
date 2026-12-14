/** Home: this morning's digest, what needs doing, and the next few days. */
import { useApi } from '../lib/api';
import { eventDateKey, fmtAgo, fmtDayName, fmtLongDate } from '../lib/format';
import { MailRow, EventRow } from '../components/rows';
import { DataStatus, Empty, RefreshButton, ScreenHeader, Section } from '../components/ui';
import type { CalendarEventDto } from '@mailmind/shared';

export function Today() {
  const { data, at, error, loading, reload } = useApi('today');
  const now = Date.now();
  const digest = data?.digest ?? null;

  return (
    <>
      <ScreenHeader
        title={fmtLongDate(now)}
        sub={at ? `Updated ${fmtAgo(at, now)}` : undefined}
        action={<RefreshButton loading={loading} onClick={() => reload()} />}
      />
      <DataStatus error={error} at={at} loading={loading} onRetry={() => reload()} />

      {data && (
        <>
          {digest?.overview ? (
            <p className="px-5 pt-2 font-display text-[1.3rem] leading-[1.4] font-[450] text-text">{digest.overview}</p>
          ) : (
            <p className="px-5 pt-2 text-muted">
              {digest
                ? 'Nothing much in your mail since yesterday morning.'
                : 'Your first digest arrives tomorrow around 8 AM. Until then, the Mail tab shows everything so far.'}
            </p>
          )}

          {data.suggestionsCount > 0 && (
            <a
              href="#/suggestions"
              className="mx-5 mt-6 flex items-center justify-between gap-3 rounded-xl border border-ink/25 bg-card px-4 py-3 hover:border-ink"
            >
              <span>
                <span className="font-semibold text-text">
                  {data.suggestionsCount} possible {data.suggestionsCount === 1 ? 'event needs' : 'events need'} your OK
                </span>
                <span className="block text-sm text-muted">MailMind wasn’t sure enough to add {data.suggestionsCount === 1 ? 'it' : 'them'} itself.</span>
              </span>
              <span aria-hidden className="text-xl text-ink">›</span>
            </a>
          )}

          {digest && digest.needsAction.length > 0 && (
            <Section title="Needs action" aside={`${digest.needsAction.length}`}>
              <ul className="divide-y divide-line border-y border-line">
                {digest.needsAction.map((l) => (
                  <MailRow key={l.id} line={l} now={now} />
                ))}
              </ul>
            </Section>
          )}

          <Section title="Coming up" aside={<a href="#/events" className="font-semibold text-ink">All events</a>}>
            {data.upcoming.length ? <EventDays events={data.upcoming} now={now} /> : <Empty>Nothing on the MailMind calendar this week.</Empty>}
          </Section>

          {data.unreadImportant > 0 && (
            <p className="px-5 pt-6 pb-2 text-sm text-muted">
              {data.unreadImportant} unread important {data.unreadImportant === 1 ? 'email' : 'emails'} in Gmail.
            </p>
          )}
          {digest && (
            <p className="px-5 pt-2 pb-6 text-sm text-muted">
              Digest made {fmtAgo(digest.generatedIso, now)} from {digest.totals.emails} emails.
            </p>
          )}
        </>
      )}
    </>
  );
}

/** Events grouped under "Today", "Tomorrow", "Wed 16 Dec"… */
export function EventDays({ events, now }: { events: CalendarEventDto[]; now: number }) {
  const days = new Map<string, CalendarEventDto[]>();
  for (const ev of events) {
    const k = eventDateKey(ev);
    days.set(k, [...(days.get(k) ?? []), ev]);
  }
  return (
    <div className="border-t border-line">
      {[...days].map(([day, evs]) => (
        <div key={day} className="border-b border-line">
          <h3 className="px-5 pt-3 text-sm font-semibold text-muted">{fmtDayName(day, now)}</h3>
          <ul>
            {evs.map((ev) => (
              <EventRow key={ev.id} ev={ev} now={now} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
