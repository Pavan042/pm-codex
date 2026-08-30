/**
 * Where the judgment meter's numbers come from.
 *
 * ============================================================================
 * THIS IS THE FILE TO EDIT IF THE SCORING FEELS WRONG.
 * ============================================================================
 *
 * The design handoff shows a lesson whose deltas are hand-authored per frame.
 * None of the lessons in this curriculum carry that data, so deltas are DERIVED
 * from the shape a lesson already has, using the rules below. Any lesson may
 * later override the derivation by carrying its own deltas.
 *
 * THE RULE THE WHOLE THING OBEYS: the reader can see why the number moved.
 *
 * The first version of this file modelled the handoff's own lesson literally —
 * +5 on arriving at the setup, −4 on arriving at the first evidence frame, +8
 * for the call, +10 on arriving at the end. Three problems, all of which a
 * reader feels immediately:
 *
 *   1. The rail could never fill. The scale was drawn to the positives rounded
 *      up to a ten (30) while the most anyone could reach was 19, so a perfect
 *      read still finished the lesson two-thirds up a bar.
 *
 *   2. The −4 was unearned. It landed for ARRIVING at a frame, under a reason
 *      line that said the number "was there to be read" — blaming the reader
 *      for missing something they were never given a chance to act on.
 *
 *   3. It moved four times in sixteen frames, so most of a lesson felt inert.
 *
 * So the meter now works one way, and it can be said in a sentence: YOU EARN
 * JUDGMENT FOR THE THINGS THE LESSON SHOWS YOU, AND THE CALL IS THE ONLY THING
 * YOU CAN GET WRONG. Everything awarded on entering a frame is a gain; the
 * decision is the one delta that depends on the reader, and it is the only
 * place the meter can fall.
 *
 * To change the scoring, edit `RULES` and `DECISION_SCORING`. Nothing else in
 * the codebase reads these numbers — the shelf's "+N judgment" and the
 * homepage's explainer are both computed from this file.
 */
import type { CodexFrame, JudgmentDelta } from './types';

export type ScoringRule = {
  id: string;
  /** Shown on the homepage's "how a lesson runs" row. */
  label: string;
  value: number;
  reason: string;
  awardedOn: JudgmentDelta['awardedOn'];
  /** True = the first matching frame only. False = every matching frame. */
  once: boolean;
  match: (frame: CodexFrame) => boolean;
};

/**
 * The scoring moments, in priority order.
 *
 * A frame takes at most one delta: the first rule that matches it wins. Rules
 * are checked in this order for every frame, in reading order.
 */
export const RULES: ScoringRule[] = [
  {
    id: 'setup',
    label: 'The setup',
    value: 3,
    reason: 'you have the setup',
    awardedOn: 'enter',
    once: true,
    match: (f) => f.type === 'scene',
  },
  {
    // Not once. A lesson with three pieces of evidence is asking more of the
    // reader than one with a single chart, and the meter should say so — this
    // is also what makes the ceiling differ between lessons.
    id: 'evidence',
    label: 'The evidence',
    value: 4,
    reason: 'you read the evidence',
    awardedOn: 'enter',
    once: false,
    match: (f) => f.type === 'evidence',
  },
  {
    id: 'principle',
    label: 'The principle',
    value: 5,
    reason: 'the principle lands',
    awardedOn: 'enter',
    once: true,
    match: (f) => f.type === 'principle' || f.type === 'framework',
  },
  {
    // The only reader-dependent delta in a lesson, and deliberately the largest.
    id: 'call',
    label: 'You make the call',
    value: 8,
    reason: 'you read the evidence, not the label',
    awardedOn: 'choice',
    once: true,
    match: (f) => f.type === 'decision',
  },
];

/**
 * How a decision frame's delta responds to the reader's actual choice.
 *
 * A wrong call COSTS judgment rather than merely failing to earn it. That is
 * what makes this a judgment meter and not a progress bar: the only delta the
 * reader controls is the only one that can go backwards, so a falling rail
 * always means something they did.
 *
 * The handoff is still obeyed where it matters — nothing here marks the answer
 * right or wrong. The reader sees a number move and a clause; the frames that
 * follow do the explaining.
 */
export const DECISION_SCORING = {
  /** Multiplier on the frame's delta when the chosen option reads the evidence. */
  correct: 1,
  /** ...and when it does not. Negative: an unearned gain is a lie, and a
   *  nil result is indistinguishable from the meter being broken. */
  incorrect: -0.5,
};

/**
 * The clause shown under the rail once a decision is committed.
 *
 * NOT the option's `followUp`, even though the schema offers that slot for it.
 * This curriculum's options carry feedback written for the previous reader,
 * which opens with a verdict — "Right. They can't see a banner..." — and the
 * handoff is emphatic that the player never marks an answer right or wrong.
 * A rail that announces the verdict collapses the mechanic one frame early.
 *
 * `correct: null` means "use the frame's own authored reason".
 */
export const DECISION_REASONS = {
  correct: null as string | null,
  incorrect: 'you read it another way',
};

/** A lesson that carries its own deltas keyed by frame ordinal overrides all of the above. */
export type AuthoredDeltas = Record<number, JudgmentDelta>;

/**
 * Attach deltas to a lesson's frames.
 *
 * Returns new frame objects; the input is not mutated. Frames that score
 * nothing come back without a `judgmentDelta`, which is what the meter reads to
 * decide whether this frame moves the rail at all.
 */
export function applyJudgment(
  frames: CodexFrame[],
  authored?: AuthoredDeltas,
): CodexFrame[] {
  if (authored && Object.keys(authored).length > 0) {
    return frames.map((f) =>
      authored[f.ordinal] ? ({ ...f, judgmentDelta: authored[f.ordinal] } as CodexFrame) : f,
    );
  }

  const spent = new Set<string>();
  const deltas = new Map<number, JudgmentDelta>();

  for (const frame of frames) {
    for (const rule of RULES) {
      if (rule.once && spent.has(rule.id)) continue;
      if (!rule.match(frame)) continue;
      spent.add(rule.id);
      deltas.set(frame.ordinal, {
        value: rule.value,
        reason: rule.reason,
        awardedOn: rule.awardedOn,
      });
      break;                              // one delta per frame
    }
  }

  return frames.map((f) =>
    deltas.has(f.ordinal) ? ({ ...f, judgmentDelta: deltas.get(f.ordinal) } as CodexFrame) : f,
  );
}

/**
 * The top of the meter's scale — the most this lesson can award.
 *
 * DELIBERATELY NOT the schema's "sum of the positive deltas, rounded up to a
 * multiple of ten". That rounding is why the rail could never fill: it drew a
 * scale to 30 that nothing could reach. A reader who gets everything right
 * should end the lesson with a full bar, so the ceiling is exactly the maximum
 * reachable total and nothing else.
 */
export function judgmentCeiling(frames: CodexFrame[]): number {
  const best = frames.reduce((n, f) => n + Math.max(0, f.judgmentDelta?.value ?? 0), 0);
  return Math.max(1, best);
}

/** The three labels beside the rail: 0 at the bottom, half, ceiling at the top. */
export function scaleMarks(ceiling: number): [number, number, number] {
  return [ceiling, Math.round(ceiling / 2), 0];
}
