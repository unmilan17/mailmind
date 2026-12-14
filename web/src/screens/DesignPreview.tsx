/**
 * #/design-preview: every shared component in both themes, with messy data
 * (long subjects, 40 emails, empty lists). Needs no connection.
 */
import { useState } from 'react';
import { CalendarDays, CalendarPlus, ListTree, RefreshCw, Settings2, Trash2, Check } from 'lucide-react';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  Group,
  IconButton,
  KeyboardSelector,
  ListRow,
  ListSection,
  Loader,
  ScreenHeader,
  Sheet,
  Spinner,
  TabBar,
  TextField,
  ToastProvider,
  Toggle,
  useToast,
} from '@mailmind/shared/ui';
import { THEMES, type ThemeName } from '@mailmind/shared/theme/tokens';

const NEEDS_ACTION = [
  { id: '1', from: 'Student Placement Coordinator', gist: 'Fill both TCS Research & Innovation forms by end of day today, otherwise your application will not be considered', time: '14:03' },
  { id: '2', from: 'Counselling Services IIT', gist: 'Submit contributions to the UDAAN 6.0 magazine by 25 Dec', time: '13:03' },
  { id: '3', from: 'TPCODL', gist: 'Pay ₹1,240 electricity bill by 20 Dec', time: '11:03' },
  { id: '4', from: 'Prof. A. Sharma', gist: 'Reply with your project slot preference', time: '09:12' },
  { id: '5', from: 'Hostel Office', gist: 'Confirm room retention for next semester', time: '08:40' },
  { id: '6', from: 'Library', gist: 'Return 2 overdue books', time: 'Sun' },
  { id: '7', from: 'IRCTC', gist: 'Complete passenger details for waitlisted ticket', time: 'Sat' },
];
const EVENTS = [
  { id: 'e1', time: '11:00', title: 'Interview with Acme (Round 2)', gist: 'Google Meet', over: true },
  { id: 'e2', time: '07:45', title: 'Flight 6E 2341 GAU → CCU, then connecting flight CCU → BBI on the same booking', gist: 'Thu 17 Dec, Guwahati Airport' },
  { id: 'e3', time: 'All day', title: 'Electricity bill due ₹1,240', gist: 'Sun 20 Dec' },
];
const OTHER_GROUPS = [
  { name: 'Work', count: 40 },
  { name: 'Finance', count: 3 },
  { name: 'Other', count: 12 },
];
const RANGES = [
  { id: 'today', label: 'Today' },
  { id: '24h', label: '24h' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30d' },
  { id: 'custom', label: 'Custom', black: true },
] as const;

export function DesignPreview() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <ThemeColumn theme="lacquer" />
      <ThemeColumn theme="ivory" />
    </div>
  );
}

function ThemeColumn({ theme }: { theme: ThemeName }) {
  return (
    <div data-theme={theme} data-preview={theme} className="min-w-0 bg-bg pb-10 text-text">
      <ToastProvider>
        <Gallery theme={theme} />
      </ToastProvider>
    </div>
  );
}

