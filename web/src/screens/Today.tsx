/** Today's Overture: the digest, what needs you, what's coming, and the rest (collapsed). */
import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { CalendarEventDto, CategoryGroup, EmailLine } from '@mailmind/shared';
import { Button, Card, EmptyState, IconButton, ListRow, ListSection, Page, ScreenHeader, Stack, Text } from '@mailmind/shared/ui';
import { useApi } from '../lib/api';
import { eventDateKey, fmtAgo, fmtDayName, fmtLongDate, fmtReceived, fmtTime, fmtUnread } from '../lib/format';
import { DataState, EmailSheet, EventSheet, GroupSheet, eventKind } from '../components/details';

/** The digest's overview is shown only on the day it was made. */
const DIGEST_FRESH_MS = 18 * 3_600_000;

export function Today({ suggestions }: { suggestions: number }) {
  const { data, at, error, loading, reload } = useApi('today');
  const [email, setEmail] = useState<EmailLine | null>(null);
  const [event, setEvent] = useState<CalendarEventDto | null>(null);
  const [group, setGroup] = useState<CategoryGroup | null>(null);
  const now = Date.now();

  const digest = data?.digest && now - Date.parse(data.digest.generatedIso) < DIGEST_FRESH_MS ? data.digest : null;
  const recent = data?.recent;

  // "Everything else": the last 24 hours minus what needs action, by category.
  const rest = useMemo<CategoryGroup[]>(
    () =>
      (recent?.groups ?? [])
        .map((g) => {
          const emails = g.emails.filter((l) => !l.needsAction);
          return { ...g, emails, count: emails.length };
        })
        .filter((g) => g.count > 0),
    [recent],
  );

  const unread = data?.unreadImportant ?? 0;
  const subtitle = `${fmtLongDate(now)}${unread ? `, ${fmtUnread(unread)} unread important` : ''}`;

  return (
    <>
      <ScreenHeader title="Today’s Overture" subtitle={subtitle} trailing={<IconButton icon={RefreshCw} label="Refresh" spin={loading} onClick={() => reload()} />} />
      <Page>
        <DataState error={error} at={at} loading={loading} onRetry={() => reload()} />
        {data && recent && (
          <>
            {digest?.overview && (
              <Stack top={6}>
                <Card>
                  <Stack gap={2}>
                    <Text kind="lead">{digest.overview}</Text>
                    <Text kind="muted">
                      From {digest.totals.emails} emails, {fmtAgo(digest.generatedIso, now)}.
                    </Text>
                  </Stack>
                </Card>
              </Stack>
            )}

            {suggestions > 0 && (
              <Stack top={4}>
                <Button variant="primary" block onClick={() => (location.hash = '#/suggested')}>
                  Review {suggestions} suggested {suggestions === 1 ? 'event' : 'events'}
                </Button>
              </Stack>
            )}

            <ListSection
              title="Needs action"
              dot
              items={recent.needsAction}
              empty={<EmptyState message="Nothing needs you today." />}
              render={(l) => <ListRow key={l.id} needsAction title={l.from || l.fromEmail} gist={l.action || l.gist} time={fmtReceived(l.receivedIso, now)} onOpen={() => setEmail(l)} />}
            />

            <ListSection
              title="Upcoming events"
              items={data.upcoming}
              empty={<EmptyState message="Nothing on the calendar this week." />}
              render={(ev) => {
                const day = eventDateKey(ev);
                const dayName = fmtDayName(day, now);
                return (
                  <ListRow
                    key={ev.id}
                    lead={ev.allDay ? 'All day' : fmtTime(ev.startIso)}
                    title={ev.title}
                    gist={[dayName, ev.location || eventKind(ev.category)].filter(Boolean).join(', ')}
                    onOpen={() => setEvent(ev)}
                  />
                );
              }}
            />

            <ListSection
              title="Everything else"
              collapsible
              defaultOpen={false}
              items={rest}
              render={(g) => <ListRow key={g.category} title={g.category} time={String(g.count)} onOpen={() => setGroup(g)} />}
            />
          </>
        )}
      </Page>
      <EmailSheet email={email} onClose={() => setEmail(null)} />
      <EventSheet event={event} onClose={() => setEvent(null)} />
      <GroupSheet group={group} onClose={() => setGroup(null)} />
    </>
  );
}
