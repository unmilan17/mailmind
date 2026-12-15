/** The desktop widget: next 3 events, up to 3 "Needs action", unread-important count, full summary. */
import { ExternalLink, Pin, PinOff, RefreshCw, X } from 'lucide-react';
import { encodeSetupFragment, type Connection } from '@mailmind/shared/client';
import { eventDateKey, fmtAgo, fmtEventWhen, fmtLongDate, fmtReceived, fmtShortDay, fmtTime, fmtUnread } from '@mailmind/shared/format';
import { Button, EmptyState, IconButton, ListRow, ListSection, Notice, Page, ScreenHeader, Spinner, Stack, Text, WidgetFooter, WidgetFrame } from '@mailmind/shared/ui';
import { fullAppConnected, markFullAppConnected } from './connection';
import { dragWidget, hideWidget, openFullApp, openInBrowser, setPin, type Prefs } from './native';
import { useWidget } from './useWidget';

const MAX = 3;

export function Widget({ conn, prefs, onPrefs, onUnauthorized }: { conn: Connection; prefs: Prefs; onPrefs: (p: Prefs) => void; onUnauthorized: () => void }) {
  const { data, at, error, loading, reload } = useWidget(conn, onUnauthorized);
  const now = Date.now();
  const onTop = prefs.pin === 'top';

  function openFull() {
    // The full app keeps its own connection; hand it over the first time only.
    void openFullApp(fullAppConnected() ? null : encodeSetupFragment(conn)).then(markFullAppConnected);
  }

  const status = [data?.unreadImportant ? `${fmtUnread(data.unreadImportant)} unread important` : '', at ? `updated ${fmtAgo(at, now)}` : ''].filter(Boolean).join(', ');

  return (
    <WidgetFrame>
      <ScreenHeader
        compact
        title="Today"
        subtitle={fmtLongDate(now)}
        onDrag={dragWidget}
        trailing={
          <>
            {loading ? <Spinner label="Refreshing" /> : <IconButton icon={RefreshCw} label="Refresh" onClick={() => void reload()} />}
            <IconButton icon={onTop ? PinOff : Pin} label={onTop ? 'Stop keeping on top' : 'Keep on top'} aria-pressed={onTop} onClick={() => void setPin(onTop ? 'none' : 'top').then(onPrefs)} />
            <IconButton icon={X} label="Hide to tray" onClick={hideWidget} />
          </>
        }
      />
      <Page widget>
        {error && (
          <Notice action={{ label: 'Retry', onClick: () => void reload() }}>
            {error}
            {at ? ` Showing ${fmtAgo(at, now)}.` : ''}
          </Notice>
        )}
        {data && !data.lastRunOk && (
          <Notice action={{ label: 'Details', onClick: openFull }}>MailMind’s last mail check had a problem.</Notice>
        )}
        {status && (
          <Stack top={2}>
            <Text kind="small">{status.charAt(0).toUpperCase() + status.slice(1)}.</Text>
          </Stack>
        )}
        {data && (
          <>
            <ListSection
              dense
              title="Needs action"
              dot
              limit={MAX}
              items={data.needsAction.slice(0, MAX)}
              empty={<EmptyState message="Nothing needs you today." />}
              render={(l) => (
                <ListRow
                  key={l.id}
                  dense
                  needsAction
                  title={l.action || l.gist}
                  time={fmtReceived(l.receivedIso, now)}
                  hint={`${l.from || l.fromEmail}: ${l.subject}`}
                  onOpen={() => openInBrowser(l.link)}
                />
              )}
            />
            <ListSection
              dense
              title="Next events"
              limit={MAX}
              items={data.next.slice(0, MAX)}
              empty={<EmptyState message="Nothing on the calendar this week." />}
              render={(ev) => (
                <ListRow
                  key={ev.id}
                  dense
                  lead={fmtShortDay(eventDateKey(ev), now)}
                  title={ev.title}
                  time={ev.allDay ? 'All day' : fmtTime(ev.startIso)}
                  hint={[ev.title, fmtEventWhen(ev, now), ev.location].filter(Boolean).join(', ')}
                  onOpen={() => openInBrowser(ev.meetingLink || ev.calendarLink || ev.emailLink)}
                />
              )}
            />
          </>
        )}
        {!data && !error && <EmptyState message="Loading MailMind…" />}
      </Page>
      <WidgetFooter>
        <Button icon={ExternalLink} block onClick={openFull}>
          Open full summary
        </Button>
      </WidgetFooter>
    </WidgetFrame>
  );
}
