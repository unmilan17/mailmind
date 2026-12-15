import { useCallback, useEffect, useState } from 'react';
import type { Connection } from '@mailmind/shared/client';
import { forgetConnection, loadConnection, saveConnection } from './connection';
import { getPrefs, onDisconnect, onPrefs, type Prefs } from './native';
import { Connect } from './Connect';
import { Widget } from './Widget';

export function App() {
  const [conn, setConn] = useState<Connection | null>(loadConnection);
  const [rejected, setRejected] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>({ pin: 'none', seeThrough: false });

  // Window preferences live in the Tauri shell (tray menu); mirror them here.
  useEffect(() => {
    void getPrefs().then(setPrefs);
    const off = onPrefs(setPrefs);
    // Tray menu: "Disconnect this PC" forgets the token and cached data.
    const off2 = onDisconnect(() => {
      forgetConnection();
      setConn(null);
    });
    return () => {
      void off.then((f) => f());
      void off2.then((f) => f());
    };
  }, []);
  useEffect(() => {
    document.documentElement.toggleAttribute('data-see-through', prefs.seeThrough);
  }, [prefs.seeThrough]);

  const onUnauthorized = useCallback(() => setRejected(true), []);

  if (!conn || rejected) {
    return (
      <Connect
        initialUrl={conn?.url ?? ''}
        reason={rejected ? 'MailMind refused the saved token. It was probably changed. Enter the new one.' : ''}
        onConnected={(c) => {
          if (conn && conn.url !== c.url) forgetConnection();
          saveConnection(c);
          setConn(c);
          setRejected(false);
        }}
      />
    );
  }
  return (
    <Widget
      conn={conn}
      prefs={prefs}
      onPrefs={setPrefs}
      onUnauthorized={onUnauthorized}
    />
  );
}
