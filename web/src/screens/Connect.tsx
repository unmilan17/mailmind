/**
 * First launch: connect this device to your MailMind backend. The token is
 * typed (or brought by a setup link) here and stored only on this device.
 */
import { useState } from 'react';
import { ApiError, callApi, isPlausibleToken, isValidWebAppUrl, type Connection } from '@mailmind/shared/client';
import { Button } from '../components/ui';

export function Connect({
  initial,
  fromLink,
  reason,
  onConnected,
}: {
  initial: Partial<Connection>;
  fromLink: boolean;
  reason?: string;
  onConnected: (conn: Connection, mailbox: string) => void;
}) {
  const [url, setUrl] = useState(initial.url ?? '');
  const [token, setToken] = useState(initial.token ?? '');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(reason ?? '');

  const urlOk = isValidWebAppUrl(url);
  const tokenOk = isPlausibleToken(token);

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    if (!urlOk) return setError('The Web App URL should look like https://script.google.com/macros/s/…/exec');
    if (!tokenOk) return setError('The token should be the 64 letters and digits from MM_API_TOKEN.');
    setBusy(true);
    setError('');
    const conn = { url: url.trim(), token: token.trim() };
    try {
      const status = await callApi(conn, 'status', {}, { timeoutMs: 45_000 });
      onConnected(conn, status.mailbox);
    } catch (err) {
      const e2 = err as ApiError;
      setError(e2.code === 'unauthorized' ? 'MailMind refused this token. Copy MM_API_TOKEN again from Script Properties.' : e2.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col px-6 pt-[max(3rem,env(safe-area-inset-top))] pb-10">
      <img src={`${import.meta.env.BASE_URL}pwa-192x192.png`} alt="" className="size-16 rounded-2xl" />
      <h1 className="mt-6 font-display text-[2.4rem] leading-[1.05] font-semibold tracking-[-0.02em] text-ink">
        {fromLink ? 'Connect this phone' : 'Connect to MailMind'}
      </h1>
      <p className="mt-3 max-w-[34ch] text-muted">
        {fromLink
          ? 'Your setup link filled this in. Check the address is your own Web App, then connect.'
          : 'Enter your Web App URL and API token once. They stay on this device.'}
      </p>

      <form onSubmit={connect} className="mt-8 flex flex-col gap-5" noValidate>
        <label className="flex flex-col gap-1.5">
          <span className="font-semibold text-text">Web App URL</span>
          <input
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://script.google.com/macros/s/…/exec"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="rounded-lg border border-line bg-card px-3 py-3 text-[0.95rem] text-text outline-none focus:border-ink"
          />
          <span className="text-sm text-muted">Apps Script → Deploy → Manage deployments.</span>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="font-semibold text-text">API token</span>
          <div className="flex gap-2">
            <input
              type={show ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-line bg-card px-3 py-3 font-[ui-monospace,monospace] text-[0.95rem] text-text outline-none focus:border-ink"
            />
            <Button kind="secondary" onClick={() => setShow((s) => !s)} aria-pressed={show}>
              {show ? 'Hide' : 'Show'}
            </Button>
          </div>
          <span className="text-sm text-muted">Apps Script → Project Settings → Script Properties → MM_API_TOKEN.</span>
        </label>

        {error && (
          <p role="alert" className="rounded-lg border border-alert/40 px-4 py-3 text-sm font-semibold text-alert">
            {error}
          </p>
        )}

        <Button type="submit" disabled={busy || !url || !token} className="mt-2 w-full">
          {busy ? 'Connecting…' : 'Connect'}
        </Button>
      </form>

      <p className="mt-auto pt-10 text-sm text-muted">
        Faster: on your PC run <code className="rounded bg-card px-1">npm run api -- link</code> and scan the code with
        this phone’s camera.
      </p>
    </main>
  );
}
