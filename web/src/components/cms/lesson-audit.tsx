'use client';

/**
 * The lesson layout audit: every published lesson, every frame, two screens.
 *
 * WHY THIS EXISTS. The player places people and speech by measuring the page,
 * so whether a frame looks right depends on its text, its cast and the screen.
 * Checking that by eye across 26 lessons took hours and still missed things.
 * This runs the real player in hidden frames, walks each lesson end to end
 * (answering the decision so the rest unlocks), and checks on every frame:
 *
 *   - every character is the same height (per screen size)
 *   - no speech bubble covers a face, another bubble, the narration, the top
 *     bar, the side sheet, the data card or the arrows, or leaves the screen
 *   - replies never sit above the line they answer
 *   - narration never covers a face, the data card or the arrows
 *   - no image failed to load
 *
 * Run it after adding or editing lessons, scenes or player code. A clean run
 * is the bar for shipping a lesson. It uses the reader's saved-progress keys
 * and clears them afterwards; a lesson you are part-way through in this
 * browser will start again from the beginning.
 */
import { useState } from 'react';

type Size = { name: string; w: number; h: number };
type Result = { size: string; path: string; title: string; frames: number; heights: string; issues: string[] };

const SIZES: Size[] = [
  { name: 'Desktop', w: 1860, h: 730 },
  { name: 'Phone', w: 375, h: 812 },
];
/** Lessons walked at once per size. More is faster until the machine stalls. */
const WORKERS = 3;
/** Long enough for a frame's entrance animations (~760ms) to finish. */
const FRAME_MS = 950;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hit = (a: DOMRect | Box, b: DOMRect | Box, pad = 2) =>
  a.left < b.right - pad && a.right > b.left + pad && a.top < b.bottom - pad && a.bottom > b.top + pad;
type Box = { left: number; right: number; top: number; bottom: number };

async function walk(path: string, title: string, size: Size, slot: number, host: HTMLElement): Promise<Result> {
  const id = /\/lessons\/(\d+)/.exec(path)?.[1];
  try { if (id) localStorage.removeItem(`codex:lesson:${id}`); } catch { /* storage blocked */ }
  const f = document.createElement('iframe');
  f.style.cssText = `position:absolute;left:${slot * (size.w + 20)}px;top:0;width:${size.w}px;height:${size.h}px;border:0`;
  f.src = path;
  host.appendChild(f);
  await new Promise((r) => { f.onload = r; });
  await sleep(1500);

  const w = f.contentWindow!;
  const d = f.contentDocument!;
  const issues: string[] = [];
  const heights = new Set<number>();
  let frames = 0;
  const R = (el: Element) => el.getBoundingClientRect();

  for (let k = 0; k < 24; k++) {
    await sleep(FRAME_MS);
    const stage = d.querySelector('.cx-stage');
    if (!stage) { issues.push('the player did not load'); break; }
    const S = R(stage);
    const at = `frame ${k + 1}`;
    const type = (stage as HTMLElement).dataset.frame;

    d.querySelectorAll('img').forEach((i) => {
      if (i.complete && i.naturalWidth === 0) issues.push(`${at}: an image failed to load`);
    });
    const figs = Array.from(d.querySelectorAll('.cx-cast img'));
    figs.forEach((i) => heights.add(Math.round(R(i).height)));
    const faces: Box[] = figs.map((i) => {
      const r = R(i);
      return { left: r.left + r.width * 0.25, right: r.right - r.width * 0.25, top: r.top + r.height * 0.1, bottom: r.top + r.height * 0.28 };
    });

    const lines = Array.from(d.querySelectorAll<HTMLElement>('.cx-cast-bubble'))
      .sort((a, b) => Number(a.dataset.order) - Number(b.dataset.order))
      .map(R);
    const blockers: [string, DOMRect][] = [
      ['the narration', '.cx-bubble'], ['the top bar', '.cx-top'], ['the act line', '.cx-where'],
      ['the side sheet', '.cx-sheet'], ['the data card', '.cx-device'], ['the arrows', '.cx-nav'],
    ].flatMap(([name, sel]) => Array.from(d.querySelectorAll(sel)).map((e) => [name, R(e)] as [string, DOMRect]));

    lines.forEach((b, i) => {
      if (b.left < S.left - 1 || b.right > S.right + 1 || b.top < S.top - 1 || b.bottom > S.bottom + 1) issues.push(`${at}: speech runs off the screen`);
      if (i > 0 && b.top < lines[i - 1].top - 4 && b.left < lines[i - 1].right && b.right > lines[i - 1].left) issues.push(`${at}: a reply sits above the line it answers`);
      lines.forEach((c, j) => { if (j > i && hit(b, c)) issues.push(`${at}: two speech bubbles overlap`); });
      blockers.forEach(([name, r]) => { if (hit(b, r)) issues.push(`${at}: speech covers ${name}`); });
      faces.forEach((fc) => { if (hit(b, fc, 4)) issues.push(`${at}: speech covers a face`); });
    });

    const note = d.querySelector('.cx-bubble');
    if (note) {
      const n = R(note);
      faces.forEach((fc) => { if (hit(n, fc, 4)) issues.push(`${at}: narration covers a face`); });
      const card = d.querySelector('.cx-device');
      if (card && hit(n, R(card))) issues.push(`${at}: narration covers the data card`);
      const nav = d.querySelector('.cx-nav');
      if (nav && hit(n, R(nav))) issues.push(`${at}: narration covers the arrows`);
    }
    const sheet = d.querySelector('.cx-sheet');
    if (sheet) {
      const s = R(sheet);
      if (s.top < S.top + 50 || s.bottom > S.bottom - 70) issues.push(`${at}: the side sheet crowds the top bar or arrows`);
    }

    frames++;
    if (type === 'complete') break;
    if (d.querySelector('.cx-option') && !d.querySelector('.cx-verdict')) {
      d.querySelector<HTMLElement>('.cx-option')?.click();
      await sleep(150);
      d.querySelector<HTMLElement>('.cx-decision-foot .cx-cta')?.click();
      await sleep(400);
    }
    w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight' }));
  }

  try { if (id) w.localStorage.removeItem(`codex:lesson:${id}`); } catch { /* storage blocked */ }
  f.remove();
  return { size: size.name, path, title, frames, heights: [...heights].join(' / '), issues: [...new Set(issues)] };
}

