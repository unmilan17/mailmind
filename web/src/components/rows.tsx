import type { CalendarEventDto, EmailLine } from '@mailmind/shared';
import { fmtEventTime, fmtReceived, isOver } from '../lib/format';

/** One email as one line. Tapping opens it in Gmail. */
export function MailRow({ line, now, showAction = true }: { line: EmailLine; now: number; showAction?: boolean }) {
  const skipped = line.category === 'Skipped';
  return (
    <li>
      <a
        href={line.link}
        target="_blank"
        rel="noreferrer"
        className="block px-5 py-3 hover:bg-card focus-visible:bg-card"
      >
        <div className="flex items-baseline justify-between gap-3">
          <span className={`truncate font-semibold ${skipped ? 'text-muted' : 'text-text'}`}>{line.from || line.fromEmail}</span>
          <time dateTime={line.receivedIso} className="shrink-0 text-sm text-muted tabular-nums">
            {fmtReceived(line.receivedIso, now)}
          </time>
        </div>
        {showAction && line.needsAction && line.action && (
          <p className="mt-0.5 font-semibold text-text">
            <span className="mark">{line.action}</span>
          </p>
        )}
        <p className={`mt-0.5 text-[0.95rem] ${skipped ? 'text-muted' : 'text-text/85'}`}>{skipped ? line.subject : line.gist}</p>
      </a>
    </li>
  );
}

const CATEGORY_NAME: Record<string, string> = {
  bill_due: 'Bill due',
  flight: 'Flight',
  travel: 'Travel',
  interview: 'Interview',
  exam: 'Exam',
  deadline: 'Deadline',
  meeting: 'Meeting',
  appointment: 'Appointment',
  class: 'Class',
  event: 'Event',
};

/** An event: time column + title, place and links. */
export function EventRow({ ev, now }: { ev: CalendarEventDto; now: number }) {
  const over = isOver(ev, now);
  const time = fmtEventTime(ev);
  return (
    <li className={`flex gap-4 px-5 py-3 ${over ? 'opacity-55' : ''}`}>
      <div className="w-[4.5rem] shrink-0 pt-0.5 text-sm font-semibold text-ink tabular-nums">
        {ev.allDay ? 'All day' : time.split('–')[0]}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-text">{ev.title}</p>
        <p className="text-sm text-muted">
          {[CATEGORY_NAME[ev.category], ev.allDay ? (time === 'All day' ? '' : time) : time, ev.location].filter(Boolean).join(', ')}
        </p>
        <div className="mt-1 flex flex-wrap gap-x-4 text-sm font-semibold">
          {ev.meetingLink && !over && (
            <a className="text-ink underline underline-offset-2" href={ev.meetingLink} target="_blank" rel="noreferrer">
              Join meeting
            </a>
          )}
          {ev.emailLink && (
            <a className="text-muted underline underline-offset-2" href={ev.emailLink} target="_blank" rel="noreferrer">
              Email
            </a>
          )}
          {ev.calendarLink && (
            <a className="text-muted underline underline-offset-2" href={ev.calendarLink} target="_blank" rel="noreferrer">
              Calendar
            </a>
          )}
        </div>
      </div>
    </li>
  );
}
