/** Settings: a grouped plain list. No decoration. */
import { useEffect, useState } from 'react';
import { EDITABLE_SETTINGS, type EditableSettingKey, type GmailCategory, type UserSettings } from '@mailmind/shared';
import { ApiError } from '@mailmind/shared/client';
import {
  ActionRow, Button, ChoiceRow, Group, InfoRow, Page, ScreenHeader, Sheet, Slider, Stack, StickyBar, Text, TextField, Toggle,
  applyTheme, getSoundOn, getThemePref, setSoundOn, useToast, type ThemePref,
} from '@mailmind/shared/ui';
import { useAction, useApi, useSession } from '../lib/api';
import { fmtAgo, fmtMinutes } from '../lib/format';
import { useInstallPrompt } from '../lib/install';
import { isAndroid, widgetIntentUrl } from '../lib/android';
import { DataState } from '../components/details';

type Patch = Partial<Pick<UserSettings, EditableSettingKey>>;

export function Settings({ onDisconnect }: { onDisconnect: () => void }) {
  return (
    <>
      <ScreenHeader title="Settings" />
      <Page>
        <Status />
        <Appearance />
        <Preferences />
        <Device onDisconnect={onDisconnect} />
      </Page>
    </>
  );
}

function Status() {
  const { data, at, error, loading, reload } = useApi('status');
  const now = Date.now();
  const job = (name: string) => {
    const j = data?.jobs[name];
    if (!j) return 'Not run yet';
    return j.ok ? `OK, ${fmtAgo(j.finishedAt, now)}` : `Problem ${fmtAgo(j.finishedAt, now)}: ${(j.errors[0] || '').slice(0, 120)}`;
  };
  return (
    <>
      <DataState error={error} at={at} loading={loading} onRetry={() => reload()} />
      {data && (
        <Group title="MailMind">
          <InfoRow label="Status" value={data.live ? 'Running' : data.dryRun ? 'Paused (dry run)' : 'Not scheduled'} />
          <InfoRow label="Mailbox" value={data.mailbox} />
          <InfoRow label="Reading new mail" value={job('processNewMail')} />
          <InfoRow label="Morning digest" value={job('dailyDigest')} />
          <InfoRow label="AI" value={data.aiModel.replace(/^gemini \/ /, '')} />
        </Group>
      )}
    </>
  );
}

const THEMES: { id: ThemePref; label: string }[] = [
  { id: 'lacquer', label: 'Lacquer (dark)' },
  { id: 'ivory', label: 'Ivory (light)' },
  { id: 'system', label: 'Match phone' },
];

function Appearance() {
  const [theme, setTheme] = useState<ThemePref>(getThemePref);
  const [sound, setSound] = useState(getSoundOn);
  return (
    <Group title="Appearance">
      <ChoiceRow
        label="Theme"
        options={THEMES}
        selected={[theme]}
        onToggle={(t) => {
          setTheme(t);
          applyTheme(t);
        }}
      />
      <Toggle
        label="Play a note when you approve an event"
        checked={sound}
        onChange={(v) => {
          setSound(v);
          setSoundOn(v);
        }}
      />
    </Group>
  );
}

const TABS: { id: GmailCategory; label: string }[] = [
  { id: 'CATEGORY_PROMOTIONS', label: 'Promotions' },
  { id: 'CATEGORY_SOCIAL', label: 'Social' },
  { id: 'CATEGORY_UPDATES', label: 'Updates' },
  { id: 'CATEGORY_FORUMS', label: 'Forums' },
];

const list = (v: string) =>
  v
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);

const TEXT_KEYS = ['readerNames', 'senderAllowlist', 'senderBlocklist', 'newsletterRescueKeywords', 'forwardedFrom', 'reminderMinutes'] as const;