function Gallery({ theme }: { theme: ThemeName }) {
  const [range, setRange] = useState<(typeof RANGES)[number]['id']>('7d');
  const [sheet, setSheet] = useState(false);
  const [sound, setSound] = useState(false);
  const [names, setNames] = useState('Your Full Name\nROLLNO123');
  const toast = useToast();
  const t = THEMES[theme];

  return (
    <div className="mx-auto max-w-xl">
      <ScreenHeader title="Today’s Overture" subtitle={`${theme === 'lacquer' ? 'Lacquer' : 'Ivory'} theme · Monday 14 December`} trailing={<IconButton icon={RefreshCw} label="Refresh" />} />

      <div className="px-5">
        <Label>Colour tokens</Label>
        <div className="grid grid-cols-4 gap-2">
          {(['bg', 'surface', 'surfaceRaised', 'text', 'textMuted', 'accent', 'danger', 'success'] as const).map((k) => (
            <div key={k} className="text-small text-text-muted">
              <div className="h-10 rounded-button border border-divider" style={{ background: t[k] }} />
              <div className="mt-1 truncate">{k}</div>
            </div>
          ))}
        </div>

        <Label>Type scale</Label>
        <p className="font-display text-title font-semibold">Today’s Overture 32</p>
        <p className="text-heading font-semibold">Sheet title 22</p>
        <p className="text-lead font-semibold">Section 17</p>
        <p className="text-body">Body 15: one-line gists and settings. 09:45 · 1,240</p>
        <p className="text-small text-text-muted">Small 13: times, counts, hints</p>

        <Label>Digest card</Label>
        <Card>
          <p className="text-lead text-text">
            Fill both TCS R&amp;I forms by tonight and pay the ₹1,240 electricity bill before 20 Dec. UDAAN 6.0 contributions close on 25 Dec.
          </p>
          <p className="mt-2 text-small text-text-muted">From 18 emails, made at 08:04</p>
        </Card>

        <Label>Buttons</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={() => toast('Added to calendar')}>
            Approve
          </Button>
          <Button>Dismiss</Button>
          <Button variant="danger" icon={Trash2}>
            Disconnect
          </Button>
          <IconButton icon={RefreshCw} label="Refresh" />
          <Button variant="primary" disabled>
            Summarize
          </Button>
        </div>

        <Label>Chips (max one per row)</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Chip>Interview</Chip>
          <Chip tone="success">Added</Chip>
          <Chip tone="danger">Overdue</Chip>
          <Chip selected onClick={() => {}}>
            Promotions
          </Chip>
          <Chip onClick={() => {}}>Social</Chip>
        </div>

        <Label>Keyboard time selector (Summarize only)</Label>
        <KeyboardSelector label="Time window" options={[...RANGES]} value={range} onChange={setRange} />
        <div className="mt-4">
          <Button variant="primary" block>
            Summarize
          </Button>
        </div>

        <ListSection
          title="Needs action"
          dot
          items={NEEDS_ACTION}
          render={(m) => <ListRow key={m.id} needsAction title={m.from} gist={m.gist} time={m.time} onOpen={() => setSheet(true)} />}
        />
        <ListSection
          title="Upcoming events"
          items={EVENTS}
          render={(e) => <ListRow key={e.id} lead={e.time} title={e.title} gist={e.gist} muted={e.over} badge={e.over ? <Chip>Over</Chip> : undefined} onOpen={() => setSheet(true)} />}
        />
        <ListSection
          title="Everything else"
          collapsible
          defaultOpen={false}
          items={OTHER_GROUPS}
          render={(g) => <ListRow key={g.name} title={g.name} time={`${g.count}`} onOpen={() => {}} />}
        />
        <ListSection title="Suggested" items={[] as string[]} render={() => null} empty={<EmptyState message="Nothing needs you today." action={{ label: 'Summarize last 7 days', onClick: () => {} }} />} />

        <Label>Loading</Label>
        <Loader />
        <div className="flex items-center gap-2 text-small text-text-muted">
          <Spinner /> Widget spinner
        </div>

        <Label>Settings (grouped plain list)</Label>
        <Group title="Sound">
          <Toggle label="Play a note when an event is approved" checked={sound} onChange={setSound} />
          <Toggle label="Skip newsletters" hint="Unless the subject mentions placement, shortlist…" checked onChange={() => {}} />
        </Group>
        <Group title="About you">
          <TextField label="Your names and roll number" hint="One per line." multiline value={names} onChange={setNames} />
        </Group>

        <Label>Sheet</Label>
        <Button onClick={() => setSheet(true)}>Open detail sheet</Button>
      </div>

      <Label className="px-5">Tab bar</Label>
      <div className="relative h-20 [transform:translateZ(0)]">
        <TabBar
          active="today"
          tabs={[
            { id: 'today', label: 'Today', icon: CalendarDays, href: '#/design-preview' },
            { id: 'summarize', label: 'Summarize', icon: ListTree, href: '#/design-preview' },
            { id: 'suggested', label: 'Suggested', icon: CalendarPlus, href: '#/design-preview', count: 2 },
            { id: 'settings', label: 'Settings', icon: Settings2, href: '#/design-preview' },
          ]}
        />
      </div>

      <Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        title="SICSEM drive interview"
        footer={
          <>
            <Button variant="primary" icon={Check} onClick={() => setSheet(false)}>
              Approve
            </Button>
            <Button onClick={() => setSheet(false)}>Dismiss</Button>
          </>
        }
      >
        <p className="text-body text-text">Tomorrow, 09:45–10:45</p>
        <p className="mt-2 text-body text-text-muted">Interview schedule for shortlisted students. Your name was not found in the list.</p>
        <p className="mt-2 text-small text-text-muted">From “SICSEM | Final shortlist and interview schedule”. 60% sure.</p>
      </Sheet>
    </div>
  );
}

function Label({ children, className = '' }: { children: string; className?: string }) {
  return <h3 className={`mt-8 mb-3 text-small font-semibold text-text-muted ${className}`}>{children}</h3>;
}
