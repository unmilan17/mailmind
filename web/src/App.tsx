import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import type { Connection } from '@mailmind/shared/client';
import { SessionContext } from './lib/api';
import { clearCache, clearDevice, loadConnection, saveConnection, takeSetupLink } from './lib/storage';
import { ToastProvider, useToast } from './components/ui';
import { Connect } from './screens/Connect';
import { Today } from './screens/Today';
import { Mail } from './screens/Mail';
import { Events } from './screens/Events';
import { Suggestions } from './screens/Suggestions';
import { Settings } from './screens/Settings';

type Route = 'today' | 'mail' | 'events' | 'suggestions' | 'settings';
const ROUTES: Route[] = ['today', 'mail', 'events', 'suggestions', 'settings'];

function readRoute(): Route {
  const r = location.hash.replace(/^#\/?/, '') as Route;
  return ROUTES.includes(r) ? r : 'today';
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
  useEffect(() => {
    const on = () => {
      setRoute(readRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const screen: Record<Route, ReactNode> = {
    today: <Today />,
    mail: <Mail />,
    events: <Events />,
    suggestions: <Suggestions />,
    settings: <Settings onDisconnect={onDisconnect} />,
  };

  return (
    <div className="mx-auto min-h-dvh max-w-2xl pb-[calc(5rem+env(safe-area-inset-bottom))]">
      <UpdateBar />
      <main>{screen[route]}</main>
      <TabBar route={route} />
    </div>
  );
}

const TABS: { route: Route; label: string; icon: ReactNode }[] = [
  { route: 'today', label: 'Today', icon: <path d="M4 10h16M8 3v4M16 3v4M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z" /> },
  { route: 'mail', label: 'Mail', icon: <path d="M4 6h16v12H4zM4 7l8 6 8-6" /> },
  { route: 'events', label: 'Events', icon: <path d="M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z" /> },
  { route: 'settings', label: 'Settings', icon: <path d="M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4" /> },
];

function TabBar({ route }: { route: Route }) {
  const active = route === 'suggestions' ? 'events' : route;
  return (
    <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-2xl grid-cols-4">
        {TABS.map((t) => {
          const on = t.route === active;
          return (
            <li key={t.route}>
              <a
                href={`#/${t.route}`}
                aria-current={on ? 'page' : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-[0.8rem] font-semibold ${on ? 'text-ink' : 'text-muted'}`}
              >
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={on ? 2.2 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {t.icon}
                </svg>
                {t.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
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
    <div className="flex items-center justify-between gap-3 bg-ink px-5 py-3 text-paper">
      <span className="text-sm">A new version of MailMind is ready.</span>
      <button type="button" className="min-h-10 rounded-full bg-paper px-4 text-sm font-semibold text-ink" onClick={() => updateServiceWorker(true)}>
        Reload
      </button>
    </div>
  );
}