function Preferences() {
  const { data, error, loading, at, reload } = useApi('getSettings');
  const call = useAction();
  const toast = useToast();
  const [draft, setDraft] = useState<UserSettings | null>(null);
  const [text, setText] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  function reset(s: UserSettings) {
    setDraft(s);
    setText(Object.fromEntries(TEXT_KEYS.map((k) => [k, (s[k] as (string | number)[]).join(k === 'newsletterRescueKeywords' || k === 'reminderMinutes' ? ', ' : '\n')])));
  }
  useEffect(() => {
    if (data && !draft) reset(data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  if (!draft || !data) return <DataState error={error} at={at} loading={loading} onRetry={() => reload()} />;

  const set = <K extends keyof UserSettings>(k: K, v: UserSettings[K]) => setDraft({ ...draft, [k]: v });
  const field = (k: (typeof TEXT_KEYS)[number]) => ({ value: text[k] ?? '', onChange: (v: string) => setText({ ...text, [k]: v }) });

  const next: UserSettings = {
    ...draft,
    readerNames: list(text.readerNames),
    senderAllowlist: list(text.senderAllowlist),
    senderBlocklist: list(text.senderBlocklist),
    newsletterRescueKeywords: list(text.newsletterRescueKeywords),
    forwardedFrom: list(text.forwardedFrom),
    reminderMinutes: list(text.reminderMinutes).map(Number).filter(Number.isFinite),
  };
  const patch: Patch = {};
  for (const k of EDITABLE_SETTINGS) if (JSON.stringify(next[k]) !== JSON.stringify(data[k])) (patch as Record<string, unknown>)[k] = next[k];
  const changed = Object.keys(patch).length > 0;

  async function save() {
    setSaving(true);
    try {
      const saved = await call('saveSettings', { patch });
      reset(saved);
      reload();
      toast('Settings saved');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Settings weren’t saved. Try again.', 'danger');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Group title="About you">
        <TextField label="Your names and roll number" hint="One per line. Shortlists without any of these never reach your calendar." multiline {...field('readerNames')} />
      </Group>

      <Group title="Calendar">
        <Slider label="Add automatically from" value={draft.autoAddConfidence} min={0.5} max={1} onChange={(v) => set('autoAddConfidence', v)} />
        <Slider label="Suggest from" hint="Anything less sure is ignored." value={Math.min(draft.suggestConfidence, draft.autoAddConfidence)} min={0.3} max={draft.autoAddConfidence} onChange={(v) => set('suggestConfidence', v)} />
        <Slider label="Events you’re not booked for, at most" hint="Open talks and optional sessions." value={draft.uncommittedMaxConfidence} min={0} max={1} onChange={(v) => set('uncommittedMaxConfidence', v)} />
        <TextField label="Reminders, minutes before" hint={`Now: ${draft.reminderMinutes.map(fmtMinutes).join(' and ') || 'none'}. Up to 5.`} inputMode="numeric" {...field('reminderMinutes')} />
        <Toggle label="Skip emails that carry a calendar invite" hint="They’re usually on your calendar already." checked={draft.skipCalendarInvites} onChange={(v) => set('skipCalendarInvites', v)} />
      </Group>

      <Group title="Which mail is read">
        <ChoiceRow
          label="Skip these Gmail tabs"
          options={TABS}
          selected={draft.skipCategories}
          onToggle={(id) => set('skipCategories', draft.skipCategories.includes(id) ? draft.skipCategories.filter((c) => c !== id) : [...draft.skipCategories, id])}
        />
        <Toggle label="Skip newsletters" hint="Unless the subject has a word from the list below." checked={draft.skipNewsletters} onChange={(v) => set('skipNewsletters', v)} />
        <TextField label="Always read when the subject mentions" hint="Comma-separated." multiline {...field('newsletterRescueKeywords')} />
        <TextField label="Always read mail from" hint="One address or domain per line." multiline {...field('senderAllowlist')} />
        <TextField label="Never read mail from" hint="One address or domain per line." multiline {...field('senderBlocklist')} />
      </Group>

      <Group title="Forwarded mail">
        <TextField label="Addresses that forward to this Gmail" hint="One per line." multiline rows={2} {...field('forwardedFrom')} />
        <TextField label="Gmail label for them" value={draft.forwardedLabel} onChange={(v) => set('forwardedLabel', v)} />
      </Group>

      {changed && (
        <StickyBar>
          <Button variant="primary" disabled={saving} onClick={save}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
          <Button disabled={saving} onClick={() => reset(data)}>
            Undo
          </Button>
        </StickyBar>
      )}
    </>
  );
}

function Device({ onDisconnect }: { onDisconnect: () => void }) {
  const { conn } = useSession();
  const install = useInstallPrompt();
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <Group title="This device">
        <InfoRow label="Connected to" value={`Web App …${conn.url.replace(/\/exec$/, '').slice(-8)}`} />
        {install && <ActionRow label="Install app" onClick={install} />}
        {isAndroid() && <ActionRow label="Connect home-screen widget" onClick={() => window.location.assign(widgetIntentUrl(conn))} />}
        <ActionRow label="Disconnect this device" danger onClick={() => setConfirm(true)} />
      </Group>
      <Stack top={6}>
        <Text kind="small">MailMind keeps your token and saved summaries only on this device.</Text>
      </Stack>
      <Sheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Disconnect this device?"
        footer={
          <>
            <Button variant="danger" onClick={onDisconnect}>
              Disconnect
            </Button>
            <Button onClick={() => setConfirm(false)}>Cancel</Button>
          </>
        }
      >
        <Text kind="muted">This removes the token and saved summaries from this device. Your mail and calendar aren’t touched.</Text>
      </Sheet>
    </>
  );
}
