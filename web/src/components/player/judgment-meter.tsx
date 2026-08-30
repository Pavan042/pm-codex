/**
 * The judgment meter — the story's standing, drawn on the paper.
 *
 * The handoff is deliberate about this living OUTSIDE the artwork: everything
 * inside the 16:9 belongs to the fiction, and a meter inside the frame both
 * occluded the illustration and had no room for a scale. Below 1024px there is
 * no gutter to live in, so it collapses to a thin rail on the frame's inside
 * edge plus a pill in the top bar — same numbers, two presentations.
 *
 * THE RAIL IS BIPOLAR. Zero sits wherever it falls between the lesson's low and
 * high, gains fill upward from it in amber, losses downward in coral. A rail
 * that could only fill from the bottom was the reason this meter used to sit
 * still: it cannot show a story going wrong, and going wrong is the middle act
 * of every lesson here.
 *
 * EVERY presentation reads one computed object. The gutter, the inline rail and
 * the top-bar pill used to each derive their own colours, and they disagreed:
 * eleven frames into lesson 1 the rail was amber for a gain while the number
 * beside it was greyed out as "unscored". Two questions are being asked — what
 * this frame DID (the rail) and where the meter STANDS (the number) — so
 * `computeMeter` answers both, once.
 */
import type { MeterRange } from '@/lib/codex/judgment';
import { railFraction, scaleMarks } from '@/lib/codex/judgment';

export type MeterState = {
  /** The displayed value: this frame's story meter plus the reader's bonus. */
  value: number;
  /** Where the zero line sits, as a fraction from the bottom of the rail. */
  zero: number;
  /** Where the value sits, as a fraction from the bottom of the rail. */
  at: number;
  /** Where the delta chip sits: `at`, held inside the rail. See CHIP_INSET. */
  chipAt: number;
  /** Colours the rail and the chip — about the MOVE this frame made. */
  sign: 'gain' | 'loss' | 'closing' | 'pending' | 'none';
  /** Colours the running number — about WHERE the meter now stands. */
  tone: 'idle' | 'live' | 'negative' | 'closing';
  /** The move this frame made, formatted. Null when it did not move. */
  chip: string | null;
  /** The clause under the rail. */
  reason: string | null;
};

/**
 * The rail's colour: what this frame DID.
 *
 * Early returns rather than the nested ternary this replaces. That expression
 * was five levels deep and had already hidden one bug — a `delta === 0`
 * fallthrough that turned the rail grey at the exact moment of completion,
 * because most lessons end by repeating the previous frame's value.
 */
function railSign(
  { delta, value, pending, isComplete }:
  { delta: number; value: number; pending: boolean; isComplete: boolean },
): MeterState['sign'] {
  if (pending) return 'pending';
  if (isComplete && value >= 0) return 'closing';
  if (delta < 0) return 'loss';
  if (delta > 0) return 'gain';
  // A frame that did not move the meter is still standing somewhere.
  if (value < 0) return 'loss';
  if (value > 0) return 'gain';
  return 'none';
}

/**
 * The number's colour: WHERE the meter stands.
 *
 * Deliberately a different question from the rail's. A frame can be a step
 * backwards (coral rail) while the reader is still well above the line (ink
 * number), and both statements are true at once.
 *
 * `idle` is only the opening frame. A story legitimately passes back through
 * zero mid-lesson — lesson 1 does at frame 11 — and greying the number there
 * said "nothing has happened yet" eleven frames in, while the rail beside it
 * was amber. Zero is a position on the scale, not an absence of one.
 */
function numberTone(
  { value, atStart, isComplete }:
  { value: number; atStart: boolean; isComplete: boolean },
): MeterState['tone'] {
  if (isComplete) return 'closing';
  if (value < 0) return 'negative';
  if (atStart && value === 0) return 'idle';
  return 'live';
}

/**
 * How close the delta chip may come to either end of the rail.
 *
 * The chip is centred on its position (`translateY(-50%)`), so at `at === 1` half
 * of it hangs above the track — where it lands on top of the running total and
 * the two numbers overlap. A reader who calls the decision right in a lesson
 * that already peaks at +12 reaches the ceiling exactly, so this is the ordinary
 * best case rather than an edge one, and the same applies at the floor.
 *
 * The chip is a label ON the rail, not a second reading OF it: the fill and the
 * scale already say the value has topped out, so pinning the label just inside
 * the end loses nothing.
 */
const CHIP_INSET = 0.045;

