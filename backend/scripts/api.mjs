/**
 * Calls your deployed MailMind API from the command line (for testing).
 *
 *   npm run api -- status
 *   npm run api -- today
 *   npm run api -- widget
 *   npm run api -- summary today|last24h|last7d
 *   npm run api -- summary 2026-12-01 2026-12-07
 *   npm run api -- events 14
 *   npm run api -- suggestions
 *   npm run api -- status --wrong-token     (should answer "unauthorized")
 *   npm run api -- link                     (QR code that connects your phone app)
 *
 * Reads the URL and token from backend/.api.local.json (git-ignored):
 *   { "url": "https://script.google.com/macros/s/…/exec", "token": "…" }
 * Optional: "appUrl" (where the phone app is hosted), default below.
 */
import { readFileSync } from 'node:fs';
import { encodeSetupFragment } from '../../shared/src/client.ts';

const DEFAULT_APP_URL = 'https://unmilan17.github.io/mailmind/';

// MAILMIND_API_CONFIG lets tests point at another file.
const cfgUrl = process.env.MAILMIND_API_CONFIG || new URL('../.api.local.json', import.meta.url);
let cfg;
try {
  // Notepad may save a byte-order mark; JSON.parse doesn't accept it.
  cfg = JSON.parse(readFileSync(cfgUrl, 'utf8').replace(/^\uFEFF/, ''));
  if (!cfg.url || !cfg.token) throw new Error('missing "url" or "token"');
} catch (err) {
  console.error(`Couldn't read backend/.api.local.json (${err.message}). See docs/SETUP.md step 3.5.`);
  process.exit(1);
}

if (process.argv[2] === 'link') {
  // The connection travels in the #fragment, which browsers never send to a server.
  const link = `${(cfg.appUrl || DEFAULT_APP_URL).replace(/\/?$/, '/')}#${encodeSetupFragment(cfg)}`;
  const { default: qr } = await import('qrcode-terminal');
  console.log('\nScan this with your phone camera. It opens MailMind already filled in.');
  console.log('It contains your secret token: don\'t screenshot it or show it to anyone.\n');
  qr.generate(link, { small: true });
  console.log(process.argv.includes('--show-link') ? `\n${link}\n` : '\n(Add --show-link to print it as text instead.)\n');
  process.exit(0);
}

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const [action = 'status', a1, a2] = args;
const body = { token: process.argv.includes('--wrong-token') ? 'wrong-token' : cfg.token, action };

if (action === 'summary') {
  body.range = a1 && a2 ? { kind: 'custom', from: a1, to: a2 } : { kind: a1 || 'last24h' };
}
if (action === 'events' && a1) body.days = Number(a1);

// text/plain avoids a CORS preflight; Apps Script answers with a redirect, which fetch follows.
const res = await fetch(cfg.url, {
  method: 'POST',
  headers: { 'Content-Type': 'text/plain;charset=utf-8' },
  body: JSON.stringify(body),
  redirect: 'follow',
});
const text = await res.text();
try {
  console.log(JSON.stringify(JSON.parse(text), null, 2));
} catch {
  console.error(`HTTP ${res.status}, not JSON. Is the URL the Web App "/exec" URL? First 300 chars:\n${text.slice(0, 300)}`);
  process.exit(1);
}
