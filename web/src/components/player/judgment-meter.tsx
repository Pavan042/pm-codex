/**
 * The judgment meter — the story's standing.
 *
 * The v5 player is full-screen, so the meter lives in the top bar as one pill
 * (see `MeterPill`). The scale's maths is unchanged from the paper version.
 *
 * THE RAIL IS BIPOLAR. Zero sits wherever it falls between the lesson's low and
 * high, gains fill upward from it in amber, losses downward in coral. A rail
 * that could only fill from the bottom was the reason this meter used to sit
 * still: it cannot show a story going wrong, and going wrong is the middle act
 * of every lesson here.
 *
 * EVERY presentation reads one computed object. The old gutter, inline rail and
 * top-bar pill used to each derive their own colours, and they disagreed:
 * eleven frames into lesson 1 the rail was amber for a gain while the number
 * beside it was greyed out as "unscored". Two questions are being asked — what
 * this frame DID (the rail) and where the meter STANDS (the number) — so
 * `computeMeter` answers both, once.
 */
import type { MeterRange } from '@/lib/codex/judgment';
import { railFraction } from '@/lib/codex/judgment';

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

/**
 * The meter in the v5 player: one pill in the top bar.
 *
 * The full-screen player has no paper to put a gutter on, so the rail shrinks
 * to a short bipolar track inside the pill: zero tick in the middle of the
 * lesson's range, gains filling one way and losses the other. The chip under
 * the pill is the move this frame made, and while a decision is open it shows
 * the stake, dashed, exactly as the old rail did. (The reason clause now lives
 * in the decision sheet's verdict, beside the reasoning it summarises.) Same `MeterState`, so every
 * number here is the one `computeMeter` already settled.
 *
 * `key={meter.value}` on the number restarts its bump animation whenever the
 * standing changes, which is the "the meter moving" motion BUILD.md allows.
 */
export function MeterPill({ meter }: { meter: MeterState }) {
  const box = fillBox(meter);
  const shown = meter.value > 0 ? `+${meter.value}` : `${meter.value}`;
  return (
    <div className="cx-meter" data-tone={meter.tone} data-sign={meter.sign}>
      <span className="cx-meter-pill">
        <svg className="cx-meter-bolt" viewBox="0 0 16 16" aria-hidden>
          <path d="M9.2 1 3 9.1h4.3L6.6 15 13 6.8H8.6L9.2 1Z" fill="currentColor" />
        </svg>
        <span className="cx-meter-label">Judgment</span>
        <span className="cx-meter-track" aria-hidden>
          <span className="cx-meter-zero" style={{ left: `${meter.zero * 100}%` }} />
          <i style={{ left: `${box.bottom * 100}%`, width: `${box.height * 100}%` }} />
        </span>
        <b className="cx-meter-value" key={meter.value}>{shown}</b>
        <span className="sr-only"> judgment</span>
      </span>
      {meter.chip && (
        <span className="cx-meter-chip" key={`${meter.chip}${meter.sign}`} aria-hidden>
          {meter.chip}
        </span>
      )}
    </div>
  );
}