export function computeMeter({
  value, delta, range, pending, previewValue, isComplete = false, atStart = false, reason,
}: {
  value: number;
  /**
   * The move this frame represents — passed in, not derived.
   *
   * The player decides what a frame's move MEANS: on an ordinary frame it is
   * the story's step, on a committed decision it is the reader's bonus and
   * nothing else. Deriving it here produced a chip that was the two blended.
   */
  delta: number;
  range: MeterRange;
  /** True on a decision the reader has not committed yet. */
  pending: boolean;
  /** Where a correct call would reach. Required when `pending`. */
  previewValue?: number;
  isComplete?: boolean;
  /** The first frame, where a zero really does mean "not started". */
  atStart?: boolean;
  reason: string | null;
}): MeterState {
  // Pending without a preview would silently render "+0?" — say so instead.
  if (pending && previewValue === undefined) {
    throw new Error('computeMeter: a pending decision needs previewValue.');
  }

  const shown = pending ? (previewValue as number) : value;
  const stake = pending ? (previewValue as number) - value : 0;

  return {
    value,
    zero: railFraction(0, range),
    at: railFraction(shown, range),
    chipAt: Math.min(1 - CHIP_INSET, Math.max(CHIP_INSET, railFraction(shown, range))),
    sign: railSign({ delta, value, pending, isComplete }),
    tone: numberTone({ value, atStart, isComplete }),
    chip: pending
      ? `${stake > 0 ? '+' : ''}${stake}?`
      : delta === 0 ? null : `${delta > 0 ? '+' : ''}${delta}`,
    reason,
  };
}

/**
 * Geometry for the fill, which grows from the zero line rather than the floor.
 *
 * Returned as `bottom`/`height` fractions so the caller can hand them straight
 * to CSS percentages and let the transition animate the height.
 */
function fillBox(m: MeterState): { bottom: number; height: number } {
  const lo = Math.min(m.zero, m.at);
  return { bottom: lo, height: Math.abs(m.at - m.zero) };
}

/** The desktop gutter: label, running value, rail, scale marks, reason line. */
export function JudgmentGutter({ meter, range }: { meter: MeterState; range: MeterRange }) {
  const marks = scaleMarks(range);
  const box = fillBox(meter);

  return (
    <div className="cx-gutter">
      <div className="cx-gutter-label">Judgment</div>
      <div className="cx-total" data-tone={meter.tone}>
        {meter.value > 0 ? `+${meter.value}` : meter.value}
      </div>

      <div className="cx-rail">
        <div className="cx-rail-track" />

        {/* The zero line: the rail's only fixed landmark, so the reader can see
            at a glance whether the story is above or below water. */}
        <div className="cx-rail-zero" style={{ bottom: `${meter.zero * 100}%` }} />

        <div
          className="cx-rail-fill"
          data-sign={meter.sign}
          style={{ bottom: `${box.bottom * 100}%`, height: `${box.height * 100}%` }}
        />

        {meter.chip && (
          <span
            className="cx-delta-chip"
            data-sign={meter.sign}
            data-animate={meter.sign === 'pending' ? undefined : 'true'}
            style={{ bottom: `${meter.chipAt * 100}%` }}
          >
            {meter.chip}
          </span>
        )}

        <span className="cx-scale" style={{ top: 0 }}>+{marks.top}</span>
        <span className="cx-scale" style={{ bottom: `${meter.zero * 100}%` }}>{marks.zero}</span>
        <span className="cx-scale" style={{ bottom: 0 }}>{marks.bottom}</span>
      </div>

      {meter.reason && (
        <p className="cx-reason" data-sign={meter.sign === 'loss' ? 'loss' : 'gain'}>
          {meter.reason}
        </p>
      )}
    </div>
  );
}

/** Below 1024px: a thin rail inside the frame's left edge. */
export function InlineRail({ meter }: { meter: MeterState }) {
  const box = fillBox(meter);
  return (
    <div className="cx-inline-rail" aria-hidden>
      <span className="cx-inline-zero" style={{ bottom: `${meter.zero * 100}%` }} />
      <i
        data-sign={meter.sign}
        style={{ bottom: `${box.bottom * 100}%`, height: `${box.height * 100}%` }}
      />
    </div>
  );
}

/** ...and the running value as a pill in the mobile top bar. */
export function TotalPill({ meter }: { meter: MeterState }) {
  return (
    <span className="cx-total-pill" data-tone={meter.tone} data-sign={meter.sign}>
      <i />
      {meter.value > 0 ? `+${meter.value}` : meter.value}
      <span className="sr-only"> judgment</span>
    </span>
  );
}
