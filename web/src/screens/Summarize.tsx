/** Pick a window on the keyboard, press Summarize, read one card. */
import { useEffect, useState } from 'react';
import type { CategoryGroup, EmailLine, SummaryRange } from '@mailmind/shared';
import { Button, Card, EmptyState, KeyboardSelector, ListRow, ListSection, Page, ScreenHeader, Stack, Text, TextField, type KeyOption } from '@mailmind/shared/ui';
import { useApi } from '../lib/api';
import { fmtAgo, fmtReceived, istDateKey } from '../lib/format';
import { DataState, EmailSheet } from '../components/details';

type Preset = 'today' | 'last24h' | 'last7d' | 'last30d' | 'custom';

const KEYS: KeyOption<Preset>[] = [
  { id: 'today', label: 'Today' },
  { id: 'last24h', label: '24h' },
  { id: 'last7d', label: '7 days' },
  { id: 'last30d', label: '30d' },
  { id: 'custom', label: 'Custom', black: true },
];

const SAVED = 'mailmind.summarize';

export function Summarize() {
  const today = istDateKey(Date.now());
  const saved = (() => {
    try {
      return JSON.parse(sessionStorage.getItem(SAVED) || 'null') as SummaryRange | null;
    } catch {
      return null;
    }
  })();
  const [preset, setPreset] = useState<Preset>(saved?.kind ?? 'today');
  const [from, setFrom] = useState(saved?.kind === 'custom' ? saved.from : today);
  const [to, setTo] = useState(saved?.kind === 'custom' ? saved.to : today);
  const [shown, setShown] = useState<SummaryRange | null>(saved);
  const [refresh, setRefresh] = useState(0);

  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  const customProblem = preset !== 'custom' ? '' : !from || !to ? 'Choose both dates.' : days < 1 ? 'The end date is before the start.' : days > 31 ? 'Choose at most 31 days.' : '';

  function summarize() {
    const range: SummaryRange = preset === 'custom' ? { kind: 'custom', from, to } : { kind: preset };
    if (JSON.stringify(range) === JSON.stringify(shown)) setRefresh((n) => n + 1); // same window: rebuild it
    setShown(range);
    sessionStorage.setItem(SAVED, JSON.stringify(range));
  }

  return (
    <>
      <ScreenHeader title="Summarize" subtitle="Choose a time window." />
      <Page>
        <Stack top={6}>
          <KeyboardSelector label="Time window" options={KEYS} value={preset} onChange={setPreset} />
        </Stack>
        {preset === 'custom' && (
          <Stack top={4}>
            <Card padded={false}>
              <TextField label="From" type="date" max={today} value={from} onChange={setFrom} />
              <TextField label="To" type="date" max={today} value={to} onChange={setTo} hint={customProblem || 'Up to 31 days.'} />
            </Card>
          </Stack>
        )}
        <Stack top={4}>
          <Button variant="primary" block disabled={!!customProblem} onClick={summarize}>
            Summarize
          </Button>
        </Stack>
        {shown && <Result key={JSON.stringify(shown)} range={shown} refresh={refresh} />}
      </Page>
    </>
  );
}

function Result({ range, refresh }: { range: SummaryRange; refresh: number }) {
  const { data, at, error, loading, reload } = useApi('summary', { range });
  const [email, setEmail] = useState<EmailLine | null>(null);
  const now = Date.now();

  useEffect(() => {
    if (refresh) reload({ refresh: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh]);

  const row = (l: EmailLine) => (
    <ListRow key={l.id} needsAction={l.needsAction} title={l.from || l.fromEmail} gist={l.category === 'Skipped' ? l.subject : l.action || l.gist} time={fmtReceived(l.receivedIso, now)} onOpen={() => setEmail(l)} />
  );

  return (
    <>
      <DataState error={error} at={at} loading={loading} onRetry={() => reload()} />
      {data && (
        <Stack top={6}>
          <Card>
            <Stack gap={2}>
              <Text kind="strong">{data.range.label}</Text>
              <Text kind="muted">
                {data.totals.emails} {data.totals.emails === 1 ? 'email' : 'emails'}
                {data.totals.skipped ? `, ${data.totals.skipped} skipped` : ''}
                {loading ? ', updating…' : at ? `, updated ${fmtAgo(at, now)}` : ''}
              </Text>
              {data.overview && <Text kind="lead">{data.overview}</Text>}
              {data.totals.emails === 0 && <EmptyState message="No email in this window yet." />}
            </Stack>
            {data.needsAction.length > 0 && <ListSection plain title="Needs action" dot items={data.needsAction} render={row} />}
            {data.groups.map((g: CategoryGroup) => (
              <ListSection key={g.category} plain collapsible defaultOpen={false} title={g.category} items={g.emails} render={row} />
            ))}
          </Card>
        </Stack>
      )}
      <EmailSheet email={email} onClose={() => setEmail(null)} />
    </>
  );
}
