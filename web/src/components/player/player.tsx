'use client';

/**
 * The lesson player. The one client component in the reading path.
 *
 * Everything else on the route is a server component: the lesson is fetched,
 * adapted and scored on the server, and what ships to the browser is this file
 * plus the frame renderers. That is the whole optimisation story — no data
 * library, no animation library (the meter and frame transitions are CSS
 * transitions, which run off the main thread), and no client-side fetching.
 *
 * ALL PROGRESSION LIVES IN ONE REDUCER, and that is a correctness requirement
 * rather than a preference — the same one the previous reader documented and
 * paid for. Separate useState values read inside an `advance` callback all see
 * the same captured snapshot within a tick, so a held arrow key silently
 * swallowed presses and, worse, walked straight past the decision gate. A
 * reducer evaluates each input against the state React is actually holding.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CodexLesson } from '@/lib/codex/types';
import { DECISION_BONUS, DECISION_REASONS, decisionBonus } from '@/lib/codex/judgment';
import { roman } from '@/lib/codex/taxonomy';
import { FrameBody } from './frames';
import { InlineRail, JudgmentGutter, TotalPill, computeMeter } from './judgment-meter';
import './player.css';

type Aspect = '16:9' | '9:16';

/**
 * The stage is always landscape.
 *
 * There WAS a 16:9 / 9:16 toggle here, and it is gone deliberately. It only
 * ever appeared above 1024px — the compact layout hid it — so it was a desktop
 * control for previewing a phone, and the phone layout it previewed is not the
 * one a phone actually gets: below 1024px the stage takes its height from the
 * viewport and story frames stay landscape on purpose (see player.css, "STORY
 * FRAMES KEEP 16:9 ON A PHONE"). So the toggle showed readers a composition the
 * product never renders. Its place in the control bar is now the fullscreen
 * button, which is what a reader actually wanted from it.
 *
 * `StageArt` still understands both aspects and `Artwork` still carries
 * `src9x16`; bringing portrait back is a matter of feeding this a value again,
 * not of rebuilding the renderers.
 */
const STAGE_ASPECT: Aspect = '16:9';

type State = {
  /**
   * False until the saved progress for this lesson has been read back.
   *
   * This is state, not a ref, and that is the whole point. With a ref, the
   * effect that SAVES ran once on mount with the pre-hydration state still in
   * hand — i = 0 — and wrote it over the reader's real position before the
   * hydrating dispatch had re-rendered. Every return to a half-read lesson
   * silently reset it to frame one. Gating on state means the first save cannot
   * happen until the render that carries the restored values.
   */
  ready: boolean;
  i: number;
  /** The current frame's pending pick, before it is committed. */
  selected: string | null;
  /** Whether the current frame's decision has been committed. */
  locked: boolean;
  /**
   * ordinal -> the option the reader committed on that decision frame.
   *
   * Separate from `selected`, which is only the CURRENT frame's pending pick and
   * is cleared on every move. Without this, walking back past an answered
   * decision and returning re-opened the question while its bonus stayed
   * applied. A committed call is a fact about the lesson, not about where the
   * reader happens to be standing.
   */
  choices: Record<number, string>;
};

type Action =
  | { type: 'enter'; i: number }
  | { type: 'advance' }
  | { type: 'back' }
  | { type: 'select'; id: string }
  | { type: 'commit' }
  | { type: 'restart' }
  | { type: 'hydrate'; state: Partial<State> };

const initial = (): State => ({
  ready: false, i: 0, selected: null, locked: false, choices: {},
});