export function LessonAudit({ lessons }: { lessons: { path: string; title: string }[] }) {
  const [results, setResults] = useState<Result[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState('');
  const [host, setHost] = useState<HTMLDivElement | null>(null);

  const run = async () => {
    if (!host) return;
    setRunning(true);
    setResults([]);
    const started = Date.now();
    const all: Result[] = [];
    for (const size of SIZES) {
      const queue = [...lessons];
      let done = 0;
      await Promise.all(Array.from({ length: WORKERS }, async (_, slot) => {
        for (let l = queue.shift(); l; l = queue.shift()) {
          const r = await walk(l.path, l.title, size, slot, host);
          done++;
          setProgress(`${size.name}: ${done} of ${lessons.length}`);
          all.push(r);
          setResults((prev) => [...prev, r]);
        }
      }));
    }
    setProgress(`Finished in ${Math.round((Date.now() - started) / 1000)}s`);
    setRunning(false);
    // For scripts/audit-lessons.mjs, which runs this page in headless Chrome.
    (window as unknown as { __lessonAudit?: Result[] }).__lessonAudit = all;
  };

  const problems = results.filter((r) => r.issues.length > 0);
  const sizeHeights = SIZES.map((s) => ({
    name: s.name,
    heights: [...new Set(results.filter((r) => r.size === s.name).flatMap((r) => r.heights.split(' / ').filter(Boolean)))],
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={run}
          disabled={running || !host}
          className="cms-primary rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-deep transition-colors disabled:opacity-50"
        >
          {running ? 'Running…' : `Check all ${lessons.length} lessons`}
        </button>
        <span className="text-sm text-dim">{progress}</span>
      </div>

      {results.length > 0 && (
        <div className="rounded-xl border border-edge p-5 space-y-2 text-sm">
          <p className="font-semibold">
            {problems.length === 0
              ? `All clear: ${results.length} lesson walks, no problems.`
              : `${problems.length} of ${results.length} lesson walks have problems.`}
          </p>
          {sizeHeights.map((s) => s.heights.length > 0 && (
            <p key={s.name} className={s.heights.length > 1 ? 'text-red-700' : 'text-dim'}>
              {s.name}: character height {s.heights.join(' / ')} px
              {s.heights.length > 1 ? ' — NOT consistent' : ' in every frame'}
            </p>
          ))}
        </div>
      )}

      {problems.length > 0 && (
        <ul className="space-y-3">
          {problems.map((r) => (
            <li key={r.size + r.path} className="rounded-xl border border-edge p-4 text-sm">
              <a href={r.path} target="_blank" rel="noreferrer" className="font-semibold underline">
                {r.title}
              </a>{' '}
              <span className="text-dim">({r.size})</span>
              <ul className="mt-2 list-disc pl-5 text-dim">
                {r.issues.map((i) => <li key={i}>{i}</li>)}
              </ul>
            </li>
          ))}
        </ul>
      )}

      {/* The hidden stage the lessons are walked in. Off-screen, real size. */}
      <div
        ref={setHost}
        aria-hidden
        style={{ position: 'fixed', left: -20000, top: 0, width: 1, height: 1, overflow: 'visible' }}
      />
    </div>
  );
}
