/**
 * The frame vocabulary, rendered.
 *
 * ============================================================================
 * TO ADD OR CHANGE A FRAME TYPE, THIS IS THE ONLY FILE THAT MATTERS.
 * ============================================================================
 *
 * All seven types live here rather than in seven files, on purpose: the handoff
 * insists the frames are "a schema, not six hand-built pages", and the fastest
 * way to keep them consistent is to be able to read them side by side. Each is
 * a pure function of its frame data — no fetching, no state except the two
 * callbacks the decision frame needs.
 *
 * The registry at the foot maps type -> component. A type with no entry throws,
 * matching the closed-vocabulary rule in `@/lib/codex/types`.
 */
import type {
  Artwork, Bubble, CastFigure, CodexFrame, CompleteFrame, DecisionFrame, EvidenceFrame,
  FrameworkFrame, OpeningFrame, PrincipleFrame, SceneFrame,
} from '@/lib/codex/types';
import { sceneFallback } from '@/components/reader/scene-fallbacks';
import { CastLayer } from './cast';

/* ------------------------------------------------------------- artwork -- */

type Aspect = '16:9' | '9:16';

/**
 * A frame's illustration, or the ground it stands on when there isn't one.
 *
 * `storage_path IS NULL` is a normal steady state in this curriculum — art is
 * generated lazily — so a scene without an image falls through to the same
 * gradient the old reader used rather than to an error state. The handoff's
 * diagonal hatch is kept only for frames that have no scene key at all.
 */
export function StageArt({
  artwork, aspect, className, style,
}: {
  artwork: Artwork;
  aspect: Aspect;
  className?: string;
  style?: React.CSSProperties;
}) {
  const src = aspect === '9:16' ? artwork.src9x16 : artwork.src16x9;
  const focal = artwork.focal ?? { x: 0.5, y: 0.45 };

  if (src) {
    // A cutout is a standing figure on a transparent ground. Cropping it to fill
    // a column turns a character into a torso, so cutouts are contained and sat
    // on the bottom edge; only scene art is cropped to the focal point.
    return (
      <div
        className={`cx-art ${className ?? ''}`}
        data-cutout={artwork.cutout ? 'true' : undefined}
        style={style}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- signed Supabase
            URLs expire hourly, so the Next image optimiser would cache a URL
            that is dead before the cache entry is. */}
        <img
          src={src}
          alt={artwork.alt}
          style={
            artwork.cutout
              ? undefined
              : { objectPosition: `${focal.x * 100}% ${focal.y * 100}%` }
          }
        />
      </div>
    );
  }

  if (artwork.fallbackKey) {
    return (
      <div
        className={`cx-art ${className ?? ''}`}
        role="img"
        aria-label={artwork.alt}
        style={{ background: sceneFallback(artwork.fallbackKey), ...style }}
      />
    );
  }

  return (
    <div
      className={`cx-art ${className ?? ''}`}
      data-placeholder="true"
      data-label="frame illustration"
      role="img"
      aria-label={artwork.alt}
      style={style}
    />
  );
}

/* ------------------------------------------------------------- bubbles -- */

/**
 * Bubbles are placed by the fractional coordinates the frame carries.
 *
 * The anchor decides which corner the coordinate pins, so a right-anchored
 * bubble grows leftward and never runs off the stage. Widths are given at the
 * 1070px design width and scale with the stage via a percentage.
 */
function Bubbles({ bubbles }: { bubbles: Bubble[] }) {
  return (
    <>
      {bubbles.map((b, i) => {
        const right = b.at.anchor.endsWith('right');
        const bottom = b.at.anchor.startsWith('bottom');
        return (
          <div
            key={i}
            className="cx-bubble"
            data-kind={b.kind}
            style={{
              [right ? 'right' : 'left']: `${(right ? 1 - b.at.x : b.at.x) * 100}%`,
              [bottom ? 'bottom' : 'top']: `${(bottom ? 1 - b.at.y : b.at.y) * 100}%`,
              maxWidth: `${(b.maxWidth / 1070) * 100}%`,
            } as React.CSSProperties}
          >
            {b.text}
            {b.at.tail !== 'none' && (
              <span className="cx-bubble-tail" data-tail={b.at.tail} aria-hidden />
            )}
          </div>
        );
      })}
    </>
  );
}

/* --------------------------------------------------------------- types -- */

export type FrameProps = {
  aspect: Aspect;
  /** Decision frames only. */
  selected?: string | null;
  locked?: boolean;
  onSelect?: (id: string) => void;
  onCommit?: () => void;
  /** Complete frames only. */
  total?: number;
  breakdown?: { label: string; value: string; tone?: string }[];
  onRestart?: () => void;
  onAllLessons?: () => void;
  nextHref?: string;
};

