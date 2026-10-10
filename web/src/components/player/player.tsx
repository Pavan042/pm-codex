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
import {
  useCallback, useEffect, useMemo, useReducer, useRef, useSyncExternalStore,
} from 'react';
import { useRouter } from 'next/navigation';
import { readReturn, serverReturn, subscribeReturn } from '@/lib/return-to';
import type { CodexLesson } from '@/lib/codex/types';
import { DECISION_BONUS, DECISION_REASONS, decisionBonus } from '@/lib/codex/judgment';
import { topicSlug } from '@/lib/codex/taxonomy';
import { Arrow, FrameBackdrop, FrameBody, backdropKey, prefetchFrameArt } from './frames';
import { useLessonAnalytics } from './use-analytics';
import { MeterPill, computeMeter } from './judgment-meter';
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
  ready: false, i: 0, selected: null, locked: false, choices: {}, aspect: '16:9',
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

      case 'aspect':
        return { ...s, aspect: a.value };

      case 'restart':
        return { ...initial(), aspect: s.aspect };
    }
  };
}

export type PlayerProps = {
  lesson: CodexLesson;
  /** Where the back control and Esc go when nothing better is known. */
  homeHref: string;
  /** What the back control calls that destination. */
  homeLabel?: string;
  /**
   * Whether a remembered listing page may override `homeHref`.
   *
   * The public lesson route sets this: a reader who opened the lesson from the
   * homepage goes back to the homepage, and one who came from the catalogue
   * goes back to the catalogue with its filters intact. The CMS preview does
   * not — its back control belongs to the CMS regardless of where the reviewer
   * has been on the public site. See lib/return-to.ts.
   */
  followReturnPath?: boolean;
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
  /**
   * Show the phone-view toggle. The CMS sets it, so a reviewer can see the
   * portrait layout (bottom sheets, stacked cover) inside a desktop window; a
   * reader's player simply follows the size of their screen.
   */
  showAspectToggle?: boolean;
};

