/** Events MailMind wasn't sure about: add (optionally edited) or dismiss. */
import { useState } from 'react';
import type { EventEdits, SuggestionDto } from '@mailmind/shared';
import { ApiError } from '@mailmind/shared/client';
import { useAction, useApi } from '../lib/api';
import { fmtEventWhen, fmtTime, istDateKey } from '../lib/format';
import { Button, DataStatus, Empty, RefreshButton, ScreenHeader, useToast } from '../components/ui';

export function Suggestions() {
  const { data, at, error, loading, reload } = useApi('suggestions');
  const [done, setDone] = useState<string[]>([]);
  const list = (data ?? []).filter((s) => !done.includes(s.id));

  return (
    <>
      <ScreenHeader
        title="Suggestions"
        sub="Possible events MailMind wasn’t sure about. Nothing here is on your calendar yet."
        action={<RefreshButton loading={loading} onClick={() => reload()} />}
      />
      <p className="px-5">
        <a href="#/events" className="text-sm font-semibold text-ink underline underline-offset-2">
          Back to events
        </a>
      </p>
      <DataStatus error={error} at={at} loading={loading} onRetry={() => reload()} />
      {data && !list.length && <Empty>All caught up. New suggestions appear here as mail arrives.</Empty>}
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {list.map((s) => (
          <SuggestionItem key={s.id} s={s} onDone={() => setDone((d) => [...d, s.id])} />
        ))}
      </ul>
      <div className="h-6" />
    </>
  );
}

function SuggestionItem({ s, onDone }: { s: SuggestionDto; onDone: () => void }) {
  const call = useAction();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const now = Date.now();

  async function run(kind: 'approve' | 'reject', edits?: EventEdits) {
    setBusy(true);
    try {
      if (kind === 'approve') {
        const r = await call('approve', { id: s.id, edits });
        toast(r.status === 'duplicate' ? 'Already on your calendar' : 'Added to calendar');
      } else {
        await call('reject', { id: s.id });
        toast('Dismissed');
      }
      onDone();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'That didn’t work. Try again.', 'error');
      setBusy(false);
    }
  }

  return (
    <li className="px-5 py-4">
      <p className="font-display text-lg leading-snug font-semibold text-text">{s.title}</p>
      <p className="mt-0.5 font-semibold text-ink">{fmtEventWhen(s, now)}</p>
      {s.location && <p className="text-sm text-muted">{s.location}</p>}
      {s.summary && <p className="mt-2 text-[0.95rem] text-text/85">{s.summary}</p>}
      <p className="mt-2 text-sm text-muted">
        From{' '}
        <a href={s.emailLink} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          “{s.subject}”
        </a>
        . {Math.round(s.confidence * 100)}% sure.
      </p>

      {editing ? (
        <EditForm s={s} busy={busy} onCancel={() => setEditing(false)} onSave={(edits) => run('approve', edits)} />
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => run('approve')}>
            Add to calendar
          </Button>
          <Button kind="secondary" disabled={busy} onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button kind="quiet" disabled={busy} onClick={() => run('reject')}>
            Dismiss
          </Button>
        </div>
      )}
    </li>
  );
}

/** Splits an ISO start/end into the IST date and "HH:MM" the inputs need. */
function split(iso: string, allDay: boolean): { date: string; time: string } {
  if (!iso) return { date: '', time: '' };
  if (allDay || /^\d{4}-\d{2}-\d{2}$/.test(iso)) return { date: iso.slice(0, 10), time: '' };
  return { date: istDateKey(iso), time: fmtTime(iso) };
}

function EditForm({ s, busy, onCancel, onSave }: { s: SuggestionDto; busy: boolean; onCancel: () => void; onSave: (e: EventEdits) => void }) {
  const st = split(s.startIso, s.allDay);
  const en = split(s.endIso, s.allDay);
  const [title, setTitle] = useState(s.title);
  const [allDay, setAllDay] = useState(s.allDay);
  const [date, setDate] = useState(st.date);
  const [endDate, setEndDate] = useState(en.date || st.date);
  const [start, setStart] = useState(st.time || '09:00');
  const [end, setEnd] = useState(en.time || '');
  const [location, setLocation] = useState(s.location);
  const [problem, setProblem] = useState('');

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !date) return setProblem('Give it a title and a date.');
    const edits: EventEdits = { title: title.trim(), allDay, location: location.trim() };
    if (allDay) {
      edits.startIso = date;
      edits.endIso = endDate && endDate >= date ? endDate : date;
    } else {
      if (end && end <= start) return setProblem('The end time must be after the start.');
      edits.startIso = `${date}T${start}:00+05:30`;
      // No end time: the backend uses its default length (1 hour).
      edits.endIso = end ? `${date}T${end}:00+05:30` : '';
    }
    onSave(edits);
  }

  const input = 'mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 text-text';
  return (
    <form onSubmit={save} className="mt-3 grid gap-3">
      <label className="text-sm text-muted">
        Title
        <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="flex items-center gap-2 text-text">
        <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-5 accent-[var(--ink)]" />
        All day
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm text-muted">
          {allDay ? 'First day' : 'Date'}
          <input type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {allDay ? (
          <label className="text-sm text-muted">
            Last day
            <input type="date" className={input} value={endDate} min={date} onChange={(e) => setEndDate(e.target.value)} />
          </label>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm text-muted">
              Starts
              <input type="time" className={input} value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className="text-sm text-muted">
              Ends
              <input type="time" className={input} value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
        )}
      </div>
      <label className="text-sm text-muted">
        Place
        <input className={input} value={location} onChange={(e) => setLocation(e.target.value)} />
      </label>
      {problem && <p className="text-sm font-semibold text-alert">{problem}</p>}
      <p className="text-sm text-muted">Times are India time (IST).</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          Add to calendar
        </Button>
        <Button kind="quiet" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
