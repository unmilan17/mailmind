/** First launch: paste the setup link (or the URL and token). Stays on this PC. */
import { useState } from 'react';
import { X } from 'lucide-react';
import { ApiError, callApi, isPlausibleToken, isValidWebAppUrl, type Connection } from '@mailmind/shared/client';
import { Button, Card, IconButton, Notice, Page, ScreenHeader, Stack, Text, TextField, WidgetFrame, WidgetFooter } from '@mailmind/shared/ui';
import { parseFirstBox } from './connection';
import { dragWidget, hideWidget } from './native';

export function Connect({ initialUrl, reason, onConnected }: { initialUrl: string; reason: string; onConnected: (c: Connection) => void }) {
  const [first, setFirst] = useState(initialUrl);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(reason);

  const parsed = parseFirstBox(first);
  const fromLink = 'conn' in parsed;

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    const conn = 'conn' in parsed ? parsed.conn : { url: parsed.url, token: token.trim() };
    if (!isValidWebAppUrl(conn.url)) return setError('Paste the setup link, or a Web App URL ending in /exec.');
    if (!isPlausibleToken(conn.token)) return setError('The token should be the 64 letters and digits from MM_API_TOKEN.');
    setBusy(true);
    setError('');
    try {
      await callApi(conn, 'status', {}, { timeoutMs: 45_000 });
      onConnected(conn);
    } catch (err) {
      const e2 = err as ApiError;
      setError(e2.code === 'unauthorized' ? 'MailMind refused this token.' : e2.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <WidgetFrame>
      <ScreenHeader compact title="Connect" subtitle="Once, on this PC" onDrag={dragWidget} trailing={<IconButton icon={X} label="Hide to tray" onClick={hideWidget} />} />
      <Page widget>
        <form id="connect" onSubmit={connect} noValidate>
          <Stack gap={2} top={2}>
            <Text kind="muted">On your PC run “npm run api -- link --show-link” and paste the link here.</Text>
            <Card padded={false}>
              <TextField label="Setup link or Web App URL" autoComplete="off" spellCheck={false} value={first} onChange={setFirst} hint={fromLink ? 'Setup link recognised.' : undefined} />
              {!fromLink && <TextField label="API token" type="password" autoComplete="off" spellCheck={false} value={token} onChange={setToken} />}
            </Card>
          </Stack>
          {error && <Notice>{error}</Notice>}
        </form>
      </Page>
      <WidgetFooter>
        <Text kind="small">Kept only on this PC.</Text>
        <Button variant="primary" type="submit" form="connect" disabled={busy || !first}>
          {busy ? 'Connecting…' : 'Connect'}
        </Button>
      </WidgetFooter>
    </WidgetFrame>
  );
}
