'use client';

/**
 * The lesson reader — M5 R3.3, ported from prototype/lesson-renderer.html.
 *
 * The port keeps the prototype's imperative bubble layout deliberately. That
 * logic measures rendered boxes and lifts the earlier bubble to clear the later
 * one, which cannot be expressed declaratively without knowing text metrics in
 * advance; rewriting it would be a rewrite, not a port, and every rule in it was
 * paid for once already (see M5 R3.3.2 and the decisions table in STATE.md).
 *
 * What is NOT imperative any more: frame state, framework rungs and quiz answers
 * are React state, so Back genuinely returns to a frame's earlier condition
 * instead of replaying it from scratch.
 */
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import type { Frame, Lesson } from '@/lib/types';
import { BUBBLE_GAP, FIG_MAX_W, FIG_PCT, REF_H, REF_W, sceneFallback } from './scene-fallbacks';
import './reader.css';

export type LessonLink = { id: number; number: number | null; title: string };

/**
 * All frame progression lives in one reducer, and that is a correctness
 * requirement rather than a style preference.
 *
 * The first version used separate useState values read inside an `advance`
 * callback. Under fast input — a held arrow key, or two clicks in one tick —
 * every call in that tick saw the SAME captured snapshot, so presses were
 * silently swallowed (two Backs moved one frame) and, far worse, the quiz gate
 * was bypassed: the frame that should have blocked was never the `i` any live
 * closure was looking at. A quiz that can be skipped by pressing the arrow key
 * quickly is a broken gate, and M5 R3.3 requires it to hold.
 *
 * A reducer makes each transition read the state React is actually holding, so
 * the gates are evaluated once per input, in order, against the truth.
 */
type ReaderState = {
  i: number;
  /** Framework rungs revealed on the current frame. */
  rungs: number;
  /** Quiz option chosen on the current frame, by key. */
  answer: string | null;
  /** Past the last frame: the completion screen. */
  done: boolean;
  /** Bumped when a gate refuses to advance, to flash the hint. */
  blocked: number;
};

type Action =
  | { type: 'advance' }
  | { type: 'back' }
  | { type: 'answer'; key: string }
  | { type: 'restart' };

const INITIAL: ReaderState = { i: 0, rungs: 0, answer: null, done: false, blocked: 0 };

function makeReducer(frames: Frame[]) {
  return function reduce(s: ReaderState, a: Action): ReaderState {
    switch (a.type) {
      case 'answer':
        // First answer only. A quiz is a check on thinking, not a retry loop.
        return s.answer === null ? { ...s, answer: a.key } : s;

      case 'advance': {
        if (s.done) return s;
        const f = frames[s.i];
        if (!f) return s;

        // A framework steps through its rungs before the frame yields.
        const rungCount = f.kind === 'framework' ? (f.payload?.rungs?.length ?? 0) : 0;
        if (rungCount && s.rungs < rungCount) return { ...s, rungs: s.rungs + 1 };

        // A quiz must be answered before advancing.
        if (f.kind === 'quiz' && s.answer === null) return { ...s, blocked: s.blocked + 1 };

        if (s.i >= frames.length - 1) return { ...s, done: true };
        return { ...s, i: s.i + 1, rungs: 0, answer: null };
      }

      case 'back':
        if (s.done) return { ...s, done: false };
        if (s.i === 0) return s;
        return { ...s, i: s.i - 1, rungs: 0, answer: null };

      case 'restart':
        return INITIAL;
    }
  };
}

type Props = {
  lesson: Lesson;
  /** scene key -> signed URL. A key that is absent renders on its gradient. */
  scenes: Record<string, string>;
  /** `member/mood` -> signed URL. */
  cast: Record<string, string>;
  next?: LessonLink | null;
  /** Where "all lessons" goes — differs between the site and the CMS preview. */
  homeHref?: string;
  homeLabel?: string;
  /**
   * Prefix for a SIBLING lesson link, e.g. `/lessons` gives `/lessons/2`.
   *
   * Separate from `homeHref` on purpose. These were one prop, and it worked for
   * the learner route only because `/lessons` happens to be both the catalogue
   * and the parent of `/lessons/2`. The CMS has no such luck: sibling links need
   * `/cms/lessons/2` while its index is `/cms`, so a single prop made "Back to
   * CMS" point at `/cms/lessons`, which is not a route. Defaults to `homeHref`,
   * which keeps the learner route's behaviour.
   */
  lessonHrefBase?: string;
  /** CMS preview: show the frame kind, scene key and meter under the stage. */
  showFrameNote?: boolean;
};

