/** Possible events: Approve or Dismiss. Tapping a card opens details and editing. */
import { useState } from 'react';
import type { EventEdits, SuggestionDto } from '@mailmind/shared';
import { ApiError } from '@mailmind/shared/client';
import { Button, Card, EmptyState, Page, Pressable, ScreenHeader, Sheet, Stack, Text, TextField, TextLink, Toggle, playApprovalNote, useToast } from '@mailmind/shared/ui';
import { useAction, type ApiState } from '../lib/api';
import { fmtEventWhen, fmtTime, istDateKey } from '../lib/format';
import { DataState } from '../components/details';

const LIMIT = 5;

export function Suggested({ state }: { state: ApiState<SuggestionDto[]> }) {
  const { data, at, error, loading, reload } = state;
  const call = useAction();
  const toast = useToast();
  const [done, setDone] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [detail, setDetail] = useState<SuggestionDto | null>(null);
  const [all, setAll] = useState(false);
  const now = Date.now();

  const list = (data ?? []).filter((s) => !done.includes(s.id));
  const shown = all ? list : list.slice(0, LIMIT);

  async function decide(s: SuggestionDto, kind: 'approve' | 'reject', edits?: EventEdits) {
    setBusy(s.id);
    try {
      if (kind === 'approve') {
        const r = await call('approve', { id: s.id, edits });
        playApprovalNote();
        toast(r.status === 'duplicate' ? 'Already on your calendar' : 'Added to calendar');
      } else {
        await call('reject', { id: s.id });
        toast('Dismissed');
      }
      setDone((d) => [...d, s.id]);
      setDetail(null);
      reload();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'That didn’t work. Try again.', 'danger');
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <ScreenHeader title="Suggested" subtitle="Events MailMind wasn’t sure enough to add." />
      <Page>
        <DataState error={error} at={at} loading={loading} onRetry={() => reload()} />
        {data && !list.length && <EmptyState message="Nothing to review." />}
        <Stack gap={4} top={6}>
          {shown.map((s, i) => (
            <Card key={s.id}>
              <Pressable onPress={() => setDetail(s)} label={`${s.title}: details and edit`}>
                <Stack gap={1}>
                  <Text kind="lead">{s.title}</Text>
                  <Text kind="strong">{fmtEventWhen(s, now)}</Text>
                  <Text kind="muted">From {s.from || `“${s.subject}”`}</Text>
                </Stack>
              </Pressable>
              <Stack row wrap gap={2} top={4}>
                {/* One primary per screen: the top suggestion's Approve is brass. */}
                <Button variant={i === 0 ? 'primary' : 'text'} disabled={busy === s.id} onClick={() => decide(s, 'approve')}>
                  Approve
                </Button>
                <Button disabled={busy === s.id} onClick={() => decide(s, 'reject')}>
                  Dismiss
                </Button>
              </Stack>
            </Card>
          ))}
        </Stack>
        {list.length > LIMIT && (
          <Stack top={2}>
            <Button onClick={() => setAll((a) => !a)}>{all ? 'Show less' : `Show all (${list.length})`}</Button>
          </Stack>
        )}
      </Page>
      <DetailSheet s={detail} busy={!!busy} onClose={() => setDetail(null)} onApprove={(s, e) => decide(s, 'approve', e)} onDismiss={(s) => decide(s, 'reject')} />
    </>
  );
}

function split(iso: string, allDay: boolean) {
  if (!iso) return { date: '', time: '' };
  if (allDay || /^\d{4}-\d{2}-\d{2}$/.test(iso)) return { date: iso.slice(0, 10), time: '' };
  return { date: istDateKey(iso), time: fmtTime(iso) };
}

/** Details + editing; approving here saves the edits. */
function DetailSheet({ s, busy, onClose, onApprove, onDismiss }: { s: SuggestionDto | null; busy: boolean; onClose: () => void; onApprove: (s: SuggestionDto, e?: EventEdits) => void; onDismiss: (s: SuggestionDto) => void }) {
  return (
    <Sheet
      open={!!s}
      onClose={onClose}
      title={s?.title || ''}
      footer={
        s && (
          <>
            <Button variant="primary" type="submit" form="suggestion-edit" disabled={busy}>
              Approve
            </Button>
            <Button disabled={busy} onClick={() => onDismiss(s)}>
              Dismiss
            </Button>
          </>
        )
      }
    >
      {s && <EditForm key={s.id} s={s} onApprove={onApprove} />}
    </Sheet>
  );
}

function EditForm({ s, onApprove }: { s: SuggestionDto; onApprove: (s: SuggestionDto, e?: EventEdits) => void }) {
  const st = split(s.startIso, s.allDay);
  const en = split(s.endIso, s.allDay);
  const [title, setTitle] = useState(s.title);
  const [allDay, setAllDay] = useState(s.allDay);
  const [date, setDate] = useState(st.date);
  const [endDate, setEndDate] = useState(en.date || st.date);
  const [start, setStart] = useState(st.time || '09:00');
  const [end, setEnd] = useState(en.time);
  const [place, setPlace] = useState(s.location);
  const [problem, setProblem] = useState('');

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const unchanged = title === s.title && allDay === s.allDay && date === st.date && endDate === (en.date || st.date) && start === (st.time || '09:00') && end === en.time && place === s.location;
    if (unchanged) return onApprove(s);
    if (!title.trim() || !date) return setProblem('Give it a title and a date.');
    if (!allDay && end && end <= start) return setProblem('The end time must be after the start.');
    const edits: EventEdits = { title: title.trim(), allDay, location: place.trim() };
    if (allDay) {
      edits.startIso = date;
      edits.endIso = endDate >= date ? endDate : date;
    } else {
      edits.startIso = `${date}T${start}:00+05:30`;
      edits.endIso = end ? `${date}T${end}:00+05:30` : ''; // no end: default length
    }
    onApprove(s, edits);
  }

  return (
    <form id="suggestion-edit" onSubmit={submit}>
      <Stack gap={2}>
        {s.summary && <Text>{s.summary}</Text>}
        <Text kind="muted">
          From {s.from ? `${s.from}: ` : ''}“{s.subject}”. {Math.round(s.confidence * 100)}% sure.
        </Text>
        {s.emailLink && <TextLink href={s.emailLink}>Open email</TextLink>}
      </Stack>
      <Stack top={4} gap={1}>
        <TextField label="Title" value={title} onChange={setTitle} />
        <Toggle label="All day" checked={allDay} onChange={setAllDay} />
        <TextField label={allDay ? 'First day' : 'Date'} type="date" value={date} onChange={setDate} />
        {allDay ? (
          <TextField label="Last day" type="date" value={endDate} min={date} onChange={setEndDate} />
        ) : (
          <>
            <TextField label="Starts" type="time" value={start} onChange={setStart} />
            <TextField label="Ends" type="time" value={end} onChange={setEnd} hint="Empty: one hour." />
          </>
        )}
        <TextField label="Place" value={place} onChange={setPlace} hint={problem || 'Times are India time (IST).'} />
      </Stack>
    </form>
  );
}
