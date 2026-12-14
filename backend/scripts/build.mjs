/**
 * Builds the Apps Script bundle: src/main.ts → dist/Code.js (+ appsscript.json).
 *
 * clasp 3 no longer compiles TypeScript, so esbuild bundles everything into one
 * file. Apps Script only sees *top-level* functions (for the Run menu and
 * triggers), so for every `export function` in main.ts we append a global stub
 * that calls into the bundle.
 */
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const entry = join(root, 'src', 'main.ts');
const outDir = join(root, 'dist');
const GLOBAL = 'MailMind';

const exported = [...readFileSync(entry, 'utf8').matchAll(/^export function (\w+)\s*\(/gm)].map((m) => m[1]);
if (!exported.length) throw new Error('No `export function` found in src/main.ts');

const stubs = exported
  .map((name) => `function ${name}() { return ${GLOBAL}.${name}.apply(this, arguments); }`)
  .join('\n');

mkdirSync(outDir, { recursive: true });
await build({
  entryPoints: [entry],
  bundle: true,
  format: 'iife',
  globalName: GLOBAL,
  target: 'es2019',
  platform: 'neutral',
  charset: 'utf8',
  legalComments: 'none',
  outfile: join(outDir, 'Code.js'),
  footer: { js: `\n// ---- Apps Script entry points (generated) ----\n${stubs}\n` },
  logLevel: 'warning',
});
copyFileSync(join(root, 'appsscript.json'), join(outDir, 'appsscript.json'));

console.log(`Built dist/Code.js with entry points: ${exported.join(', ')}`);
