/**
 * "How a lesson runs", drawn as ONE curve from a real lesson.
 *
 * This replaces `meter-arc.tsx`, which drew the same curve four times, small,
 * one per card, each with a different stretch lit. The idea was right — the
 * section is about a NUMBER MOVING, so it should show the real per-frame meter
 * of a real published lesson rather than stock art — but four thumbnails of
 * one line make the reader do the joining-up. Here the whole lesson is drawn
 * once, wide, with each act coloured on it and keyed to a short legend.
 *
 * Everything the old cards carried survives:
 *   - real data, read from the demo lesson; never a blank box (the caller still
 *     falls back to FALLBACK_ARC if no lesson loads)
 *   - the act boundaries are read off the SHAPE of the curve by the caller, so
 *     "falling" is drawn over a stretch that actually falls
 *   - the zero line, the same landmark the player's rail draws
 *   - the decision as a single point, because it is a single frame and the
 *     only move on the meter that belongs to the reader
 *
 * Server component, no JavaScript. The line draws itself in on scroll with a
 * CSS view timeline where the browser supports it, and is simply drawn
 * everywhere else.
 */

export type ArcSegment = { from: number; to: number };

export type ArcAct = {
  id: string;
  key: string;
  name: string;
  delta: string;
  reason: string;
  tone: 'gain' | 'loss' | 'call';
  segment: ArcSegment;
};

const W = 1000;
const H = 280;
const PAD_X = 24;
const PAD_TOP = 40;
const PAD_BOTTOM = 44;

export function LessonArc({ values, acts }: { values: number[]; acts: ArcAct[] }) {
  if (values.length < 2) return null;

  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  const last = values.length - 1;

  const x = (i: number) => PAD_X + (i / last) * (W - PAD_X * 2);
  const y = (v: number) => H - PAD_BOTTOM - ((v - min) / span) * (H - PAD_TOP - PAD_BOTTOM);

  const line = (from: number, to: number) =>
    values
      .slice(from, to + 1)
      .map((v, n) => `${n === 0 ? 'M' : 'L'} ${x(from + n).toFixed(1)} ${y(v).toFixed(1)}`)
      .join(' ');

  // The area under the whole curve, down to the zero line. A faint fill makes
  // "above the line" and "below the line" readable at a glance.
  const area = `${line(0, last)} L ${x(last).toFixed(1)} ${y(0).toFixed(1)} L ${x(0).toFixed(1)} ${y(0).toFixed(1)} Z`;

  const callAct = acts.find((a) => a.tone === 'call');
  const callIndex = callAct ? Math.min(callAct.segment.from, last) : -1;

  /**
   * Where each act's key sits, as a percentage of the chart box.
   *
   * HTML over the SVG rather than SVG text, because the SVG scales with the
   * page: at a phone's width an SVG label set at 18 units renders at about six
   * pixels. Percentages keep the key on the curve at every width while the
   * letter itself stays a readable size.
   */
  const markers = acts.map((a) => {
    const from = Math.min(a.segment.from, last);
    const to = Math.min(Math.max(a.segment.to, from), last);
    const mid = Math.round((from + to) / 2);
    const top = Math.min(y(values[from]), y(values[to]), y(values[mid]));
    return {
      ...a,
      left: (x(mid) / W) * 100,
      top: (Math.max(top - 30, 4) / H) * 100,
    };
  });

  return (
    <figure className="hm-arc">
      <div className="hm-arc-chart">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={
            'The Judgment meter across one real lesson: it climbs through the setup, ' +
            'falls below the line when the evidence turns, and recovers after your call.'
          }
        >
          <path d={area} className="hm-arc-area" />
          {/* Zero: the line the meter starts on and the player's rail draws. */}
          <line x1={PAD_X} x2={W - PAD_X} y1={y(0)} y2={y(0)} className="hm-arc-zero" />
          {/* One tick per frame, along the foot. The decision frame is marked. */}
          {values.map((_, i) => (
            <line
              key={i}
              x1={x(i)}
              x2={x(i)}
              y1={H - 16}
              y2={H - (i === callIndex ? 4 : 10)}
              className={i === callIndex ? 'hm-arc-tick hm-arc-tick--call' : 'hm-arc-tick'}
            />
          ))}
          <path d={line(0, last)} className="hm-arc-base" pathLength={1} />
          {acts
            .filter((a) => a.tone !== 'call' && a.segment.to > a.segment.from)
            .map((a) => (
              <path
                key={a.id}
                d={line(Math.min(a.segment.from, last), Math.min(a.segment.to, last))}
                className={`hm-arc-seg hm-arc-seg--${a.tone}`}
                pathLength={1}
              />
            ))}
          {callIndex >= 0 && (
            <g className="hm-arc-call">
              <circle cx={x(callIndex)} cy={y(values[callIndex])} r={13} className="hm-arc-call-halo" />
              <circle cx={x(callIndex)} cy={y(values[callIndex])} r={7} className="hm-arc-call-dot" />
            </g>
          )}
        </svg>
        {markers.map((m) => (
          <span
            key={m.id}
            className={`hm-arc-key hm-arc-key--${m.tone}`}
            style={{ left: `${m.left}%`, top: `${m.top}%` }}
            aria-hidden
          >
            {m.key}
          </span>
        ))}
        <span className="hm-arc-axis hm-arc-axis--start" aria-hidden>Frame 1</span>
        <span className="hm-arc-axis hm-arc-axis--end" aria-hidden>Frame {values.length}</span>
      </div>

      <figcaption className="hm-acts">
        {acts.map((a) => (
          <div className="hm-act" key={a.id} data-tone={a.tone}>
            <span className={`hm-arc-key hm-arc-key--${a.tone} hm-arc-key--inline`} aria-hidden>
              {a.key}
            </span>
            <div>
              <p className="hm-act-name">
                {a.name} <span className="hm-act-delta">{a.delta}</span>
              </p>
              <p className="hm-act-reason">{a.reason}</p>
            </div>
          </div>
        ))}
      </figcaption>
    </figure>
  );
}

/**
 * A stand-in curve, used only when no lesson could be loaded.
 *
 * Shaped like the real thing (a confident climb, a collapse when the evidence
 * turns, a recovery) so the section still explains itself on a cold cache or a
 * database hiccup. Never a blank box.
 */
export const FALLBACK_ARC = [0, 2, 4, 6, 6, -8, -10, -5, 0, 2, 6, 8, 12];
