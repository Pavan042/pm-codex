/**
 * The judgment meter — the reader's own state, drawn on the paper.
 *
 * The handoff is deliberate about this living OUTSIDE the artwork: everything
 * inside the 16:9 belongs to the fiction, and a meter inside the frame both
 * occluded the illustration and had no room for a scale. Below 1024px there is
 * no gutter to live in, so it collapses to a 5px rail on the frame's inside
 * edge plus a pill in the top bar — same numbers, two presentations.
 *
 * Both presentations are driven from one computed object (`useMeter`) so they
 * can never disagree about what the score is.
 */
import { scaleMarks } from '@/lib/codex/judgment';

export type MeterState = {
  /** Deltas actually banked, in award order. */
  total: number;
  /** Height of the fill as a fraction of the rail. */
  fraction: number;
  /** Colours the fill and the chip. */
  sign: 'gain' | 'loss' | 'closing' | 'pending' | 'none';
  /** The delta being shown at the top of the fill, if any. */
  chip: string | null;
  /** The clause under the rail. */
  reason: string | null;
};

/**
 * What the meter shows, from values the player has already decided.
 *
 * This function deliberately knows nothing about frames or locking. The player
 * owns that state, and an earlier version that re-derived it here got the one
 * case that matters wrong: it fell back to the decision frame's authored reason
 * while the question was still open, so the rail read "you read the evidence,
 * not the label" BEFORE the reader had answered — telling them what the right
 * answer rewards. Passing the semantics in makes that leak impossible to
 * reintroduce by accident.
 */
export function computeMeter({
  ceiling, total, pendingValue, awardedHere, reason, isComplete,
}: {
  ceiling: number;
  /** Deltas banked up to and including the current frame. */
  total: number;
  /** The current frame's delta while it is still un-committed, else null. */
  pendingValue: number | null;
  /** What the current frame actually awarded, once it has, else null. */
  awardedHere: number | null;
  /** The clause under the rail. Null while a decision is open. */
  reason: string | null;
  isComplete: boolean;
}): MeterState {
  const pending = pendingValue !== null;

  // A pending delta previews where the fill WOULD reach, dashed and unanimated.
  const shown = pending ? total + Math.max(0, pendingValue) : total;

  const sign: MeterState['sign'] = isComplete
    ? 'closing'
    : pending
      ? 'pending'
      : awardedHere !== null
        ? (awardedHere < 0 ? 'loss' : 'gain')
        : total > 0 ? 'gain' : 'none';

  return {
    total,
    fraction: ceiling > 0 ? Math.max(0, Math.min(1, shown / ceiling)) : 0,
    sign,
    chip: pending
      ? `+${pendingValue}?`
      : awardedHere !== null
        ? `${awardedHere > 0 ? '+' : ''}${awardedHere}`
        : null,
    reason,
  };
}

/** The desktop gutter: label, running total, rail, scale marks, reason line. */
export function JudgmentGutter({
  meter, ceiling, isComplete,
}: {
  meter: MeterState;
  ceiling: number;
  isComplete: boolean;
}) {
  const [top, mid, bottom] = scaleMarks(ceiling);
  const state = isComplete ? 'complete' : meter.total > 0 ? 'scored' : 'unscored';

  return (
    <div className="cx-gutter">
      <div className="cx-gutter-label">Judgment</div>
      <div className="cx-total" data-state={state}>
        {meter.total > 0 ? `+${meter.total}` : meter.total}
      </div>

      <div className="cx-rail">
        <div className="cx-rail-track" />
        <div
          className="cx-rail-fill"
          data-sign={meter.sign}
          style={{ height: `${meter.fraction * 100}%` }}
        />
        {meter.chip && (
          <span
            className="cx-delta-chip"
            data-sign={meter.sign}
            data-animate={meter.sign === 'pending' ? undefined : 'true'}
            style={{ bottom: `${meter.fraction * 100}%` }}
          >
            {meter.chip}
          </span>
        )}

        <span className="cx-scale" style={{ top: 0 }}>+{top}</span>
        <span className="cx-scale" style={{ top: '50%' }}>+{mid}</span>
        <span className="cx-scale" style={{ bottom: 0 }}>{bottom}</span>
      </div>

      {meter.reason && (
        <p
          className="cx-reason"
          data-sign={meter.sign === 'loss' ? 'loss' : meter.total > 0 ? 'gain' : undefined}
        >
          {meter.reason}
        </p>
      )}
    </div>
  );
}

/** Below 1024px: a 5px rail inside the frame's left edge. */
export function InlineRail({ meter }: { meter: MeterState }) {
  return (
    <div className="cx-inline-rail" aria-hidden>
      <i data-sign={meter.sign} style={{ height: `${meter.fraction * 100}%` }} />
    </div>
  );
}

/** ...and the running total as a pill in the mobile top bar. */
export function TotalPill({ meter }: { meter: MeterState }) {
  return (
    <span
      className="cx-total-pill"
      data-sign={meter.sign === 'loss' ? 'loss' : meter.total > 0 ? 'gain' : undefined}
    >
      <i />
      {meter.total > 0 ? `+${meter.total}` : meter.total}
      <span className="sr-only"> judgment</span>
    </span>
  );
}
