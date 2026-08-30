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
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { CodexLesson } from '@/lib/codex/types';
import { DECISION_REASONS, DECISION_SCORING } from '@/lib/codex/judgment';
import { roman } from '@/lib/codex/taxonomy';
import { FrameBody } from './frames';
import { InlineRail, JudgmentGutter, TotalPill, computeMeter } from './judgment-meter';
import './player.css';

type Aspect = '16:9' | '9:16';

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
  /** ordinal -> value banked. Keyed so Back/Advance cannot double-count. */
  awarded: Record<number, number>;
  /** ordinal -> the clause shown under the rail once banked. */
  reasons: Record<number, string>;
  selected: string | null;
  locked: boolean;
  /**
   * ordinal -> the option the reader committed on that decision frame.
   *
   * Separate from `selected`, which is only the CURRENT frame's pending pick and
   * is cleared on every move. Without this, walking back past an answered
   * decision and returning to it re-opened the question — while its delta was
   * still counted — so the meter showed a total the frame said had not been
   * earned yet. A committed call is a fact about the lesson, not about where the
   * reader happens to be standing.
   */
  choices: Record<number, string>;
  aspect: Aspect;
};

type Action =
  | { type: 'enter'; i: number }
  | { type: 'advance' }
  | { type: 'back' }
  | { type: 'select'; id: string }
  | { type: 'commit' }
  | { type: 'aspect'; value: Aspect }
  | { type: 'restart' }
  | { type: 'hydrate'; state: Partial<State> };

const initial = (): State => ({
  ready: false, i: 0, awarded: {}, reasons: {}, selected: null, locked: false,
  choices: {}, aspect: '16:9',
});

function makeReducer(lesson: CodexLesson) {
  const frames = lesson.frames;

  /** Bank any `enter` delta the frame at `i` carries. Idempotent by ordinal. */
  const bankOnEnter = (s: State, i: number): State => {
    const f = frames[i];
    const d = f?.judgmentDelta;
    if (!d || d.awardedOn !== 'enter' || s.awarded[f.ordinal] !== undefined) return s;
    return {
      ...s,
      awarded: { ...s.awarded, [f.ordinal]: d.value },
      reasons: { ...s.reasons, [f.ordinal]: d.reason },
    };
  };

  /**
   * Move to frame `i` and restore what is true about it.
   *
   * The single entry point for landing on a frame, from either direction. A
   * decision the reader has already called comes back committed, showing their
   * choice — arriving at it must not depend on which way they walked in.
   */
  const arrive = (s: State, i: number): State => {
    const f = frames[i];
    const chosen = f ? s.choices[f.ordinal] : undefined;
    return bankOnEnter(
      { ...s, i, selected: chosen ?? null, locked: chosen !== undefined },
      i,
    );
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
        const option = f.options.find((o) => o.id === s.selected);
        const scale = option?.readsEvidence
          ? DECISION_SCORING.correct
          : DECISION_SCORING.incorrect;
        return {
          ...s,
          locked: true,
          choices: { ...s.choices, [f.ordinal]: s.selected },
          awarded: { ...s.awarded, [f.ordinal]: Math.round(f.judgmentDelta.value * scale) },
          reasons: {
            ...s.reasons,
            [f.ordinal]: option?.readsEvidence
              ? (DECISION_REASONS.correct ?? f.judgmentDelta.reason)
              : DECISION_REASONS.incorrect,
          },
        };
      }

      case 'aspect':
        return { ...s, aspect: a.value };

      case 'restart':
        return { ...initial(), aspect: s.aspect };
    }
  };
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
          i: s.i, awarded: s.awarded, reasons: s.reasons,
          selected: s.selected, locked: s.locked, choices: s.choices,
        }),
      );
    } catch { /* see above */ }
  }, [storageKey, s.ready, s.i, s.awarded, s.reasons, s.selected, s.locked, s.choices]);

  /* ---- bank the opening frame's delta, and any frame arrived at directly ---- */

  useEffect(() => { dispatch({ type: 'enter', i: s.i }); }, [s.i]);

  /* ---- the meter ---- */

  const banked = useMemo(() => {
    const upTo = frame?.ordinal ?? 0;
    return Object.entries(s.awarded)
      .filter(([ord]) => Number(ord) <= upTo)
      .reduce((n, [, v]) => n + v, 0);
  }, [s.awarded, frame?.ordinal]);

  // A decision that has not been committed is PENDING: the rail previews where
  // it could reach, dashed, and says nothing about why. Everything else shows
  // what was actually awarded on this frame, with the clause that earned it.
  const open = isDecision && !s.locked;
  const awardedHere = frame && s.awarded[frame.ordinal] !== undefined
    ? s.awarded[frame.ordinal]
    : null;

  const meter = computeMeter({
    ceiling: lesson.judgmentCeiling,
    total: banked,
    pendingValue: open && frame?.type === 'decision' ? frame.judgmentDelta.value : null,
    awardedHere,
    // Withheld while the question is open — showing the frame's reason early
    // would tell the reader what the right answer rewards.
    reason: open ? null : (frame ? s.reasons[frame.ordinal] ?? null : null),
    isComplete: frame?.type === 'complete',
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

  const breakdown = useMemo(
    () =>
      frames
        .filter((f) => s.awarded[f.ordinal] !== undefined && s.awarded[f.ordinal] !== 0)
        .map((f) => ({
          label: s.reasons[f.ordinal] ?? f.act,
          value: `${s.awarded[f.ordinal] > 0 ? '+' : ''}${s.awarded[f.ordinal]}`,
        })),
    [frames, s.awarded, s.reasons],
  );

  const total = Object.values(s.awarded).reduce((n, v) => n + v, 0);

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
    <div className="cx-player" data-aspect={s.aspect}>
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
          <JudgmentGutter
            meter={meter}
            ceiling={lesson.judgmentCeiling}
            isComplete={frame.type === 'complete'}
          />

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
              <div
                className="cx-stage"
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
              >
                <InlineRail meter={meter} />

                {/* `key` restarts the enter transition on every frame change. */}
                <div className="cx-stage-inner" key={frame.ordinal}>
                  <FrameBody
                    frame={frame}
                    aspect={s.aspect}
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
                <button
                  type="button"
                  className="cx-aspect"
                  onClick={() =>
                    dispatch({ type: 'aspect', value: s.aspect === '16:9' ? '9:16' : '16:9' })
                  }
                >
                  {s.aspect}
                </button>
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
