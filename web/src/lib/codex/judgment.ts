/**
 * The judgment meter.
 *
 * ============================================================================
 * THIS IS THE FILE TO EDIT IF THE SCORING FEELS WRONG.
 * ============================================================================
 *
 * WHAT THE METER IS: the standing of the judgment being exercised in the story,
 * frame by frame, bent by the call the reader makes at the decision.
 *
 * It is driven by `lesson_frames.meter`, which every one of these lessons
 * already carries and which was hand-authored per frame — it moves on 95% of
 * frame transitions and runs from −10 to +12 across the library. It rises as
 * the protagonist's read of the situation looks good, collapses when the
 * evidence turns, and recovers as they work out what actually happened. That is
 * the emotional arc of the lesson, already written down.
 *
 * WHAT IT USED TO BE, AND WHY THAT WAS WRONG. The first two versions scored the
 * READER — a handful of abstract moments (the setup, the evidence, the
 * principle, the call) that between them moved the rail three or four times in
 * sixteen frames. That is what the design handoff describes, and it is the right
 * model for a lesson whose deltas are authored to fit it. Applied to THIS
 * curriculum it discarded the per-frame meter entirely and left a bar that sat
 * still through most of a lesson: no screen-to-screen movement, none of the
 * emotional shape the author had already put in the data.
 *
 * So the story drives the rail, and the reader's call bends it:
 *
 *   displayed(frame) = frame.storyMeter + readerBonus
 *
 * `readerBonus` is 0 until the decision is committed, then `DECISION_BONUS`.
 * Because it is an offset rather than a one-off award, every frame AFTER the
 * call sits higher or lower for the rest of the lesson — the reader's judgment
 * visibly changes how the story lands, which is the mechanic the handoff is
 * built around, expressed through data this curriculum actually has.
 *
 * The rail is therefore BIPOLAR: zero in the middle, gains above in amber,
 * losses below in coral. A meter that can only fill upward cannot show a story
 * going wrong, and going wrong is what these lessons are about.
 */
import type { CodexFrame } from './types';

/**
 * What the reader's call is worth.
 *
 * A wrong call COSTS standing rather than merely failing to earn it — the only
 * delta the reader controls is the only one that can go backwards, so a falling
 * rail at the decision always means something they did.
 *
 * The handoff is still obeyed where it matters: nothing marks the answer right
 * or wrong. The reader sees the meter move and a clause; the frames that follow
 * do the explaining.
 */
export const DECISION_BONUS = {
  /** Applied when the chosen option reads the evidence. */
  correct: 8,
  /** ...and when it does not. */
  incorrect: -4,
};

/**
 * The clause shown under the rail once a decision is committed.
 *
 * NOT the option's `followUp`. This curriculum's options carry feedback written
 * for the previous reader, which opens with a verdict — "Right. They can't see
 * a banner..." — and a rail that announces the verdict collapses the mechanic
 * one frame early.
 *
 * `correct: null` means "use the decision frame's own authored reason".
 */
export const DECISION_REASONS = {
  correct: null as string | null,
  incorrect: 'you read it another way',
};

/** The reader's bonus for a given choice, in meter points. */
export function decisionBonus(readsEvidence: boolean): number {
  return readsEvidence ? DECISION_BONUS.correct : DECISION_BONUS.incorrect;
}

export type MeterRange = { min: number; max: number };

/**
 * The extent of the rail for one lesson.
 *
 * Drawn from the lesson's OWN authored range rather than a library-wide
 * constant, so a lesson that never dips far below zero does not waste half its
 * rail on empty space. Both ends are widened by the reader's bonus, because the
 * displayed value includes it and the rail must not clip at either extreme.
 *
 * Rounded outward to a multiple of `STEP` so the scale reads in round numbers
 * and two adjacent lessons do not draw visibly different rails for the sake of
 * one point.
 */
const STEP = 5;

export function meterRange(frames: CodexFrame[]): MeterRange {
  const values = frames.map((f) => f.storyMeter);
  const rawMax = Math.max(0, ...values) + Math.max(0, DECISION_BONUS.correct);
  const rawMin = Math.min(0, ...values) + Math.min(0, DECISION_BONUS.incorrect);

  return {
    max: Math.max(STEP, Math.ceil(rawMax / STEP) * STEP),
    min: Math.min(-STEP, Math.floor(rawMin / STEP) * STEP),
  };
}

/**
 * Where a value sits on the rail, as a fraction from the bottom.
 *
 * The zero line is wherever 0 falls between `min` and `max`, so it is NOT
 * necessarily the middle: a lesson that dips to −10 but climbs to +20 puts zero
 * a third of the way up, which is honest about the shape of that story.
 */
export function railFraction(value: number, range: MeterRange): number {
  const span = range.max - range.min;
  if (span <= 0) return 0;
  return Math.max(0, Math.min(1, (value - range.min) / span));
}

/** The three labels beside the rail: top, the zero line, bottom. */
export function scaleMarks(range: MeterRange): { top: number; zero: number; bottom: number } {
  return { top: range.max, zero: 0, bottom: range.min };
}
