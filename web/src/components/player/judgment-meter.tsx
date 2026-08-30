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
 * Both presentations are driven from one computed object so they can never
 * disagree about what the number is.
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
  /** Colours the fill and the chip. */
  sign: 'gain' | 'loss' | 'closing' | 'pending' | 'none';
  /** The move since the previous frame, if any. */
  chip: string | null;
  /** The clause under the rail. */
  reason: string | null;
};

export function computeMeter({
  value, delta, range, pending, previewValue, isComplete, reason,
}: {
  value: number;
  /**
   * The move this frame represents — passed in, not derived.
   *
   * The player decides what a frame's move MEANS: on an ordinary frame it is
   * the story's step, on a committed decision it is the reader's bonus and
   * nothing else. Deriving it here from the previous value produced a chip that
   * was the two blended together.
   */
  delta: number;
  range: MeterRange;
  /** True on a decision the reader has not committed yet. */
  pending: boolean;
  /** Where a correct call would reach. Previewed dashed while pending. */
  previewValue?: number;
  /** The last frame. Closes the rail in green, per the handoff. */
  isComplete?: boolean;
  reason: string | null;
}): MeterState {
  const shown = pending && previewValue !== undefined ? previewValue : value;

  /*
   * A frame that does not MOVE the meter is still standing somewhere.
   *
   * The sign used to fall through to 'none' — a grey rail — whenever delta was
   * zero, and most lessons end by repeating the previous frame's value. So the
   * rail turned grey at the exact moment of completion, after a whole lesson of
   * amber. Colour follows the movement when there is one and the VALUE when
   * there is not; only a true zero is neutral.
   */
  const sign: MeterState['sign'] = pending
    ? 'pending'
    : isComplete && value >= 0
      ? 'closing'
      : delta < 0 || (delta === 0 && value < 0)
        ? 'loss'
        : delta > 0 || (delta === 0 && value > 0)
          ? 'gain'
          : 'none';

  return {
    value,
    zero: railFraction(0, range),
    at: railFraction(shown, range),
    sign,
    chip: pending
      ? `+${(previewValue ?? value) - value}?`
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
export function JudgmentGutter({
  meter, range, isComplete,
}: {
  meter: MeterState;
  range: MeterRange;
  isComplete: boolean;
}) {
  const marks = scaleMarks(range);
  const box = fillBox(meter);
  const state = isComplete ? 'complete' : meter.value === 0 ? 'unscored' : 'scored';

  return (
    <div className="cx-gutter">
      <div className="cx-gutter-label">Judgment</div>
      <div className="cx-total" data-state={state} data-sign={meter.value < 0 ? 'loss' : undefined}>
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
            style={{ bottom: `${meter.at * 100}%` }}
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
    <span className="cx-total-pill" data-sign={meter.value < 0 ? 'loss' : meter.value > 0 ? 'gain' : undefined}>
      <i />
      {meter.value > 0 ? `+${meter.value}` : meter.value}
      <span className="sr-only"> judgment</span>
    </span>
  );
}