export function LessonPlayer({
  lesson, homeHref, homeLabel = 'All lessons', followReturnPath = false,
  nextHref, progressScope = 'codex', showAspectToggle = false,
}: PlayerProps) {
  const router = useRouter();
  const reducer = useMemo(() => makeReducer(lesson), [lesson]);
  const [s, dispatch] = useReducer(reducer, undefined, initial);
  /** Whether saved progress put the reader past frame one. Read once, at hydrate. */
  const resumedRef = useRef(false);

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
    resumedRef.current = (saved.i ?? 0) > 0;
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

  /* ---- the next frame's art, fetched before it is asked for ---- */

  /*
   * One frame ahead and no further: a reader who stops on frame three should
   * not have paid for frames four through sixteen. The delay is what keeps this
   * out of the way — the current frame's own image is already requested by the
   * time effects run, and a beat of daylight means the prefetch queues behind it
   * rather than competing with it for the connection.
   *
   * A timer rather than requestAnimationFrame, deliberately. rAF is suspended
   * in a backgrounded tab, so a reader who opens a lesson in a background tab
   * and comes back to it would have got no prefetch at all — the one case where
   * there was the most idle time to use.
   */
  useEffect(() => {
    if (!s.ready) return;
    const id = window.setTimeout(() => prefetchFrameArt(frames[s.i + 1]), 250);
    return () => window.clearTimeout(id);
  }, [frames, s.i, s.ready]);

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

  /* ---- analytics ---- */

  /**
   * Reported from here rather than from the frames, because the frames do not
   * know where they sit in a reading. Everything this needs — whether the call
   * was committed, what the rail reads, whether the lesson was resumed — is
   * already computed above for the meter.
   */
  useLessonAnalytics({
    lesson,
    i: s.i,
    ready: s.ready,
    resumedRef,
    selected: s.selected,
    locked: s.locked,
    chosenCorrect: bonus.value === 0 ? null : bonus.value > 0,
    value: currentValue,
  });

  /* ---- controls ---- */

  const advance = useCallback(() => dispatch({ type: 'advance' }), []);
  const back = useCallback(() => dispatch({ type: 'back' }), []);
  /**
   * The back target: the page the reader actually came from, if one was
   * remembered, and otherwise the prop.
   *
   * `useSyncExternalStore` rather than an effect, because sessionStorage IS an
   * external store: it hands React a server snapshot (null) for the markup and
   * the real one on the client, which is what keeps hydration honest without a
   * render-then-correct pass.
   */
  const remembered = useSyncExternalStore(subscribeReturn, readReturn, serverReturn);
  const home = (followReturnPath && remembered) || { href: homeHref, label: homeLabel };

  const exit = useCallback(() => router.push(home.href), [router, home.href]);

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

  /*
   * What the finish screen recaps: the lesson's principle, named, so the reader
   * leaves with the one idea they can recall later (BUILD.md, "competence is
   * visible"). A lesson without a principle frame recaps its framework.
   */
  const recap = useMemo(() => {
    const principle = frames.find((f) => f.type === 'principle');
    if (principle?.type === 'principle') {
      // The eyebrow is the concept's name ("Survivorship bias") unless the
      // lesson has none, in which case it is the generic label and says nothing.
      const concept = principle.eyebrow !== 'Codex principle' ? principle.eyebrow : undefined;
      return { heading: principle.heading, detail: principle.takeaway ?? concept };
    }
    const framework = frames.find((f) => f.type === 'framework');
    if (framework?.type === 'framework') {
      return { heading: framework.name, detail: framework.rungs.map((r) => r.label).join(' · ') };
    }
    return null;
  }, [frames]);

  const lessonNo = lesson.number !== null ? `Lesson ${String(lesson.number).padStart(2, '0')}` : null;
  const lessonMeta = {
    label: [lessonNo, lesson.title].filter(Boolean).join(' · '),
    facts: [lessonNo, `${lesson.minutes} min`, lesson.depth].filter(Boolean) as string[],
  };

  /* The player takes keyboard focus on arrival, so arrows work without a click. */
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { rootRef.current?.focus({ preventScroll: true }); }, []);

  if (!frame) return null;

  /*
   * Tap-to-advance covers the stage, so it is only live on frames whose stage
   * is purely art. On frames with a sheet, a cover or a finish, invisible zones
   * would sit on top of that panel and eat its input (the old principle frame's
   * prose became unscrollable that way); their own controls do the advancing.
   */
  const TAPPABLE = new Set(['scene', 'evidence']);
  const tapZonesLive = TAPPABLE.has(frame.type);
  const counter = `${String(s.i + 1).padStart(2, '0')} / ${String(frames.length).padStart(2, '0')}`;
  const chrome = frame.type !== 'opening' && frame.type !== 'complete';

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className="site cx-player"
      data-aspect={s.aspect}
      aria-roledescription="lesson player"
      aria-label={lesson.title}
      style={{ '--topic': `var(--t-${topicSlug(String(lesson.topic))}, #2f5bd8)` } as React.CSSProperties}
    >
      <div
        className="cx-stage"
        data-frame={frame.type}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {/* Keyed by room, not by frame: same room, same picture, no flash. */}
        <FrameBackdrop key={backdropKey(frame)} frame={frame} aspect={s.aspect} />

        {tapZonesLive && (
          <>
            <button type="button" className="cx-tap" data-side="back"
                    aria-label="Previous frame" tabIndex={-1} onClick={back} />
            <button type="button" className="cx-tap" data-side="next"
                    aria-label="Next frame" tabIndex={-1} onClick={advance} />
          </>
        )}

        {/* `key` restarts the enter animations on every frame change. */}
        <div className="cx-layer" key={frame.ordinal}>
          <FrameBody
            frame={frame}
            aspect={s.aspect}
            lessonMeta={lessonMeta}
            onAdvance={advance}
            selected={s.selected}
            locked={s.locked}
            onSelect={(id) => dispatch({ type: 'select', id })}
            onCommit={() => dispatch({ type: 'commit' })}
            total={total}
            breakdown={breakdown}
            recap={recap}
            nextHref={nextHref ?? undefined}
            onRestart={() => dispatch({ type: 'restart' })}
            onAllLessons={exit}
            allLessonsLabel={home.label}
          />
        </div>

        {/* ---- top bar: exit, progress, judgment ---- */}
        <div className="cx-top" data-ceiling>
          <button type="button" className="cx-x" onClick={exit} aria-label={`Back to ${home.label}`}
                  title={`Back to ${home.label} (Esc)`}>
            <svg viewBox="0 0 16 16" aria-hidden>
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
          <div className="cx-prog" role="progressbar" aria-valuenow={s.i + 1}
               aria-valuemin={1} aria-valuemax={frames.length}
               aria-label={`Frame ${s.i + 1} of ${frames.length}`}>
            {frames.map((f, i) => (
              <i
                key={f.ordinal}
                data-read={i <= s.i ? 'true' : undefined}
                data-decision={f.type === 'decision' ? 'true' : undefined}
              />
            ))}
          </div>
          <MeterPill meter={meter} />
        </div>
        {chrome && (
          <p className="cx-where" data-ceiling>
            <span data-decision={isDecision ? 'true' : undefined}>{frame.act}</span>
            {lessonMeta.label}
          </p>
        )}

        {/* ---- bottom: hint on the first frame, then counter and arrows ---- */}
        {s.i === 0 && (
          <p className="cx-hint">
            <span className="cx-hint-keys"><kbd>&larr;</kbd><kbd>&rarr;</kbd> to move through the story</span>
            <span className="cx-hint-touch">Swipe or use the arrows to move through the story</span>
          </p>
        )}
        <div className="cx-nav">
          {showAspectToggle && (
            <button
              type="button"
              className="cx-aspect"
              aria-pressed={s.aspect === '9:16'}
              onClick={() => dispatch({ type: 'aspect', value: s.aspect === '16:9' ? '9:16' : '16:9' })}
            >
              {s.aspect === '9:16' ? 'Full view' : 'Phone view'}
            </button>
          )}
          <span className="cx-count">{counter}</span>
          <button type="button" className="cx-navbtn" onClick={back} disabled={s.i === 0}
                  aria-label="Previous frame">
            <Arrow />
          </button>
          <button
            type="button"
            className="cx-navbtn"
            data-primary="true"
            onClick={advance}
            disabled={isLast || (isDecision && !s.locked)}
            aria-label={isDecision && !s.locked ? 'Next frame (make your call first)' : 'Next frame'}
          >
            <Arrow />
          </button>
        </div>
      </div>
    </div>
  );
}
