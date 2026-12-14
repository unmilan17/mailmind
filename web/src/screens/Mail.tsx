/** Summary of any time window: overview, needs action, then each category. */
import { useState } from 'react';
import type { CategoryGroup, SummaryRange } from '@mailmind/shared';
import { useApi } from '../lib/api';
import { fmtAgo, istDateKey } from '../lib/format';
import { MailRow } from '../components/rows';
import { Button, CATEGORY_COLOR, DataStatus, Empty, RefreshButton, ScreenHeader, Section } from '../components/ui';

type Preset = 'today' | 'last24h' | 'last7d' | 'custom';
const PRESETS: { id: Preset; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'last24h', label: '24 hours' },
  { id: 'last7d', label: '7 days' },
  { id: 'custom', label: 'Dates' },
];

const RANGE_KEY = 'mailmind.range';

export function Mail() {
  const today = istDateKey(Date.now());
  const [preset, setPreset] = useState<Preset>(() => (sessionStorage.getItem(RANGE_KEY) as Preset) || 'today');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [custom, setCustom] = useState<{ from: string; to: string }>({ from: today, to: today });

  const range: SummaryRange = preset === 'custom' ? { kind: 'custom', ...custom } : { kind: preset };

  function choose(p: Preset) {
    setPreset(p);
    sessionStorage.setItem(RANGE_KEY, p);
  }

  return (
    <>
      <ScreenHeader title="Mail" />
      <div role="tablist" aria-label="Time range" className="flex gap-2 overflow-x-auto px-5 pb-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            role="tab"
            type="button"
            aria-selected={preset === p.id}
            onClick={() => choose(p.id)}
            className={`min-h-10 shrink-0 rounded-full px-4 text-[0.95rem] font-semibold ${
              preset === p.id ? 'bg-ink text-paper' : 'border border-line text-text hover:border-ink/40'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {preset === 'custom' && (
        <form
          className="flex flex-wrap items-end gap-3 px-5 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            setCustom({ from, to: to < from ? from : to });
          }}
        >
          <label className="flex flex-col text-sm text-muted">
            From
            <input type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} className="mt-1 rounded-lg border border-line bg-card px-3 py-2 text-text" />
          </label>
          <label className="flex flex-col text-sm text-muted">
            To
            <input type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} className="mt-1 rounded-lg border border-line bg-card px-3 py-2 text-text" />
          </label>
          <Button type="submit" kind="secondary">
            Show
          </Button>
          <p className="w-full text-sm text-muted">Up to 31 days.</p>
        </form>
      )}

      <SummaryView range={range} />
    </>
  );
}

function SummaryView({ range }: { range: SummaryRange }) {
  const { data, at, error, loading, reload } = useApi('summary', { range });
  const now = Date.now();
  const [openSkipped, setOpenSkipped] = useState(false);

  return (
    <>
      <DataStatus error={error} at={at} loading={loading} onRetry={() => reload()} />
      {data && (
        <>
          <div className="flex items-center justify-between gap-3 px-5 pt-3">
            <p className="text-sm text-muted">
              {data.totals.emails} {data.totals.emails === 1 ? 'email' : 'emails'}
              {data.totals.skipped ? `, ${data.totals.skipped} skipped` : ''}
              {at ? `. Updated ${fmtAgo(at, now)}.` : ''}
            </p>
            <RefreshButton loading={loading} onClick={() => reload({ refresh: true })} label="Refresh summary" />
          </div>

          {data.overview && <p className="px-5 pt-1 font-display text-[1.2rem] leading-[1.45] text-text">{data.overview}</p>}

          {data.totals.emails === 0 && (
            <Empty>
              No email in this window yet. MailMind reads new mail every 15 minutes
              {Date.parse(data.dataSinceIso) > Date.parse(data.range.fromIso)
                ? `, and has mail from ${fmtAgo(data.dataSinceIso, now)} onwards`
                : ''}
              .
            </Empty>
          )}

          {data.needsAction.length > 0 && (
            <Section title="Needs action" aside={`${data.needsAction.length}`}>
              <ul className="divide-y divide-line border-y border-line">
                {data.needsAction.map((l) => (
                  <MailRow key={l.id} line={l} now={now} />
                ))}
              </ul>
            </Section>
          )}

          {data.groups
            .filter((g) => g.category !== 'Skipped')
            .map((g) => (
              <Group key={g.category} group={g} now={now} />
            ))}

          {data.groups
            .filter((g) => g.category === 'Skipped')
            .map((g) => (
              <section key="skipped" className="mt-7 mb-6">
                <button
                  type="button"
                  aria-expanded={openSkipped}
                  onClick={() => setOpenSkipped((o) => !o)}
                  className="flex w-full items-baseline justify-between px-5 pb-2 text-left"
                >
                  <span className="font-display text-lg font-semibold text-muted">Skipped</span>
                  <span className="text-sm text-muted">
                    {g.count} newsletters and promotions, {openSkipped ? 'hide' : 'show'}
                  </span>
                </button>
                {openSkipped && (
                  <ul className="divide-y divide-line border-y border-line">
                    {g.emails.map((l) => (
                      <MailRow key={l.id} line={l} now={now} />
                    ))}
                  </ul>
                )}
              </section>
            ))}
        </>
      )}
    </>
  );
}

function Group({ group, now }: { group: CategoryGroup; now: number }) {
  return (
    <Section title={group.category} aside={`${group.count}`}>
      <ul className="divide-y divide-line border-y border-line" style={{ boxShadow: `inset 4px 0 0 ${CATEGORY_COLOR[group.category]}` }}>
        {group.emails.map((l) => (
          <MailRow key={l.id} line={l} now={now} showAction={false} />
        ))}
      </ul>
    </Section>
  );
}
