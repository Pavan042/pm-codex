/**
 * The meter's arc, drawn from a real lesson.
 *
 * The "how a lesson runs" cards used to be four diagonal-hatch placeholders
 * inherited straight from the design handoff, where they stand in for artwork
 * yet to be drawn. In production that is four large empty boxes on the
 * homepage, under a heading explaining the meter.
 *
 * Stock scene art would fill the space without explaining anything — the
 * section is about a NUMBER MOVING, and a photograph of an office does not
 * illustrate that. So each card draws the actual per-frame meter of a real
 * published lesson, greyed out, with its own act's stretch picked out in
 * colour. Four cards, one curve, four different segments lit.
 *
 * It is real data, needs no assets, and cannot be blank: if the lesson ever
 * fails to load the caller falls back to a representative curve rather than to
 * an empty rectangle.
 */

export type ArcSegment = { from: number; to: number };

const W = 160;
const H = 100;
const PAD_X = 10;
const PAD_Y = 12;

export function MeterArc({
  values, segment, tone,
}: {
  /** The lesson's per-frame meter, in reading order. */
  values: number[];
  /** The stretch of frames this card is about, as indices into `values`. */
  segment: ArcSegment;
  tone: 'gain' | 'loss' | 'call';
}) {
  if (values.length < 2) return null;

  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;

  const x = (i: number) => PAD_X + (i / (values.length - 1)) * (W - PAD_X * 2);
  const y = (v: number) => H - PAD_Y - ((v - min) / span) * (H - PAD_Y * 2);

  const path = (from: number, to: number) =>
    values
      .slice(from, to + 1)
      .map((v, n) => `${n === 0 ? 'M' : 'L'} ${x(from + n).toFixed(1)} ${y(v).toFixed(1)}`)
      .join(' ');

  const stroke =
    tone === 'loss' ? 'var(--coral-deep)' : tone === 'call' ? 'var(--amber)' : 'var(--green)';

  // The decision is a single frame, so it has no line — a dot is the honest
  // mark for a point, and it is also the only act the reader controls.
  const isPoint = segment.to <= segment.from;
  const endIndex = Math.min(segment.to, values.length - 1);

  return (
    <svg
      className="hm-arc"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="The judgment meter across one lesson, with this stage highlighted"
    >
      {/* The zero line: the same landmark the player's rail draws. */}
      <line
        x1={PAD_X} x2={W - PAD_X} y1={y(0)} y2={y(0)}
        stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" opacity="0.35"
      />
      {/* The whole lesson, muted. */}
      <path d={path(0, values.length - 1)} fill="none" stroke="currentColor"
            strokeWidth="1.5" opacity="0.25" strokeLinejoin="round" strokeLinecap="round" />
      {/* This act's stretch. */}
      {!isPoint && (
        <path d={path(segment.from, segment.to)} fill="none" stroke={stroke}
              strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      )}
      <circle cx={x(endIndex)} cy={y(values[endIndex])} r={isPoint ? 5 : 3.5} fill={stroke} />
    </svg>
  );
}

/**
 * A stand-in curve, used only when no lesson could be loaded.
 *
 * Shaped like the real thing — a confident climb, a collapse when the evidence
 * turns, a recovery — so the section still explains itself on a cold cache or a
 * database hiccup. Never a blank box.
 */
export const FALLBACK_ARC = [0, 2, 4, 6, 6, -8, -10, -5, 0, 2, 6, 8, 12];
