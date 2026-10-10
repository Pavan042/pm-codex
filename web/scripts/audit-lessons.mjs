/**
 * Lesson layout audit from the command line, in headless Chrome.
 *
 *   npm run audit:lessons                 (dev server on http://localhost:3000)
 *   npm run audit:lessons -- http://localhost:3001
 *
 * Opens /cms/audit in headless Chrome, presses its button, waits for every
 * published lesson to be walked at desktop and phone sizes, prints the
 * problems, and exits 1 if there are any. The checks themselves live in
 * src/components/cms/lesson-audit.tsx, so the CMS button and this command can
 * never disagree.
 *
 * No dependencies: Chrome's DevTools protocol over Node's built-in WebSocket.
 * Set CHROME_PATH if Chrome is not in the usual place.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const PORT = 9333;
const TIMEOUT_MS = 20 * 60 * 1000;

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const chromePath = CANDIDATES.find((p) => existsSync(p));
if (!chromePath) {
  console.error('Chrome not found. Set CHROME_PATH to its executable.');
  process.exit(2);
}

const profile = mkdtempSync(join(tmpdir(), 'codex-audit-'));
const chrome = spawn(chromePath, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  '--window-size=1920,1080',
  '--no-first-run',
  '--no-default-browser-check',
  // The audit runs lessons in off-screen frames and times every frame;
  // background throttling would slow it to a crawl and skew the timing.
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanup = () => { try { chrome.kill(); } catch {} try { rmSync(profile, { recursive: true, force: true }); } catch {} };
process.on('exit', cleanup);

async function pageSocket() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('Chrome did not start its DevTools endpoint.');
}

const ws = new WebSocket(await pageSocket());
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise((r) => {
  const id = ++seq;
  pending.set(id, r);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.text);
  return res.result?.result?.value;
};

await send('Page.enable');
await send('Page.navigate', { url: `${BASE}/cms/audit` });
let ready = false;
for (let i = 0; i < 150 && !ready; i++) {
  await sleep(400);
  ready = await evaluate(`!!Array.from(document.querySelectorAll('button')).find(b => /Check all/.test(b.textContent) && !b.disabled)`).catch(() => false);
}
if (!ready) { console.error(`Could not open ${BASE}/cms/audit (is the dev server running?)`); process.exit(2); }

console.log(`Auditing every published lesson at ${BASE} (desktop + phone)…`);
await evaluate(`Array.from(document.querySelectorAll('button')).find(b => /Check all/.test(b.textContent)).click()`);

const started = Date.now();
let results = null;
let last = '';
while (!results && Date.now() - started < TIMEOUT_MS) {
  await sleep(3000);
  const progress = await evaluate(`document.querySelector('main button')?.nextElementSibling?.textContent || ''`).catch(() => '');
  if (progress && progress !== last) { process.stdout.write(`  ${progress}\n`); last = progress; }
  results = await evaluate('window.__lessonAudit || null').catch(() => null);
}
if (!results) { console.error('Timed out.'); process.exit(2); }

const bad = results.filter((r) => r.issues.length);
for (const size of [...new Set(results.map((r) => r.size))]) {
  const heights = [...new Set(results.filter((r) => r.size === size).flatMap((r) => r.heights.split(' / ').filter(Boolean)))];
  console.log(`${size}: character height ${heights.join(' / ')} px${heights.length > 1 ? '  <-- NOT consistent' : ''}`);
}
for (const r of bad) {
  console.log(`\n${r.title} (${r.size})  ${BASE}${r.path}`);
  for (const i of r.issues) console.log(`  - ${i}`);
}
console.log(bad.length ? `\n${bad.length} of ${results.length} lesson walks have problems.` : `\nAll clear: ${results.length} lesson walks, no problems.`);
ws.close();
process.exit(bad.length ? 1 : 0);