function Opening({ frame, aspect }: { frame: OpeningFrame } & FrameProps) {
  return (
    <div className="cx-opening">
      {frame.artwork.cutout ? (
        <>
          <div className="cx-opening-floor" />
          <div className="cx-opening-figure">
            <StageArt artwork={frame.artwork} aspect={aspect} />
          </div>
        </>
      ) : (
        <>
          <StageArt artwork={frame.artwork} aspect={aspect} />
          <div className="cx-opening-floor" />
        </>
      )}
      <div className="cx-opening-text">
        {frame.eyebrow && <div className="cx-eyebrow">{frame.eyebrow}</div>}
        <h1 className="cx-opening-title">{frame.title}</h1>
        {frame.standfirst && <p className="cx-standfirst">{frame.standfirst}</p>}
      </div>
    </div>
  );
}

/**
 * The room and the people in it, as one band.
 *
 * On a wide stage the band IS the stage. On a phone it is a 16:9 strip anchored
 * to the bottom, with the speech living in the ink above it — see the note in
 * player.css. Grouping them matters: the cast are sized as a percentage of this
 * box, so they stay in proportion with the room whatever shape the stage takes.
 */
function SceneBand({ frame, aspect }: { frame: SceneFrame | EvidenceFrame; aspect: Aspect }) {
  return (
    <div className="cx-scene-band">
      <StageArt artwork={frame.artwork} aspect={aspect} />
      <CastLayer cast={frame.cast} />
    </div>
  );
}

/**
 * The frame's speech as a band under the art — the mobile composition.
 *
 * On a wide stage the speech floats over the artwork, pinned to whoever is
 * talking, exactly as the handoff draws it. A phone has no room for that: a
 * figure big enough to read, a narration box and two lines of dialogue cannot
 * share 434px of height, and every attempt to make them fit broke one frame to
 * rescue another.
 *
 * So below 768px the art keeps the frame and the words go underneath it, which
 * is what a comic does when a panel is too tight for balloons. Overlap and
 * clipping stop being possible rather than being managed, the type can be sized
 * for a phone instead of squeezed, and the characters stay large.
 *
 * Both are rendered; CSS shows one. The hidden one is aria-hidden so the text
 * is announced once.
 */
function SpeechBand({
  narration, cast,
}: {
  narration?: string;
  cast: CastFigure[];
}) {
  const lines: { kind: string; text: string; who?: string }[] = [];
  if (narration) lines.push({ kind: 'narration', text: narration });

  cast
    .flatMap((c) => c.says.map((sy) => ({ ...sy, who: c.member })))
    .sort((a, b) => a.order - b.order)
    .forEach((d) => lines.push({ kind: d.kind, text: d.text, who: d.who }));

  if (lines.length === 0) return null;

  return (
    <div className="cx-speech">
      {lines.map((l, i) => (
        <p className="cx-speech-line" data-kind={l.kind} key={i}>
          {l.who && <b>{l.who}</b>}
          {l.text}
        </p>
      ))}
    </div>
  );
}

function Scene({ frame, aspect }: { frame: SceneFrame } & FrameProps) {
  return (
    <>
      <SceneBand frame={frame} aspect={aspect} />
      <Bubbles bubbles={frame.bubbles} />
      <SpeechBand narration={frame.bubbles.find((b) => b.kind === 'narration')?.text} cast={frame.cast} />
    </>
  );
}