function makeReducer(lesson: CodexLesson) {
  const frames = lesson.frames;

  /**
   * Move to frame `i` and restore what is true about it.
   *
   * The single entry point for landing on a frame, from either direction. A
   * decision the reader has already called comes back committed, showing their
   * choice — arriving at it must not depend on which way they walked in.
   *
   * Nothing is "banked" here any more. The meter's value at a frame is that
   * frame's authored story meter plus the reader's bonus, both of which are
   * facts rather than an accumulating tally, so there is nothing to accrue.
   */
  const arrive = (s: State, i: number): State => {
    const f = frames[i];
    const chosen = f ? s.choices[f.ordinal] : undefined;
    return { ...s, i, selected: chosen ?? null, locked: chosen !== undefined };
  };

  return function reduce(s: State, a: Action): State {
    switch (a.type) {
      case 'hydrate':
        return { ...s, ...a.state, ready: true };

      case 'enter':
        return arrive(s, a.i);

      case 'advance': {
        const f = frames[s.i];
        if (!f) return s;
        // The decision gate. Advance is dead until the choice is committed.
        if (f.type === 'decision' && !s.locked) return s;
        if (s.i >= frames.length - 1) return s;
        return arrive(s, s.i + 1);
      }

      case 'back':
        if (s.i === 0) return s;
        return arrive(s, s.i - 1);

      case 'select':
        return s.locked ? s : { ...s, selected: a.id };

      case 'commit': {
        const f = frames[s.i];
        if (f?.type !== 'decision' || !s.selected || s.locked) return s;
        return { ...s, locked: true, choices: { ...s.choices, [f.ordinal]: s.selected } };
      }

      case 'restart':
        // `ready` is carried, not reset. The effect that sets it runs once per
        // lesson, so a restart that cleared it would leave saving switched off
        // for the rest of the visit and quietly stop recording progress.
        return { ...initial(), ready: s.ready };
    }
  };
}

/* ------------------------------------------------------------------ full screen */

/**
 * Reading with nothing else on the screen — and, on a phone, held upright.
 *
 * Three things the Fullscreen API does not let us assume:
 *
 *   IT MAY NOT EXIST. iOS Safari has no element fullscreen (only `<video>`),
 *   so `requestFullscreen` is simply absent there. The button is not rendered
 *   at all in that case rather than rendered and dead — a control that does
 *   nothing when tapped is worse than no control.
 *
 *   ORIENTATION LOCK IS SEPARATE, AND ALLOWED TO FAIL. `screen.orientation.lock`
 *   only resolves inside fullscreen, only on devices that can rotate, and
 *   rejects on desktop. The rejection is expected, not exceptional: the reader
 *   asked for full screen, and they get it whether or not the lock takes.
 *
 *   THE BROWSER CAN EXIT WITHOUT US. Esc, the system gesture, or a route change
 *   all leave fullscreen, so the flag is read back from `fullscreenElement` on
 *   the browser's own event rather than toggled optimistically — otherwise the
 *   button goes on offering "Exit full screen" after the reader has already left.
 */
function useFullscreen(ref: React.RefObject<HTMLElement | null>) {
  const [on, setOn] = useState(false);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    setSupported(
      typeof document !== 'undefined' &&
      document.fullscreenEnabled === true &&
      typeof ref.current?.requestFullscreen === 'function',
    );
  }, [ref]);

  useEffect(() => {
    const sync = () => setOn(document.fullscreenElement != null);
    document.addEventListener('fullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      // Leaving the lesson must not strand the device in a locked orientation.
      try { screen.orientation?.unlock?.(); } catch { /* not supported here */ }
    };
  }, []);

  const toggle = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        try { screen.orientation?.unlock?.(); } catch { /* see above */ }
        await document.exitFullscreen();
        return;
      }
      await ref.current?.requestFullscreen({ navigationUI: 'hide' });
      // Portrait on anything that can turn. Awaited separately so that a
      // rejection here cannot undo the fullscreen the reader did get.
      try {
        await (screen.orientation as ScreenOrientation & {
          lock?: (o: string) => Promise<void>;
        })?.lock?.('portrait');
      } catch { /* desktop, or a device that will not lock. Expected. */ }
    } catch {
      // A refused fullscreen request (no user gesture, an iframe without
      // allowfullscreen) leaves the reader exactly where they were.
    }
  }, [ref]);

  return { on, supported, toggle };
}

