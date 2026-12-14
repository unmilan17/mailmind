/** Backend status, editable preferences, and this device. */
import { useEffect, useState } from 'react';
import { EDITABLE_SETTINGS, type EditableSettingKey, type GmailCategory, type UserSettings } from '@mailmind/shared';
import { ApiError } from '@mailmind/shared/client';
import { useAction, useApi, useSession } from '../lib/api';
import { fmtAgo, fmtMinutes } from '../lib/format';
import { Button, DataStatus, ScreenHeader, Section, useToast } from '../components/ui';
import { useInstallPrompt } from '../lib/install';

type Patch = Partial<Pick<UserSettings, EditableSettingKey>>;

export function Settings({ onDisconnect }: { onDisconnect: () => void }) {
  return (
    <>
      <ScreenHeader title="Settings" />
      <StatusPanel />
      <PreferencesForm />
      <DevicePanel onDisconnect={onDisconnect} />
      <div className="h-8" />
    </>
  );
}

const JOB_NAMES: Record<string, string> = {
  processNewMail: 'Reading new mail',
  dailyDigest: 'Morning digest',
};

function StatusPanel() {
  const { data, at, error, loading, reload } = useApi('status');
  const now = Date.now();
  return (
    <Section title="MailMind" aside={data ? <span className={data.live ? 'text-ok' : 'text-alert'}>{data.live ? 'Running' : data.dryRun ? 'Paused (dry run)' : 'Not scheduled'}</span> : null}>
      <DataStatus error={error} at={at} loading={loading} onRetry={() => reload()} />
      {data && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-5 text-[0.95rem]">
          <dt className="text-muted">Mailbox</dt>
          <dd className="truncate text-text">{data.mailbox}</dd>
          <dt className="text-muted">AI</dt>
          <dd className="text-text">{data.aiModel.replace(/^gemini \/ /, '')}</dd>
          {Object.entries(JOB_NAMES).map(([job, name]) => {
            const j = data.jobs[job];
            return (
              <div key={job} className="contents">
                <dt className="text-muted">{name}</dt>
                <dd className="text-text">
                  {j ? (
                    <>
                      <span className={j.ok ? '' : 'font-semibold text-alert'}>
                        {j.ok ? 'OK' : 'Problem'}, {fmtAgo(j.finishedAt, now)}
                      </span>
                      {!j.ok && j.errors[0] && <span className="mt-1 block text-sm break-words text-muted">{j.errors[0].slice(0, 200)}</span>}
                    </>
                  ) : (
                    'Not run yet'
                  )}
                </dd>
              </div>
            );
          })}
          <dt className="text-muted">Mail since</dt>
          <dd className="text-text">{new Date(data.dataSinceIso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' })}</dd>
        </dl>
      )}
    </Section>
  );
}

const lines = (v: string) =>
  v
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);

const TABS: { id: GmailCategory; label: string }[] = [
  { id: 'CATEGORY_PROMOTIONS', label: 'Promotions' },
  { id: 'CATEGORY_SOCIAL', label: 'Social' },
  { id: 'CATEGORY_UPDATES', label: 'Updates' },
  { id: 'CATEGORY_FORUMS', label: 'Forums' },
];