function Evidence({ frame, aspect }: { frame: EvidenceFrame } & FrameProps) {
  const { dataCard } = frame;
  return (
    <>
      <SceneBand frame={frame} aspect={aspect} />
      <Bubbles bubbles={frame.bubbles} />
      <SpeechBand narration={frame.bubbles.find((b) => b.kind === 'narration')?.text} cast={frame.cast} />
      <div className="cx-data-card">
        <div className="cx-data-head">
          <span className="cx-data-title">{dataCard.title}</span>
          {dataCard.meta && <span className="cx-data-meta">{dataCard.meta}</span>}
        </div>
        {dataCard.rows.map((r, i) => (
          <div
            key={i}
            className="cx-data-row"
            data-emphasis={r.emphasis ? 'true' : undefined}
            data-tone={r.tone ?? 'neutral'}
          >
            <span className="cx-data-label">{r.label}</span>
            <span className="cx-data-value">{r.value}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * The decision frame.
 *
 * Nothing here reveals whether the choice was right — no tick, no colour on the
 * chosen option beyond the selected state, no feedback text until the reader has
 * committed. That restraint is the entire mechanic: the frames that follow do
 * the revealing.
 */
function Decision({
  frame, aspect, selected, locked, onSelect, onCommit,
}: { frame: DecisionFrame } & FrameProps) {
  return (
    <>
      <StageArt artwork={frame.artwork} aspect={aspect} className="cx-decision-art" />
      <div className="cx-decision-panel">
        <div className="cx-decision-eyebrow">{frame.eyebrow}</div>
        <h2 className="cx-question">{frame.question}</h2>
        <div className="cx-options" role="radiogroup" aria-label={frame.question}>
          {frame.options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={selected === o.id}
              className="cx-option"
              data-selected={selected === o.id ? 'true' : undefined}
              disabled={locked}
              onClick={() => onSelect?.(o.id)}
            >
              {o.text}
            </button>
          ))}
        </div>
        <div className="cx-decision-foot">
          <span className="cx-decision-hint">{frame.hint}</span>
          <button
            type="button"
            className="cx-lock"
            disabled={!selected || locked}
            onClick={onCommit}
          >
            {locked ? 'Locked in' : frame.commitLabel}
          </button>
        </div>
      </div>
    </>
  );
}

function Principle({ frame, aspect }: { frame: PrincipleFrame } & FrameProps) {
  return (
    <div className="cx-split">
      <div className="cx-split-prose">
        <div className="cx-eyebrow">{frame.eyebrow}</div>
        <h2 className="cx-principle-heading">{frame.heading}</h2>
        <div className="cx-principle-rule" />
        <div className="cx-principle-body">
          {frame.body.map((p, i) => <p key={i}>{p}</p>)}
        </div>
        {frame.takeaway && <div className="cx-takeaway">{frame.takeaway}</div>}
      </div>
      <div className="cx-split-art">
        <StageArt artwork={frame.artwork} aspect={aspect} />
        <CastLayer cast={frame.cast} />
      </div>
    </div>
  );
}

/** The documented seventh type — a principle stage whose body is a ladder. */
function Framework({ frame, aspect }: { frame: FrameworkFrame } & FrameProps) {
  return (
    <div className="cx-split">
      <div className="cx-split-prose">
        <div className="cx-eyebrow">{frame.eyebrow}</div>
        <div className="cx-framework-name">
          <b>{frame.name}</b>
          {frame.version && <span>v{frame.version}</span>}
        </div>
        <div className="cx-rungs">
          {frame.rungs.map((r, i) => (
            <div className="cx-rung" key={i}>
              <span className="cx-rung-n">{i + 1}</span>
              <div>
                <div className="cx-rung-label">{r.label}</div>
                <div className="cx-rung-detail">{r.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="cx-split-art">
        <StageArt artwork={frame.artwork} aspect={aspect} />
        <CastLayer cast={frame.cast} />
      </div>
    </div>
  );
}

function Complete({
  frame, aspect, total = 0, breakdown = [], nextHref, onRestart, onAllLessons,
}: { frame: CompleteFrame } & FrameProps) {
  return (
    <div className="cx-complete">
      <div className="cx-complete-body">
        <div className="cx-complete-eyebrow">{frame.eyebrow}</div>
        <h2 className="cx-complete-title">{frame.title}</h2>

        <div className="cx-score-card">
          <div className="cx-score-total">{total >= 0 ? `+${total}` : total}</div>
          <div className="cx-score-rows">
            {breakdown.map((b, i) => (
              <div className="cx-score-row" key={i} data-tone={b.tone}>
                <span>{b.label}</span>
                <b>{b.value}</b>
              </div>
            ))}
          </div>
        </div>

        {frame.closing && <p className="cx-closing">{frame.closing}</p>}

        <div className="cx-complete-ctas">
          {frame.nextLesson && nextHref && (
            <a className="cx-next" href={nextHref}>
              Next: {frame.nextLesson.title} →
            </a>
          )}
          <button type="button" className="cx-outline" onClick={onAllLessons}>
            All lessons
          </button>
          <button type="button" className="cx-textlink" onClick={onRestart}>
            Read again
          </button>
        </div>
      </div>
      <div className="cx-complete-art">
        <StageArt artwork={frame.artwork} aspect={aspect} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ registry -- */

/* eslint-disable @typescript-eslint/no-explicit-any -- the registry is a
   discriminated dispatch; each component narrows its own frame via the union,
   and expressing that relationship in the map's type costs more than it buys. */
const REGISTRY: Record<CodexFrame['type'], (p: any) => React.ReactElement> = {
  opening: Opening,
  scene: Scene,
  evidence: Evidence,
  decision: Decision,
  principle: Principle,
  framework: Framework,
  complete: Complete,
};
/* eslint-enable @typescript-eslint/no-explicit-any */

export function FrameBody({ frame, ...props }: { frame: CodexFrame } & FrameProps) {
  const Component = REGISTRY[frame.type];
  if (!Component) {
    throw new Error(
      `No renderer for Codex frame type ${JSON.stringify(frame.type)}. ` +
        `Add one to the registry in components/player/frames — never render around it.`,
    );
  }
  return <Component frame={frame} {...props} />;
}