export type PlayerProps = {
  lesson: CodexLesson;
  /** Where "All lessons" and Esc go. */
  homeHref: string;
  /** Route of the next lesson, if there is one. */
  nextHref?: string | null;
  /**
   * Namespace for saved progress. Defaults to the learner's.
   *
   * The CMS passes its own so that reviewing a lesson and reading it do not
   * share a position: a reviewer opening a draft should see it from frame one,
   * not resume wherever they happened to stop reading it as a learner.
   */
  progressScope?: string;
};

export function LessonPlayer({
  lesson, homeHref, nextHref, progressScope = 'codex',
}: PlayerProps) {
  const router = useRouter();
  const reducer = useMemo(() => makeReducer(lesson), [lesson]);
  const [s, dispatch] = useReducer(reducer, undefined, initial);
  const playerRef = useRef<HTMLDivElement | null>(null);
  const fs = useFullscreen(playerRef);

  const frames = lesson.frames;
  const frame = frames[s.i];
  const isLast = s.i === frames.length - 1;
  const isDecision = frame?.type === 'decision';
  const storageKey = `${progressScope}:lesson:${lesson.id}`;

  /* ---- persistence: resume a half-read lesson where it was left ---- */

  useEffect(() => {
    let saved: Partial<State> = {};
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        saved = JSON.parse(raw) as Partial<State>;
        // Guard the index: a lesson can be re-authored shorter between visits.
        if (typeof saved.i === 'number') {
          saved.i = Math.max(0, Math.min(frames.length - 1, saved.i));
        }
      }
    } catch {
      // A blocked or full localStorage must never stop a lesson from opening.
    }
    // Dispatched even when nothing was saved: this is what flips `ready`, and
    // saving must stay blocked until it has run.
    dispatch({ type: 'hydrate', state: saved });
  }, [storageKey, frames.length]);

  useEffect(() => {
    if (!s.ready) return;
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          i: s.i, selected: s.selected, locked: s.locked, choices: s.choices,
        }),
      );
    } catch { /* see above */ }
  }, [storageKey, s.ready, s.i, s.selected, s.locked, s.choices]);

  /* ---- the meter ---- */

  /**
   * The reader's bonus: an OFFSET, not a one-off award.
   *
   * Applied from the decision frame onward, so every frame after the call sits
   * higher or lower for the rest of the lesson. That is the point — the reader's
   * judgment visibly changes how the story lands, rather than adding a number
   * once and being forgotten.
   */
  const bonus = useMemo(() => {
    const decision = frames.find((f) => f.type === 'decision');
    if (decision?.type !== 'decision') return { value: 0, from: Infinity, reason: null as string | null };

    const chosen = s.choices[decision.ordinal];
    if (chosen === undefined) return { value: 0, from: decision.ordinal, reason: null };

    const option = decision.options.find((o) => o.id === chosen);
    const reads = option?.readsEvidence ?? false;
    return {
      value: decisionBonus(reads),
      from: decision.ordinal,
      reason: reads
        ? (DECISION_REASONS.correct ?? decision.judgmentDelta.reason)
        : DECISION_REASONS.incorrect,
    };
  }, [frames, s.choices]);

  /** What the rail reads on a given frame, bonus included once it applies. */
  const valueAt = useCallback(
    (f: (typeof frames)[number] | undefined) =>
      f ? f.storyMeter + (f.ordinal >= bonus.from ? bonus.value : 0) : 0,
    [bonus],
  );

  const open = isDecision && !s.locked;

  /*
   * What this frame's move MEANS.
   *
   * On an ordinary frame it is the story's step. On a decision it is the
   * reader's bonus and nothing else — the story is held there (see adapt.ts),
   * so the only thing that can move the rail is the call. Passing this in
   * explicitly is what stopped the decision frame reporting the two blended
   * together: a "-2" while the question was open, and a "+6" after a call
   * worth +8.
   */
  const previousValue = s.i > 0 ? valueAt(frames[s.i - 1]) : 0;
  const currentValue = valueAt(frame);
  const delta = isDecision
    ? (s.locked ? bonus.value : 0)
    : currentValue - previousValue;

  const meter = computeMeter({
    value: currentValue,
    delta,
    range: lesson.meterRange,
    pending: open,
    // While the question is open the rail previews where a good call reaches,
    // dashed. It shows the stake without saying which option carries it.
    previewValue: open ? currentValue + DECISION_BONUS.correct : undefined,
    isComplete: frame?.type === 'complete',
    atStart: s.i === 0,
    // The clause is withheld until they answer — it would otherwise tell them
    // what the right answer rewards.
    reason: open ? null : (isDecision ? bonus.reason : null),
  });

  /* ---- controls ---- */

  const advance = useCallback(() => dispatch({ type: 'advance' }), []);
  const back = useCallback(() => dispatch({ type: 'back' }), []);
  const exit = useCallback(() => router.push(homeHref), [router, homeHref]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Never steal keys from a focused control.
      const el = e.target as HTMLElement | null;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;

      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); advance(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
      else if (e.key === 'Escape') { exit(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, back, exit]);

  /* ---- mobile: tap zones and horizontal swipe ---- */

  const touchX = useRef<number | null>(null);
  const onTouchStart = (e: React.TouchEvent) => { touchX.current = e.touches[0].clientX; };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) < 44) return;      // below this it is a tap, not a swipe
    if (dx < 0) advance(); else back();
  };

  /* ---- the completion breakdown ---- */

  /**
   * Where the lesson took the meter, and what the reader's call did to it.
   *
   * Three lines rather than a tally of awards, because there is no tally any
   * more: the arc is the story's, and the reader contributed exactly one number.
   */
  const decisionFrame = frames.find((f) => f.type === 'decision');
  const last = frames[frames.length - 1];
  const low = Math.min(...frames.map((f) => f.storyMeter));
  const total = valueAt(last);

  const breakdown = [
    { label: 'lowest point', value: `${low}`, tone: low < 0 ? 'bad' : 'neutral' },
    {
      label: 'where it ended',
      value: `${last.storyMeter > 0 ? '+' : ''}${last.storyMeter}`,
      tone: last.storyMeter < 0 ? 'bad' : 'good',
    },
    ...(decisionFrame && s.choices[decisionFrame.ordinal] !== undefined
      ? [{
          label: 'your call',
          value: `${bonus.value > 0 ? '+' : ''}${bonus.value}`,
          tone: bonus.value < 0 ? 'bad' : 'good',
        }]
      : []),
  ];

  if (!frame) return null;

  const advanceDisabled = isLast || (isDecision && !s.locked);
  /*
   * Tap-to-advance covers the stage, so it is only safe on frames whose stage is
   * purely art.
   *
   * On any frame with a panel over it the invisible zones sit ON TOP of that
   * panel and eat its input — which is how the principle frame's prose column
   * ended up unscrollable: the wheel hit a button that cannot scroll, and the
   * page scrolled instead of the text. Decision, complete, principle and
   * framework all carry panels; their own controls do the advancing.
   */
  const TAPPABLE = new Set(['opening', 'scene', 'evidence']);
  const tapZonesLive = TAPPABLE.has(frame.type);

  return (
    <div className="cx-player" ref={playerRef} data-fullscreen={fs.on ? 'true' : undefined}>
      <div className="cx-shell">
        {/* ---- desktop header ---- */}
        <header className="cx-header">
          <div className="cx-header-left">
            <button type="button" className="cx-back-pill" onClick={exit}>← All lessons</button>
            <span className="cx-volume">
              Volume {roman(lesson.volume)} · {lesson.topic}
            </span>
          </div>
          <div className="cx-header-right">
            <span className="cx-lesson-title">{lesson.title}</span>
            <span className="cx-duration">{lesson.minutes} min</span>
          </div>
        </header>

        {/* ---- mobile top bar ---- */}
        <div className="cx-mobile-bar">
          <button type="button" className="cx-textlink" onClick={exit}>← All lessons</button>
          <TotalPill meter={meter} />
        </div>

        <div className="cx-row">
          <JudgmentGutter meter={meter} range={lesson.meterRange} />

          <div>
            <div className="cx-ticks" role="progressbar" aria-valuenow={s.i + 1}
                 aria-valuemin={1} aria-valuemax={frames.length}
                 aria-label={`Frame ${s.i + 1} of ${frames.length}`}>
              {frames.map((f, i) => (
                <span
                  key={f.ordinal}
                  className="cx-tick"
                  data-read={i <= s.i ? 'true' : undefined}
                  data-decision={f.type === 'decision' ? 'true' : undefined}
                />
              ))}
            </div>

            <div className="cx-frame">
              {/* `data-frame` lets CSS give story frames and card frames
                  different stage shapes on a phone — see player.css. */}
              <div
                className="cx-stage"
                data-frame={frame.type}
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
              >
                <InlineRail meter={meter} />

                {/* `key` restarts the enter transition on every frame change. */}
                <div className="cx-stage-inner" key={frame.ordinal}>
                  <FrameBody
                    frame={frame}
                    aspect={STAGE_ASPECT}
                    selected={s.selected}
                    locked={s.locked}
                    onSelect={(id) => dispatch({ type: 'select', id })}
                    onCommit={() => dispatch({ type: 'commit' })}
                    total={total}
                    breakdown={breakdown}
                    nextHref={nextHref ?? undefined}
                    onRestart={() => dispatch({ type: 'restart' })}
                    onAllLessons={exit}
                  />
                </div>

                {tapZonesLive && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous frame"
                      onClick={back}
                      style={{ position: 'absolute', inset: '0 60% 0 0', zIndex: 1,
                               background: 'transparent', border: 0, cursor: 'w-resize' }}
                    />
                    <button
                      type="button"
                      aria-label="Next frame"
                      onClick={advance}
                      style={{ position: 'absolute', inset: '0 0 0 40%', zIndex: 1,
                               background: 'transparent', border: 0, cursor: 'e-resize' }}
                    />
                  </>
                )}

                <span className="cx-frame-counter">
                  {String(s.i + 1).padStart(2, '0')} / {String(frames.length).padStart(2, '0')}
                </span>
              </div>

              <div className="cx-controls">
                <span className="cx-act" data-decision={isDecision ? 'true' : undefined}>
                  {frame.act}
                </span>
                {/* The counter, for phones only. In the stage it would sit over
                    the bottom sheet's prose; here it always has its own room. */}
                <span className="cx-counter-bar">
                  {String(s.i + 1).padStart(2, '0')} / {String(frames.length).padStart(2, '0')}
                </span>
                <div className="cx-buttons">
                  <button type="button" className="cx-btn" onClick={back} disabled={s.i === 0}>
                    ← Back
                  </button>
                  <button
                    type="button"
                    className="cx-btn cx-btn--primary"
                    onClick={advance}
                    disabled={advanceDisabled}
                  >
                    Advance →
                  </button>
                </div>
                {fs.supported && (
                  <button
                    type="button"
                    className="cx-fullscreen"
                    onClick={fs.toggle}
                    aria-pressed={fs.on}
                  >
                    {fs.on ? 'Exit full screen' : 'Full screen'}
                  </button>
                )}
              </div>
            </div>

            {/* ---- mobile thumb zone ---- */}
            <div className="cx-thumb">
              <button
                type="button"
                className="cx-thumb-back"
                onClick={back}
                disabled={s.i === 0}
                aria-label="Back"
              >
                ←
              </button>
              {isDecision && !s.locked ? (
                <button
                  type="button"
                  className="cx-thumb-primary"
                  data-commit="true"
                  disabled={!s.selected}
                  onClick={() => dispatch({ type: 'commit' })}
                >
                  {frame.commitLabel}
                </button>
              ) : (
                <button
                  type="button"
                  className="cx-thumb-primary"
                  onClick={advance}
                  disabled={isLast}
                >
                  Advance →
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
