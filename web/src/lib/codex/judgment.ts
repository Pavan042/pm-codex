/**
 * Where the judgment meter's numbers come from.
 *
 * ============================================================================
 * THIS IS THE FILE TO EDIT IF THE SCORING FEELS WRONG.
 * ============================================================================
 *
 * The design handoff shows a lesson whose judgment deltas are hand-authored per
 * frame. None of the 27 lessons in this curriculum carry that data yet, and
 * hand-authoring 27 lessons before anything can be seen on screen is the wrong
 * order to do the work in. So deltas are DERIVED from the shape a lesson
 * already has, using the rules below, and any lesson may later override the
 * derivation by carrying its own deltas (see `authoredDeltas`).
 *
 * The derivation is modelled on lesson 1 of the handoff, which scores four
 * moments and nothing else:
 *
 *     first scene      +5   "you read the setup"
 *     first evidence   -4   "the number was there to be read"
 *     the decision     +8   awarded on the reader's choice
 *     last evidence   +10   "story closed"
 *
 * Three of those four are awarded simply for ARRIVING at the frame. That is not
 * an oversight in the design — the meter is mostly the story's own rhythm, and
 * exactly one moment in a lesson depends on what the reader actually did. That
 * one moment is the decision, which is the point of the whole player.
 *
 * To change how lessons score, edit `RULES` and `DECISION_SCORING`. Nothing
 * else reads these numbers.
 */
import type { CodexFrame, JudgmentDelta } from './types';

/**
 * The four scoring moments, in the order they are looked for.
 *
 * `find` picks the frame each rule attaches to, out of the frames that no
 * earlier rule has claimed. A rule that finds nothing is skipped silently — a
 * lesson with no evidence frames simply scores in fewer places.
 */
export const RULES: {
  id: string;
  value: number;
  reason: string;
  awardedOn: JudgmentDelta['awardedOn'];
  find: (frames: CodexFrame[], claimed: Set<number>) => CodexFrame | undefined;
}[] = [
  {
    id: 'setup',
    value: 5,
    reason: 'you read the setup',
    awardedOn: 'enter',
    find: (frames, claimed) =>
      frames.find((f) => f.type === 'scene' && !claimed.has(f.ordinal)),
  },
  {
    id: 'missed-signal',
    value: -4,
    reason: 'the number was there to be read',
    awardedOn: 'enter',
    find: (frames, claimed) =>
      frames.find((f) => f.type === 'evidence' && !claimed.has(f.ordinal)),
  },
  {
    id: 'the-call',
    value: 8,
    reason: 'you read the evidence, not the label',
    awardedOn: 'choice',
    find: (frames, claimed) =>
      frames.find((f) => f.type === 'decision' && !claimed.has(f.ordinal)),
  },
  {
    id: 'closed',
    value: 10,
    reason: 'story closed',
    awardedOn: 'enter',
    // The last evidence frame is where a lesson shows what the change did. If a
    // lesson has only one, it was already claimed above, so fall back to the
    // principle — the other place a lesson lands its point.
    find: (frames, claimed) => {
      const evidence = [...frames].reverse().find(
        (f) => f.type === 'evidence' && !claimed.has(f.ordinal),
      );
      if (evidence) return evidence;
      return [...frames].reverse().find(
        (f) => (f.type === 'principle' || f.type === 'framework') && !claimed.has(f.ordinal),
      );
    },
  },
];

/**
 * How a decision frame's delta responds to the reader's actual choice.
 *
 * The handoff is emphatic that the player never marks an answer right or wrong
 * — the frames that follow do that work. So this awards the full delta for a
 * choice that reads the evidence and nothing for one that does not, and lets
 * the option's own follow-up line carry the acknowledgement. The reader sees a
 * meter that did or did not move, and a sentence; never a tick or a cross.
 */
export const DECISION_SCORING = {
  /** Multiplier on the frame's delta when the chosen option reads the evidence. */
  correct: 1,
  /** ...and when it does not. Zero, deliberately: an unearned gain is a lie. */
  incorrect: 0,
};

/**
 * The clause shown under the rail once a decision is committed.
 *
 * NOT the option's `followUp`, even though the schema offers that slot for it.
 * This curriculum's options carry feedback written for the previous reader,
 * which opens with a verdict — "Right. They can't see a banner..." — and the
 * handoff is emphatic that the player never marks an answer right or wrong:
 * the frames that follow do that work. A rail that announces the verdict
 * collapses the mechanic one frame early.
 *
 * So the rail gets a short clause in the design's own voice. `correct: null`
 * means "use the frame's own authored reason".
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

  const claimed = new Set<number>();
  const deltas = new Map<number, JudgmentDelta>();

  for (const rule of RULES) {
    const frame = rule.find(frames, claimed);
    if (!frame) continue;
    claimed.add(frame.ordinal);
    deltas.set(frame.ordinal, {
      value: rule.value,
      reason: rule.reason,
      awardedOn: rule.awardedOn,
    });
  }

  return frames.map((f) =>
    deltas.has(f.ordinal) ? ({ ...f, judgmentDelta: deltas.get(f.ordinal) } as CodexFrame) : f,
  );
}

/**
 * The top of the meter's scale.
 *
 * Per the schema: the sum of the positive deltas, rounded up to a multiple of
 * ten. Losses are not subtracted from the ceiling — the scale shows what was
 * available to earn, not what remains.
 */
export function judgmentCeiling(frames: CodexFrame[]): number {
  const gains = frames.reduce(
    (n, f) => n + Math.max(0, f.judgmentDelta?.value ?? 0),
    0,
  );
  return Math.max(10, Math.ceil(gains / 10) * 10);
}

/** The three labels beside the rail: 0 at the bottom, half, ceiling at the top. */
export function scaleMarks(ceiling: number): [number, number, number] {
  return [ceiling, Math.round(ceiling / 2), 0];
}
