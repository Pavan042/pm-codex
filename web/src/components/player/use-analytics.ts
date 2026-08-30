'use client';

/**
 * What the player reports, and when.
 *
 * Kept out of player.tsx deliberately. Instrumentation grows — a question gets
 * asked, an event gets added — and threading that through a component whose job
 * is progression means every future analytics change edits the file that must
 * not break. Here it is one import and one call.
 *
 * EVERY EVENT FIRES AT MOST ONCE PER LESSON. That is the whole difficulty. The
 * player re-renders on each frame, each selection and each resize, and an effect
 * that merely depends on `i` would report `lesson_open` again every time the
 * reader walked backwards. Each event has a ref that latches, and the refs reset
 * only when the lesson id changes.
 *
 * The timings are the part worth having. `deliberation_ms` and `changed_mind`
 * together say whether a decision was sat with or clicked through, which is the
 * one thing the meter itself cannot tell you.
 */
import { useEffect, useRef, type RefObject } from 'react';
import { record } from '@/lib/analytics';
import type { CodexLesson } from '@/lib/codex/types';

/** The latches and timings for one reading. */
function fresh() {
  return {
    opened: false,
    milestones: new Set<number>(),
    decisionSeen: false,
    committed: false,
    completed: false,
    abandoned: false,
    furthest: 0,
    openedAt: 0,
    decisionAt: 0,
    picks: 0,
    lastPick: null as string | null,
  };
}

/** How far the story's authored meter travels, low to high. */
function swingOf(lesson: CodexLesson): number {
  const values = lesson.frames.map((f) => f.storyMeter);
  return values.length ? Math.max(...values) - Math.min(...values) : 0;
}

export function useLessonAnalytics({
  lesson, i, ready, resumedRef, selected, locked, chosenCorrect, value,
}: {
  lesson: CodexLesson;
  /** Current frame index. */
  i: number;
  /** False until saved progress has been read back — nothing reports before it. */
  ready: boolean;
  /**
   * Whether that saved progress put the reader past frame one.
   *
   * A ref, not a value, because it is read exactly once — at the moment
   * `lesson_open` fires — and a ref read during render is both a lint error and
   * a real hazard: the value is set by the hydrate effect, so during the render
   * that first sees `ready` it may not be there yet.
   */
  resumedRef: RefObject<boolean>;
  /** The current frame's pending pick. */
  selected: string | null;
  /** Whether the decision on THIS frame is committed. */
  locked: boolean;
  /** Whether the committed call read the evidence. Null until one is made. */
  chosenCorrect: boolean | null;
  /** What the meter currently reads. */
  value: number;
}) {
  const frames = lesson.frames;
  const total = frames.length;
  const frame = frames[i];

  const state = useRef(fresh());

  /*
   * A fresh lesson is a fresh set of latches — otherwise reading a second
   * lesson in the same session would report nothing at all, every event having
   * already fired for the first.
   *
   * An EFFECT, not a check during render. Reading a ref while rendering is a
   * hazard React lints against, and it is unnecessary here: this effect is
   * declared before every effect that reads the latches, so on the render where
   * the lesson changes it runs first. The abandon cleanup below still runs
   * before it, which is the order that matters — the reader who left is
   * recorded against the lesson they left, not the one they opened.
   */
  useEffect(() => {
    state.current = fresh();
  }, [lesson.id]);

  /* ---- opening ---- */

  useEffect(() => {
    const st = state.current;
    if (!ready || st.opened) return;
    st.opened = true;
    st.openedAt = performance.now();
    record({
      name: 'lesson_open',
      lesson_id: lesson.id,
      lesson_title: lesson.title,
      volume: lesson.volume ?? null,
      shape: lesson.shape ?? null,
      depth: lesson.depth ?? null,
      frame_count: total,
      resumed: resumedRef.current,
    });
  }, [ready, resumedRef, lesson.id, lesson.title, lesson.volume, lesson.shape, lesson.depth, total]);

  /* ---- progress, the decision, and the close ---- */

  useEffect(() => {
    const st = state.current;
    if (!ready || !st.opened || !frame) return;

    st.furthest = Math.max(st.furthest, i + 1);

    // Milestones rather than a frame_view each: four points describe the
    // drop-off curve that sixteen would, at a quarter of the volume. Measured
    // on FURTHEST reached, so walking back and forward cannot re-fire one.
    const percent = Math.floor((st.furthest / total) * 100);
    for (const mark of [25, 50, 75] as const) {
      if (percent >= mark && !st.milestones.has(mark)) {
        st.milestones.add(mark);
        record({
          name: 'lesson_progress',
          lesson_id: lesson.id,
          percent: mark,
          frame_ordinal: frame.ordinal,
        });
      }
    }

    if (frame.type === 'decision' && !st.decisionSeen) {
      st.decisionSeen = true;
      st.decisionAt = performance.now();
      record({
        name: 'decision_view',
        lesson_id: lesson.id,
        option_count: frame.options.length,
        time_to_reach_ms: Math.round(st.decisionAt - st.openedAt),
      });
    }

    if (frame.type === 'complete' && !st.completed) {
      st.completed = true;
      record({
        name: 'lesson_complete',
        lesson_id: lesson.id,
        final_score: value,
        swing: swingOf(lesson),
        decision_correct: chosenCorrect,
        frames_read: st.furthest,
      });
    }
  }, [ready, i, frame, total, lesson, value, chosenCorrect]);

  /* ---- the call ---- */

  // Counted here rather than at commit: by the time the reader commits, only
  // the winning option is still in state, so "did they change their mind" has
  // to be observed while they are changing it.
  useEffect(() => {
    const st = state.current;
    if (selected && selected !== st.lastPick) {
      st.lastPick = selected;
      st.picks += 1;
    }
  }, [selected]);

  useEffect(() => {
    const st = state.current;
    if (!locked || st.committed || frame?.type !== 'decision') return;
    const chosen = selected ?? st.lastPick;
    if (!chosen) return;
    st.committed = true;
    record({
      name: 'decision_commit',
      lesson_id: lesson.id,
      option_id: chosen,
      correct: chosenCorrect ?? false,
      deliberation_ms: Math.round(performance.now() - st.decisionAt),
      changed_mind: st.picks > 1,
    });
  }, [locked, frame, selected, chosenCorrect, lesson.id]);

  /* ---- leaving early ---- */

  /*
   * Abandonment is reported on `pagehide`, not on unmount.
   *
   * Closing a tab, following a link away, or backgrounding on a phone never
   * runs a React cleanup, which is exactly how most reading actually ends —
   * instrumenting the unmount alone would report abandonment only for readers
   * who politely navigated within the app, i.e. the ones who did not really
   * leave. The unmount path is kept as well for that in-app case, and the latch
   * makes the two safe to have at once.
   */
  useEffect(() => {
    if (!ready) return;

    const leave = () => {
      const st = state.current;
      if (!st.opened || st.completed || st.abandoned) return;
      st.abandoned = true;
      record({
        name: 'lesson_abandon',
        lesson_id: lesson.id,
        last_frame: st.furthest,
        percent: Math.floor((st.furthest / total) * 100),
      });
    };

    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, [ready, lesson.id, total]);
}