export function LessonReader({
  lesson,
  scenes,
  cast,
  next = null,
  homeHref = '/lessons',
  homeLabel = 'All lessons',
  lessonHrefBase,
  showFrameNote = false,
}: Props) {
  const siblingBase = lessonHrefBase ?? homeHref;
  const frames = lesson.frames;
  // `done` is state rather than an extra frame: the lesson's last frame is a
  // `lookahead`, which is authored content, while the completion screen is chrome.
  const [state, dispatch] = useReducer(makeReducer(frames), INITIAL);
  const { i, rungs, answer, done, blocked } = state;
  const [portrait, setPortrait] = useState(false);

  // NO AUTOMATIC PORTRAIT. A previous version defaulted phones to 9:16 to give
  // the cards room, and it was wrong for a measurable reason: cropping a 16:9
  // scene to 9:16 magnifies the room 1.41x while the width clamp shrinks the
  // cast, so cast-to-scene proportion lands at 0.20 of what 16:9 gives. That is
  // the "the chair is bigger than the character" effect, and no amount of figure
  // tuning fixes it — the room itself is the wrong size.
  //
  // The cards get their height from the frame kind instead (see `.stage.roomy`
  // in reader.css), because a card frame dims its scene to near-invisible and so
  // pays no coherence cost at all. 9:16 stays available on the toggle.


  // The refusal flash needs no state and no timer: the hint carries a one-shot
  // CSS animation and is keyed on the reducer's `blocked` counter, so each
  // refusal remounts the node and replays the animation once. A useState +
  // setTimeout pair would be a second source of truth for the same event.

  const stageRef = useRef<HTMLDivElement>(null);
  const castLayerRef = useRef<HTMLDivElement>(null);

  const frame: Frame | undefined = frames[i];
  const payload = frame?.payload ?? {};
  const isPlate = frame?.kind === 'title' || frame?.kind === 'lookahead';
  // A full-screen card frame. Its scene is dimmed to near-invisible behind the
  // card, which is exactly why it can afford a taller stage on a phone where a
  // story frame cannot — there is no cast and no room proportion to preserve.
  const isCard =
    frame?.kind === 'principle' || frame?.kind === 'framework' || frame?.kind === 'quiz';

  // ---- bubble layout (ported) ----
  const layout = useCallback(() => {
    const layer = castLayerRef.current;
    const stage = stageRef.current;
    if (!layer || !stage) return;

    const wraps = [...layer.querySelectorAll<HTMLElement>('.cast')];
    const setPush = (bub: HTMLElement, pos: string, extra: number) => {
      const sign = pos === 'right' ? 1 : -1;
      bub.style.transform = `translateX(${sign * (25 + extra)}%)`;
      bub.style.setProperty('--tail', `${pos === 'right' ? 75 - extra : 25 + extra}%`);
    };

    // ---- figure sizing ----
    // A SEPARATE PASS, because a figure without a bubble still has to be sized.
    // The bubble loop below skips anyone who is not speaking, so folding sizing
    // into it would leave silent characters at a stale height.
    //
    // ONE SHRINK FACTOR FOR EVERY FIGURE, computed from the stage and the
    // reference cutout only. The first version of this clamped each image
    // against its own rendered width, which divides by that image's aspect
    // ratio — and since the cutouts run 152 to 368 px wide against a near
    // constant height, a character visibly changed size when they raised their
    // arms. See REF_W for why that is forbidden rather than merely untidy.
    //
    // Because `shrink` depends on nothing but stage dimensions, relative heights
    // are preserved exactly and no figure changes size between frames.
    const refHeightPx = (FIG_PCT / 100) * stage.clientHeight;
    const refWidthPx = refHeightPx * (REF_W / REF_H);
    const shrink = Math.min(1, (FIG_MAX_W * stage.clientWidth) / refWidthPx);

    for (const w of wraps) {
      const img = w.querySelector('img');
      if (!img) continue;
      const nH = img.naturalHeight || REF_H;
      // Height against the shared denominator keeps a 633px Sam taller than a
      // 594px Maya. `shrink` is the same number for both, so that ratio holds.
      const hPct = (nH / REF_H) * FIG_PCT * shrink;
      img.style.height = `${hPct}%`;
      w.dataset.hpct = String(hPct);
    }

    for (const w of wraps) {
      const img = w.querySelector('img');
      const bub = w.querySelector<HTMLElement>('.bubble');
      if (!bub || !img) continue;
      // Anchored to the speaker's RENDERED height, taken from the sizing pass
      // above. A fixed `top` puts the tail in empty space above a short
      // character or across a tall one's face.
      const hPct = Number(w.dataset.hpct ?? FIG_PCT);

      // Clamped to the stage, for the same reason the separation pass below
      // clamps its lift. The stage is `overflow: hidden`, so a bubble anchored
      // above a tall figure on a SHORT stage does not overflow visibly — it gets
      // silently guillotined. At 375px the stage is ~193px tall and a three-line
      // bubble started 23px above it, costing the whole first line with no
      // sign that anything was missing.
      //
      // Going lower puts the bubble nearer the speaker's face, which the rest of
      // this file works hard to avoid. It is still the right trade here: an
      // overlapped face is legible, a cropped sentence is not.
      const ceilPct = 99 - (bub.getBoundingClientRect().height / stage.clientHeight) * 100;
      bub.style.bottom = `${Math.min(hPct + BUBBLE_GAP, ceilPct)}%`;
      setPush(bub, w.dataset.pos ?? 'mid', 0);
    }

    const bubs = wraps.map((w) => w.querySelector<HTMLElement>('.bubble')).filter(Boolean) as HTMLElement[];

    if (bubs.length >= 2) {
      const [a, b] = bubs;
      const overlapX = () => {
        const x = a.getBoundingClientRect();
        const y = b.getBoundingClientRect();
        return x.right > y.left && y.right > x.left;
      };
      if (overlapX()) {
        // Separate by LIFTING the earlier bubble, never by lowering the later one
        // onto a face. Clamp the lift to the stage; if there is no room, push
        // sideways instead and move the tail the opposite way.
        const sr = stage.getBoundingClientRect();
        const sh = stage.clientHeight;
        const wanted = ((sr.bottom - b.getBoundingClientRect().top) / sh) * 100 + 2.2;
        const ceiling = 99 - (a.getBoundingClientRect().height / sh) * 100;
        a.style.bottom = `${Math.min(wanted, ceiling)}%`;
        if (wanted > ceiling) {
          // No headroom to lift into, so the only remaining axis is sideways —
          // and here the two are PINNED TO OPPOSITE EDGES rather than nudged
          // apart in 8% steps.
          //
          // The incremental push assumed each step buys separation, which stops
          // being true once a bubble reaches the stage edge: the clamp below
          // slides it straight back in and the two settle back on top of each
          // other. Pinning takes the maximum separation the stage can give in one
          // move. The widths genuinely fit — `min(330px, 42vw)` is ~157px each
          // against a ~343px stage at 375px — so side by side is achievable
          // whenever the incremental version was going to give up.
          const pin = (bub: HTMLElement, edge: 'left' | 'right') => {
            const r = bub.getBoundingClientRect();
            const dx = edge === 'left' ? sr.left + 4 - r.left : sr.right - 4 - r.right;
            bub.style.transform = `${bub.style.transform} translateX(${dx}px)`;
            bub.style.setProperty('--tail', edge === 'left' ? '22%' : '78%');
          };
          const aLeft = a.getBoundingClientRect().left <= b.getBoundingClientRect().left;
          pin(a, aLeft ? 'left' : 'right');
          pin(b, aLeft ? 'right' : 'left');
        }
      }
    }

    // ---- keep every bubble inside the stage, horizontally ----
    // The sideways separation above pushes two colliding bubbles apart by a
    // percentage of their own width, which assumes there is somewhere to go. On a
    // narrow stage there is not: at 375px the stage is ~350px wide and the push
    // sent the left bubble clean off the edge, so the text was gone rather than
    // merely tight.
    //
    // The widths do fit — `max-width: min(330px, 42vw)` is ~157px each against a
    // ~350px stage — so the fix is to slide them back in rather than to shrink or
    // re-stack them. Applied as a px nudge appended to the existing transform so
    // the percentage push and its matching tail offset both survive.
    for (const bub of bubs) {
      const r = bub.getBoundingClientRect();
      const sr2 = stage.getBoundingClientRect();
      let dx = 0;
      if (r.left < sr2.left) dx = sr2.left - r.left + 4;
      else if (r.right > sr2.right) dx = sr2.right - r.right - 4;
      if (dx) bub.style.transform = `${bub.style.transform} translateX(${dx}px)`;
    }

    // ---- narration vs bubbles ----
    // The narration sits top-left and paints ABOVE the cast layer, so on any
    // frame where a left-standing character also speaks it covered the bubble —
    // lesson 1 frame 15 left the single word "exports." legible.
    //
    // THE NARRATION IS THE ONE THAT MOVES, and the asymmetry is the whole point:
    // a bubble carries a tail pointing at a speaker, so relocating it breaks the
    // link between the words and who said them. The narration card is nobody's
    // line and has no anchor to lose. Dropping it to the floor can put it over a
    // figure's legs, which costs some scenery; leaving it put costs a sentence.
    //
    // Deliberately NOT solved by lowering the bubble — that is the move the
    // bubble-vs-bubble pass above exists to avoid, because down is where faces are.
    const narration = stage.querySelector<HTMLElement>('.narration');
    if (narration) {
      // Cleared first so the card returns to the top once the frame no longer
      // needs it low. Without this the class is sticky for the rest of the lesson.
      narration.classList.remove('low');
      if (bubs.length) {
        const n = narration.getBoundingClientRect();
        const hit = bubs.some((bub) => {
          const r = bub.getBoundingClientRect();
          return n.right > r.left && r.right > n.left && n.bottom > r.top && r.bottom > n.top;
        });
        if (hit) narration.classList.add('low');
      }
    }
  }, []);

  useLayoutEffect(() => {
    layout();
  }, [i, portrait, done, layout]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const ro = new ResizeObserver(() => layout());
    ro.observe(stage);
    return () => ro.disconnect();
  }, [layout]);

  // ---- navigation ----
  // Both are stable and carry no captured frame state, so the keyboard listener
  // binds once and every press is evaluated by the reducer against live state.
  const advance = useCallback(() => dispatch({ type: 'advance' }), []);
  const back = useCallback(() => dispatch({ type: 'back' }), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        advance();
      }
      if (e.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, back]);

  if (!frame) {
    return (
      <div className="codex-reader">
        <p className="text-sm text-dim">This lesson has no frames yet.</p>
      </div>
    );
  }

  // ---- scene ----
  //
  // LONGHAND ONLY. The `background` shorthand resets background-size to `auto`
  // and background-repeat to `repeat`, which makes a 768x432 scene render at
  // natural size and TILE across the stage — a bug that shipped in the prototype
  // and is documented there. React independently warns about mixing the two.
  // Avoiding the shorthand entirely makes the whole class of bug unreachable,
  // and a gradient is a background-image too, so nothing needs it.
  // TWO LAYERS, NOT ONE, AND THE PHONE ONLY EVER PAINTS THE LOWER ONE.
  //
  // A 16:9 photo in a phone-shaped stage was never going to work: cover-cropping
  // it discards 68% of the width and magnifies what is left 1.41x, so the room
  // ends up scaled wrong against the cast and furniture reads as bigger than the
  // characters. No amount of figure tuning fixes a room that is the wrong size.
  //
  // So on a phone the photo is dropped and the scene falls back to its gradient —
  // which is not a blank background. Each key's gradient carries the same wall,
  // horizon-at-40% and floor band the photos are prompted for, and that floor is
  // the whole point: a backdrop with no ground plane gives a bottom-anchored
  // cutout nothing to stand on.
  //
  // Done in CSS rather than JS deliberately. `display: none` on the photo layer
  // means the browser never resolves the URL, so a phone does not download a
  // ~300KB scene it will not show. Flipping a React state on mount would fetch
  // it first and then hide it, which is the opposite of the point.
  const sceneUrl = frame.scene ? scenes[frame.scene] : undefined;
  const fallbackImage = frame.scene ? sceneFallback(frame.scene) : null;

  const baseStyle: React.CSSProperties = fallbackImage
    ? { backgroundImage: fallbackImage, backgroundSize: 'cover', backgroundRepeat: 'no-repeat', backgroundPosition: 'center' }
    : { backgroundColor: 'var(--reader-stage)' };

  const photoStyle: React.CSSProperties = {
    backgroundImage: sceneUrl ? `url("${sceneUrl}")` : undefined,
    backgroundSize: 'cover',
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'center',
  };

  // M5 R3.3.2: the meter is hidden entirely on a title frame.
  const meter = frame.kind === 'title' ? null : (frame.meter ?? null);
  const meterPct = meter === null ? 0 : ((meter + 20) / 40) * 100;
  const meterColour =
    meter === null
      ? 'transparent'
      : meter < -5
        ? 'var(--reader-error)'
        : meter > 5
          ? 'var(--reader-success)'
          : 'var(--reader-warn)';

  return (
    <div className="codex-reader">
      <div className="flex w-full max-w-[1180px] items-baseline justify-between gap-4 px-1">
        <Link href={homeHref} className="text-xs text-dim transition-colors hover:text-ink">
          ← {homeLabel}
        </Link>
        <span className="text-xs text-dim">
          {lesson.number ? `Lesson ${lesson.number} · ` : ''}
          {lesson.title}
        </span>
      </div>

      {/* The stage advances on click, and the whole surface is the target — but it
          is not a <button>, because it contains buttons (quiz options) and nesting
          those is invalid. Keyboard users get the window-level arrow handlers. */}
      <div
        ref={stageRef}
        className={`stage${portrait ? ' portrait' : ''}${isCard ? ' roomy' : ''}`}
        onClick={advance}
        aria-label={`Lesson frame ${i + 1} of ${frames.length}`}
      >
        {/* gradient base: always painted, always has a floor to stand on */}
        <div className="scene" style={baseStyle} />
        {/* photo on top, removed entirely on a phone (see the comment above) */}
        {sceneUrl && <div className="scene scene-photo has-photo" style={photoStyle} />}
        <div className="scene-vig" />

        <div ref={castLayerRef} className="cast-layer" data-plate={isPlate ? '1' : ''}>
          {(frame.cast ?? []).map((c) => {
            const url = cast[`${c.member}/${c.mood}`];
            const bubbles = (frame.bubbles ?? []).filter((b) => b.speaker === c.member);
            return (
              <div key={`${c.member}-${c.position}`} className="cast" data-pos={c.position}>
                {/* R7 R5.4: a missing cutout must not break the frame — the
                    bubbles and narration still carry the beat. */}
                {url && (
                  // A signed Storage URL: next/image would need it in
                  // remotePatterns and could cache it past its own expiry.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={url}
                    alt=""
                    className="in"
                    onLoad={() => {
                      // Sizing lives in layout() now — it depends on the stage's
                      // current dimensions, which change with the aspect toggle
                      // and on resize, long after this fires. Setting it here as
                      // well was what pinned figures to a stale height.
                      layout();
                    }}
                  />
                )}
                {bubbles.map((b, n) => (
                  <div key={n} className={`bubble in${b.kind === 'thought' ? ' thought' : ''}`}>
                    {b.text}
                  </div>
                ))}
              </div>
            );
          })}
        </div>

        {!done && frame.narration && <div className="narration">{frame.narration}</div>}

        {!done && frame.kind === 'device' && (
          <div className="device">
            <h4>{payload.title}</h4>
            <table>
              <tbody>
                {(payload.rows ?? []).map((r, n) => (
                  <tr key={n}>
                    <td>{r[0]}</td>
                    <td>{r[1]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!done && frame.kind === 'title' && (
          <>
            <div className="dimmer soft" />
            <div className="card plate">
              <div className="card-inner">
                <div className="kicker">{payload.kicker}</div>
                <h2>{payload.title}</h2>
                <p style={{ color: 'var(--reader-dim)' }}>{payload.duration}</p>
              </div>
            </div>
          </>
        )}

        {!done && frame.kind === 'principle' && (
          <>
            <div className="dimmer" />
            <div className="card">
              <div className="card-inner">
                <div className="kicker">Codex Principle</div>
                <h2>{payload.title}</h2>
                {(payload.body ?? []).map((b, n) => (
                  <p key={n}>{b}</p>
                ))}
                {payload.citation && <div className="cite">{payload.citation}</div>}
              </div>
            </div>
          </>
        )}

        {!done && frame.kind === 'framework' && (
          <>
            <div className="dimmer" />
            <div className="card">
              <div className="card-inner">
                <div className="kicker">Framework · v{payload.version}</div>
                <h2>{payload.name}</h2>
                <ol className="rungs">
                  {(payload.rungs ?? []).map((r, n) => (
                    <li key={n} className={n < rungs ? 'shown' : ''}>
                      <b>{r.label}</b>
                      <span>{r.detail}</span>
                    </li>
                  ))}
                </ol>
                <div className="locked">
                  {rungs >= (payload.rungs?.length ?? 0) ? 'Advance to continue' : 'Advance to reveal each step'}
                </div>
              </div>
            </div>
          </>
        )}

        {!done && frame.kind === 'quiz' && (
          <>
            <div className="dimmer" />
            <div className="card">
              <div className="card-inner">
                <div className="kicker">Check your thinking</div>
                <h2>{payload.question}</h2>
                <div className="opts">
                  {(payload.options ?? []).map((o) => {
                    const chosen = answer !== null;
                    const cls = !chosen
                      ? ''
                      : o.correct
                        ? ' correct'
                        : answer === o.key
                          ? ' wrong'
                          : '';
                    return (
                      <button
                        key={o.key}
                        type="button"
                        className={`opt${cls}`}
                        disabled={chosen}
                        onClick={(e) => {
                          e.stopPropagation();
                          dispatch({ type: 'answer', key: o.key });
                        }}
                      >
                        <b>{o.label}</b>
                        <span className="fb">{o.feedback}</span>
                      </button>
                    );
                  })}
                </div>
                <div key={blocked} className={`locked${blocked ? ' nudge' : ''}`}>
                  {answer !== null ? 'Advance to continue' : 'Choose an answer to continue'}
                </div>
              </div>
            </div>
          </>
        )}

        {!done && frame.kind === 'lookahead' && (
          <>
            <div className="dimmer soft" />
            <div className="card plate">
              <div className="card-inner">
                <div className="kicker">Next</div>
                <h2>{payload.text}</h2>
              </div>
            </div>
          </>
        )}

        {/* ---- completion. Not a frame: authored content ends at the lookahead,
             and a lesson that simply stops leaves the reader nowhere to go. ---- */}
        {done && (
          <>
            <div className="dimmer" />
            <div className="card">
              <div className="card-inner">
                <div className="kicker">Lesson complete</div>
                <h2>{lesson.title}</h2>
                <p>
                  {frames.length} frames · {lesson.arcType?.replace('_', ' ') ?? 'lesson'}
                </p>
                <div className="mt-6 flex flex-wrap gap-2">
                  {next ? (
                    <Link
                      href={`${siblingBase}/${next.id}`}
                      className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-deep"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Next: {next.title} →
                    </Link>
                  ) : (
                    <span className="text-sm text-dim">
                      That is the last lesson available. More are being written.
                    </span>
                  )}
                  <Link
                    href={homeHref}
                    className="rounded-lg border border-edge px-4 py-2 text-sm text-dim transition-colors hover:border-dim hover:text-ink"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {homeLabel}
                  </Link>
                  <button
                    type="button"
                    className="ctl"
                    onClick={(e) => {
                      e.stopPropagation();
                      dispatch({ type: 'restart' });
                    }}
                  >
                    Read again
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        <div className="progress">
          <i style={{ width: `${(done ? frames.length : i + 1) / frames.length * 100}%` }} />
        </div>

        {meter !== null && (
          <div className="meter">
            <div className="label">Judgment</div>
            <div className="track">
              <div className="fill" style={{ height: `${meterPct}%`, backgroundColor: meterColour }} />
            </div>
            {/* At exactly 0 the number reads as a score in a way the fill does not. */}
            {meter !== 0 && (
              <div className="badge" style={{ bottom: `${meterPct}%`, color: meterColour }}>
                {meter > 0 ? `+${meter}` : meter}
              </div>
            )}
          </div>
        )}

        <div className="hud">
          {done ? 'Complete' : `${i + 1} / ${frames.length}`}
        </div>
      </div>

      <div className="bar">
        <button type="button" className="ctl" onClick={back} disabled={i === 0 && !done}>
          ← Back
        </button>
        <button type="button" className="ctl" onClick={advance} disabled={done}>
          Advance →
        </button>
        <button type="button" className="ctl" onClick={() => setPortrait((p) => !p)}>
          16:9 / 9:16
        </button>
      </div>

      {showFrameNote && (
        <p className="text-xs text-dim">
          {frame.kind}
          {frame.scene ? ` · ${frame.scene}` : ''}
          {frame.scene && !sceneUrl ? ' (gradient — no approved image)' : ''}
          {frame.meter !== undefined && frame.kind !== 'title' ? ` · meter ${frame.meter}` : ''}
        </p>
      )}
    </div>
  );
}
