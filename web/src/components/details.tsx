/** Detail sheets (progressive disclosure) and the shared loading/error state. */
import type { CalendarEventDto, CategoryGroup, EmailLine } from '@mailmind/shared';
import type { ApiError } from '@mailmind/shared/client';
import { Button, ListRow, Loader, Notice, Sheet, Stack, Text, TextLink } from '@mailmind/shared/ui';
import { fmtAgo, fmtEventWhen, fmtReceived, isOver } from '../lib/format';
import { isAndroid, openEmailIntentUrl } from '../lib/android';

const open = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');
/** Android: in the Gmail app, found by a Gmail search. Elsewhere: Gmail on the web. */
const openInGmailApp = (query: string | undefined, link: string) => window.location.assign(openEmailIntentUrl(query, link));

/** Loading (first time only) and errors, with the age of the copy on screen. */
export function DataState({ error, at, loading, onRetry }: { error: ApiError | null; at: number | null; loading: boolean; onRetry: () => void }) {
  if (error) {
    return (
      <Notice action={{ label: 'Try again', onClick: onRetry }}>
        {error.message}
        {at ? ` Showing the copy from ${fmtAgo(at, Date.now())}.` : ''}
      </Notice>
    );
  }
  if (loading && !at) return <Loader />;
  return null;
}

export function EmailSheet({ email, onClose }: { email: EmailLine | null; onClose: () => void }) {
  const now = Date.now();
  // On Android, offer the Gmail app (it finds the email by searching) and the exact email on the web.
  const android = isAndroid();
  return (
    <Sheet
      open={!!email}
      onClose={onClose}
      title={email?.subject || '(no subject)'}
      footer={
        email &&
        (android ? (
          <>
            <Button variant="primary" onClick={() => openInGmailApp(email.gmailQuery, email.link)}>
              Open in Gmail app
            </Button>
            <Button onClick={() => open(email.link)}>Open in browser</Button>
          </>
        ) : (
          <Button variant="primary" onClick={() => open(email.link)}>
            Open in Gmail
          </Button>
        ))
      }
    >
      {email && (
        <Stack gap={2}>
          <Text kind="strong">{email.from || email.fromEmail}</Text>
          <Text kind="muted">
            {email.fromEmail}, {fmtReceived(email.receivedIso, now)}
          </Text>
          {email.needsAction && email.action && <Text kind="strong">Needs action: {email.action}</Text>}
          <Text>{email.gist}</Text>
        </Stack>
      )}
    </Sheet>
  );
}

const CATEGORY_NAME: Record<string, string> = {
  bill_due: 'Bill due', flight: 'Flight', travel: 'Travel', interview: 'Interview', exam: 'Exam',
  deadline: 'Deadline', meeting: 'Meeting', appointment: 'Appointment', class: 'Class', event: 'Event',
};
export const eventKind = (c: string) => CATEGORY_NAME[c] || '';

export function EventSheet({ event, onClose }: { event: CalendarEventDto | null; onClose: () => void }) {
  const now = Date.now();
  const canJoin = !!event?.meetingLink && !isOver(event, now);
  return (
    <Sheet
      open={!!event}
      onClose={onClose}
      title={event?.title || ''}
      footer={
        event && (
          <>
            {canJoin ? (
              <Button variant="primary" onClick={() => open(event.meetingLink)}>
                Join meeting
              </Button>
            ) : (
              event.calendarLink && (
                <Button variant="primary" onClick={() => open(event.calendarLink)}>
                  Open in Calendar
                </Button>
              )
            )}
            {event.emailLink && (
              <Button onClick={() => (isAndroid() ? openInGmailApp(event.emailQuery, event.emailLink) : open(event.emailLink))}>Open email</Button>
            )}
          </>
        )
      }
    >
      {event && (
        <Stack gap={2}>
          <Text kind="strong">{fmtEventWhen(event, now)}</Text>
          {event.location && <Text>{event.location}</Text>}
          {eventKind(event.category) && <Text kind="muted">{eventKind(event.category)}</Text>}
          {canJoin && event.calendarLink && <TextLink href={event.calendarLink}>Open in Calendar</TextLink>}
        </Stack>
      )}
    </Sheet>
  );
}

/** A category's emails; each row opens the email in Gmail. */
export function GroupSheet({ group, onClose }: { group: CategoryGroup | null; onClose: () => void }) {
  const now = Date.now();
  return (
    <Sheet open={!!group} onClose={onClose} title={group ? `${group.category} (${group.count})` : ''}>
      <ul>
        {group?.emails.map((l) => (
          <ListRow key={l.id} title={l.from || l.fromEmail} gist={l.category === 'Skipped' ? l.subject : l.gist} time={fmtReceived(l.receivedIso, now)} onOpen={() => open(l.link)} />
        ))}
      </ul>
    </Sheet>
  );
}