function PreferencesForm() {
  const { data, error, loading, at, reload } = useApi('getSettings');
  const call = useAction();
  const toast = useToast();
  const [draft, setDraft] = useState<UserSettings | null>(null);
  const [text, setText] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Start editing from the latest server copy (unless the user has started typing).
  useEffect(() => {
    if (data && !draft) reset(data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  function reset(s: UserSettings) {
    setDraft(s);
    setText({
      readerNames: s.readerNames.join('\n'),
      senderAllowlist: s.senderAllowlist.join('\n'),
      senderBlocklist: s.senderBlocklist.join('\n'),
      newsletterRescueKeywords: s.newsletterRescueKeywords.join(', '),
      forwardedFrom: s.forwardedFrom.join('\n'),
      reminderMinutes: s.reminderMinutes.join(', '),
    });
  }

  if (!draft || !data) {
    return (
      <Section title="Preferences">
        <DataStatus error={error} at={at} loading={loading} onRetry={() => reload()} />
      </Section>
    );
  }

  const set = <K extends keyof UserSettings>(k: K, v: UserSettings[K]) => setDraft({ ...draft, [k]: v });

  function build(): UserSettings {
    return {
      ...draft!,
      readerNames: lines(text.readerNames),
      senderAllowlist: lines(text.senderAllowlist),
      senderBlocklist: lines(text.senderBlocklist),
      newsletterRescueKeywords: lines(text.newsletterRescueKeywords),
      forwardedFrom: lines(text.forwardedFrom),
      reminderMinutes: lines(text.reminderMinutes).map(Number).filter((n) => Number.isFinite(n)),
    };
  }

  const next = build();
  const patch: Patch = {};
  for (const k of EDITABLE_SETTINGS) {
    if (JSON.stringify(next[k]) !== JSON.stringify(data[k])) (patch as Record<string, unknown>)[k] = next[k];
  }
  const changed = Object.keys(patch).length > 0;

  async function save() {
    setSaving(true);
    try {
      const saved = await call('saveSettings', { patch });
      reset(saved);
      reload();
      toast('Settings saved');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Settings weren’t saved. Try again.', 'error');
    } finally {
      setSaving(false);
    }
  }

  const area = 'mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 text-text';
  const field = (key: string, label: string, hint: string, rows = 3) => (
    <label className="block px-5 pt-4">
      <span className="font-semibold text-text">{label}</span>
      <span className="block text-sm text-muted">{hint}</span>
      <textarea rows={rows} spellCheck={false} className={area} value={text[key] ?? ''} onChange={(e) => setText({ ...text, [key]: e.target.value })} />
    </label>
  );
  const pct = (v: number) => `${Math.round(v * 100)}%`;

  return (
    <Section title="Preferences">
      <h3 className="px-5 pt-2 text-sm font-semibold text-muted">About you</h3>
      {field('readerNames', 'Your names and roll number', 'One per line. Shortlists without any of these never reach your calendar.')}

      <h3 className="px-5 pt-6 text-sm font-semibold text-muted">Calendar</h3>
      <label className="block px-5 pt-3">
        <span className="font-semibold text-text">Add automatically from {pct(draft.autoAddConfidence)} sure</span>
        <input type="range" min={0.5} max={1} step={0.05} value={draft.autoAddConfidence} onChange={(e) => set('autoAddConfidence', Number(e.target.value))} className="mt-2 w-full accent-[var(--ink)]" />
      </label>
      <label className="block px-5 pt-3">
        <span className="font-semibold text-text">Suggest from {pct(draft.suggestConfidence)} sure</span>
        <span className="block text-sm text-muted">Anything less sure is ignored.</span>
        <input type="range" min={0.3} max={draft.autoAddConfidence} step={0.05} value={Math.min(draft.suggestConfidence, draft.autoAddConfidence)} onChange={(e) => set('suggestConfidence', Number(e.target.value))} className="mt-2 w-full accent-[var(--ink)]" />
      </label>
      <label className="block px-5 pt-3">
        <span className="font-semibold text-text">Events you’re not booked for: at most {pct(draft.uncommittedMaxConfidence)}</span>
        <span className="block text-sm text-muted">Open talks and optional sessions. Below the auto-add level, they become suggestions.</span>
        <input type="range" min={0} max={1} step={0.05} value={draft.uncommittedMaxConfidence} onChange={(e) => set('uncommittedMaxConfidence', Number(e.target.value))} className="mt-2 w-full accent-[var(--ink)]" />
      </label>
      <label className="block px-5 pt-4">
        <span className="font-semibold text-text">Reminders (minutes before)</span>
        <span className="block text-sm text-muted">
          Now: {draft.reminderMinutes.map(fmtMinutes).join(' and ') || 'none'}. Up to 5, e.g. 1440, 60.
        </span>
        <input inputMode="numeric" className={area} value={text.reminderMinutes ?? ''} onChange={(e) => setText({ ...text, reminderMinutes: e.target.value })} />
      </label>
      <Toggle label="Skip emails that carry a calendar invite" hint="They’re usually on your calendar already." checked={draft.skipCalendarInvites} onChange={(v) => set('skipCalendarInvites', v)} />

      <h3 className="px-5 pt-6 text-sm font-semibold text-muted">Which mail is read</h3>
      <fieldset className="px-5 pt-3">
        <legend className="font-semibold text-text">Skip these Gmail tabs</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {TABS.map((t) => {
            const on = draft.skipCategories.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => set('skipCategories', on ? draft.skipCategories.filter((c) => c !== t.id) : [...draft.skipCategories, t.id])}
                className={`min-h-10 rounded-full px-4 font-semibold ${on ? 'bg-ink text-paper' : 'border border-line text-text'}`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <Toggle label="Skip newsletters" hint="Mail with an unsubscribe link, unless its subject has a word from the list below." checked={draft.skipNewsletters} onChange={(v) => set('skipNewsletters', v)} />
      {field('newsletterRescueKeywords', 'Always read when the subject mentions', 'Comma-separated.', 3)}
      {field('senderAllowlist', 'Always read mail from', 'One address or domain per line, e.g. college.ac.in')}
      {field('senderBlocklist', 'Never read mail from', 'One address or domain per line.')}

      <h3 className="px-5 pt-6 text-sm font-semibold text-muted">Forwarded mail</h3>
      {field('forwardedFrom', 'Addresses that forward to this Gmail', 'One per line. Their mail gets the label below.', 2)}
      <label className="block px-5 pt-4">
        <span className="font-semibold text-text">Gmail label</span>
        <input className={area} value={draft.forwardedLabel} onChange={(e) => set('forwardedLabel', e.target.value)} />
      </label>

      {/* Appears only once something has changed, and stays in reach while scrolling. */}
      {changed && (
        <div className="toast-in sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mt-6 flex gap-2 border-t border-line bg-paper/95 px-5 py-3 backdrop-blur">
          <Button disabled={saving} onClick={save}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
          <Button kind="quiet" disabled={saving} onClick={() => reset(data)}>
            Undo changes
          </Button>
        </div>
      )}
    </Section>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start justify-between gap-4 px-5 pt-4">
      <span>
        <span className="font-semibold text-text">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-6 shrink-0 accent-[var(--ink)]" />
    </label>
  );
}

function DevicePanel({ onDisconnect }: { onDisconnect: () => void }) {
  const { conn } = useSession();
  const install = useInstallPrompt();
  const [confirm, setConfirm] = useState(false);
  return (
    <Section title="This device">
      <p className="px-5 text-[0.95rem] text-muted">
        Connected to the Web App ending <span className="font-semibold text-text">…{conn.url.replace(/\/exec$/, '').slice(-8)}</span>. The token is stored only on this device.
      </p>
      <div className="flex flex-wrap gap-2 px-5 pt-4">
        {install && (
          <Button kind="secondary" onClick={install}>
            Install app
          </Button>
        )}
        {confirm ? (
          <>
            <Button kind="danger" onClick={onDisconnect}>
              Yes, disconnect
            </Button>
            <Button kind="quiet" onClick={() => setConfirm(false)}>
              Keep connected
            </Button>
          </>
        ) : (
          <Button kind="danger" onClick={() => setConfirm(true)}>
            Disconnect this device
          </Button>
        )}
      </div>
      {confirm && <p className="px-5 pt-2 text-sm text-muted">This removes the token and saved summaries from this device. Your mail and calendar aren’t touched.</p>}
    </Section>
  );
}
