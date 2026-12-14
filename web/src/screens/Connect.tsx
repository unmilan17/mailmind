/** First launch: connect this device. The token stays on this device. */
import { useState } from 'react';
import { ApiError, callApi, isPlausibleToken, isValidWebAppUrl, type Connection } from '@mailmind/shared/client';
import { Button, Card, Notice, Page, ScreenHeader, Stack, Text, TextField, Toggle } from '@mailmind/shared/ui';

export function Connect({ initial, fromLink, reason, onConnected }: { initial: Partial<Connection>; fromLink: boolean; reason?: string; onConnected: (conn: Connection, mailbox: string) => void }) {
  const [url, setUrl] = useState(initial.url ?? '');
  const [token, setToken] = useState(initial.token ?? '');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(reason ?? '');

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidWebAppUrl(url)) return setError('The Web App URL should look like https://script.google.com/macros/s/…/exec');
    if (!isPlausibleToken(token)) return setError('The token should be the 64 letters and digits from MM_API_TOKEN.');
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
    <>
      <ScreenHeader title={fromLink ? 'Connect this phone' : 'Connect to MailMind'} />
      <Page>
        <Stack top={4}>
          <Text kind="muted">
            {fromLink ? 'Your setup link filled this in. Check it is your own Web App, then connect.' : 'Enter your Web App URL and API token once. They stay on this device.'}
          </Text>
        </Stack>
        <form onSubmit={connect} noValidate>
          <Stack top={6}>
            <Card padded={false}>
              <TextField label="Web App URL" hint="Apps Script → Deploy → Manage deployments." type="url" inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://script.google.com/macros/s/…/exec" value={url} onChange={setUrl} />
              <TextField label="API token" hint="Script Properties → MM_API_TOKEN." type={show ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={token} onChange={setToken} />
              <Toggle label="Show token" checked={show} onChange={setShow} />
            </Card>
          </Stack>
          {error && <Notice>{error}</Notice>}
          <Stack top={6}>
            <Button variant="primary" type="submit" block disabled={busy || !url || !token}>
              {busy ? 'Connecting…' : 'Connect'}
            </Button>
          </Stack>
        </form>
        <Stack top={6}>
          <Text kind="small">Faster: on your PC run “npm run api -- link” and scan the code with this phone’s camera.</Text>
        </Stack>
      </Page>
    </>
  );
}
