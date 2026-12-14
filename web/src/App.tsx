import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { CalendarDays, CalendarPlus, ListTree, Settings2 } from 'lucide-react';
import type { Connection } from '@mailmind/shared/client';
import { Notice, Page, TabBar, ToastProvider, useToast, type Tab } from '@mailmind/shared/ui';
import { SessionContext, useApi } from './lib/api';
import { clearCache, clearDevice, loadConnection, saveConnection, takeSetupLink } from './lib/storage';
import { Connect } from './screens/Connect';
import { Today } from './screens/Today';
import { Summarize } from './screens/Summarize';
import { Suggested } from './screens/Suggested';
import { Settings } from './screens/Settings';
import { DesignPreview } from './screens/DesignPreview';

type Route = 'today' | 'summarize' | 'suggested' | 'settings';
const ROUTES: Route[] = ['today', 'summarize', 'suggested', 'settings'];
/** Links from the previous version of the app. */
const OLD: Record<string, Route> = { mail: 'summarize', events: 'today', suggestions: 'suggested' };

function readRoute(): Route {
  const r = location.hash.replace(/^#\/?/, '');
  return ROUTES.includes(r as Route) ? (r as Route) : OLD[r] ?? 'today';
}

// Read a setup link once, before anything else touches the URL.
const setupLink = takeSetupLink();

export function App() {
  return (
    <ToastProvider>
      <Root />
    </ToastProvider>
  );
}

function Root() {
  // The component gallery needs no connection.
  if (location.hash === '#/design-preview') return <DesignPreview />;
  return <Connected />;
}

function Connected() {
  const [conn, setConn] = useState<Connection | null>(() => loadConnection());
  const [pendingLink, setPendingLink] = useState<Connection | null>(setupLink);
  const [rejected, setRejected] = useState(false);
  const toast = useToast();

  const onUnauthorized = useCallback(() => setRejected(true), []);
  const session = useMemo(() => (conn ? { conn, onUnauthorized } : null), [conn, onUnauthorized]);

  function connected(next: Connection, mailbox: string) {
    if (!conn || conn.url !== next.url) clearCache();
    saveConnection(next);
    setConn(next);
    setPendingLink(null);
    setRejected(false);
    toast(`Connected to ${mailbox}`);
    location.hash = '#/today';
  }

  if (pendingLink || !conn || rejected) {
    return (
      <Connect
        initial={pendingLink ?? { url: conn?.url ?? '' }}
        fromLink={!!pendingLink}
        reason={rejected ? 'MailMind refused the saved token. It was probably changed (rotateApiToken). Enter the new one.' : undefined}
        onConnected={connected}
      />
    );
  }

  return (
    <SessionContext.Provider value={session}>
      <Shell
        onDisconnect={() => {
          clearDevice();
          setConn(null);
        }}
      />
    </SessionContext.Provider>
  );
}

function Shell({ onDisconnect }: { onDisconnect: () => void }) {
  const [route, setRoute] = useState<Route>(readRoute);
  // One source for suggestions: the tab count and the Suggested screen share it.
  const suggestions = useApi('suggestions');
  const pending = suggestions.data?.length ?? 0;

  useEffect(() => {
    const on = () => {
      setRoute(readRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const screen: Record<Route, ReactNode> = {
    today: <Today suggestions={pending} />,
    summarize: <Summarize />,
    suggested: <Suggested state={suggestions} />,
    settings: <Settings onDisconnect={onDisconnect} />,
  };

  const tabs: Tab[] = [
    { id: 'today', label: 'Today', icon: CalendarDays, href: '#/today' },
    { id: 'summarize', label: 'Summarize', icon: ListTree, href: '#/summarize' },
    { id: 'suggested', label: 'Suggested', icon: CalendarPlus, href: '#/suggested', count: pending },
    { id: 'settings', label: 'Settings', icon: Settings2, href: '#/settings' },
  ];

  return (
    <>
      <UpdateBar />
      <main>{screen[route]}</main>
      <TabBar tabs={tabs} active={route} />
    </>
  );
}

/** Offers to reload when a new version of the app has been downloaded. */
function UpdateBar() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  if (!needRefresh) return null;
  return (
    <Page flush>
      <Notice action={{ label: 'Reload', onClick: () => void updateServiceWorker(true) }}>A new version of MailMind is ready.</Notice>
    </Page>
  );
}
