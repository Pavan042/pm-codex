/**
 * The frame vocabulary, rendered for the v5 full-screen player.
 *
 * ============================================================================
 * TO ADD OR CHANGE A FRAME TYPE, THIS IS THE ONLY FILE THAT MATTERS.
 * ============================================================================
 *
 * All seven types live here rather than in seven files, on purpose: the frames
 * are a schema, not seven hand-built pages, and the fastest way to keep them
 * consistent is to read them side by side. Each is a pure function of its frame
 * data plus the few callbacks the player hands down.
 *
 * THE ROOM IS NOT RENDERED HERE. `FrameBackdrop` draws it, and the player keys
 * it by scene rather than by frame, so walking through five frames in the same
 * meeting room does not re-mount (and re-flash) the picture five times. What a
 * frame renders is everything in FRONT of the room: the cast, the narration,
 * the data card, the side sheet, the cover and the finish.
 *
 * Layout per type (see v5.html, "Lesson player"):
 *
 *   opening    cover card on the left, the lead standing on the right
 *   scene      the cast in the room, narration as a note, speech over heads
 *   evidence   a scene plus the data as a device card
 *   decision   the lead in the room, the call in a side sheet
 *   principle  the lead in the room, the principle in a side sheet
 *   framework  the lead in the room, the ladder in a side sheet
 *   complete   the finish: score, what was learned, what to read next
 *
 * The side sheet becomes a bottom sheet on a phone. That switch is a container
 * query in player.css, not a branch here, so the CMS can preview the phone
 * layout inside a desktop window.
 *
 * The registry at the foot maps type -> component. A type with no entry throws,
 * matching the closed-vocabulary rule in `@/lib/codex/types`.
 */
import Image, { getImageProps } from 'next/image';
import type {
  Artwork, Bubble, CastFigure, CodexFrame, CompleteFrame, DecisionFrame, EvidenceFrame,
  FrameworkFrame, OpeningFrame, PrincipleFrame, SceneFrame,
} from '@/lib/codex/types';
import { DECISION_BONUS } from '@/lib/codex/judgment';
import { REF_H, sceneFallback } from '@/lib/codex/scene-fallbacks';
import { stageFor, type Stage } from '@/lib/codex/scene-stage';
import { CAST_QUALITY, CUTOUT_W, CastLayer, isSingleSize } from './cast';

/* ------------------------------------------------------------- artwork -- */

type Aspect = '16:9' | '9:16';

/** Scene art fills the whole player, so it is asked for at viewport width. */
export const artSizes = (cutout?: boolean) =>
  cutout ? '(max-width: 1023px) 45vw, 420px' : '100vw';

export const ART_QUALITY = 85;

/**
 * The room a frame stands in: its own scene, or for a cutout frame (opening,
 * complete) the backdrop the adapter borrowed for it.
 */
function roomOf(frame: CodexFrame): Artwork | null {
  const artwork = frame.artwork;
  if (!artwork.cutout) return artwork;
  if (!artwork.backdrop) return null;
  return {
    src16x9: artwork.backdrop.src,
    src9x16: artwork.backdrop.src,
    alt: '',
    fallbackKey: artwork.backdrop.key,
    focal: artwork.focal,
  };
}

/** The room's calibration: where people stand in it and how tall they are. */
function stageOf(frame: CodexFrame) {
  return stageFor(roomOf(frame)?.fallbackKey);
}

/** What the player keys the backdrop by: same room, same element. */
export function backdropKey(frame: CodexFrame): string {
  const room = roomOf(frame);
  return room?.src16x9 ?? room?.fallbackKey ?? 'none';
}

/**
 * Warm the browser cache with the art the NEXT frame will need.
 *
 * The player mounts one frame at a time, which is right for bytes and wrong for
 * the moment a reader presses next: the next image only starts downloading once
 * its frame is on screen. `getImageProps` returns the exact `srcSet` the real
 * element will get, so the detached image caches the same candidate.
 * Fire-and-forget: a failed prefetch costs nothing.
 */
export function prefetchFrameArt(frame: CodexFrame | undefined) {
  if (!frame || typeof window === 'undefined') return;

  const targets: { src: string; sizes?: string; quality: number; fill: boolean }[] = [];

  const room = roomOf(frame);
  const stage = room?.src16x9 ?? room?.src9x16;
  if (stage) targets.push({ src: stage, sizes: artSizes(false), quality: ART_QUALITY, fill: true });

  const lead = frame.artwork.cutout ? frame.artwork.src16x9 : null;
  const cast = ('cast' in frame ? frame.cast : undefined) ?? [];
  const cutouts = [lead, ...cast.map((c) => c.url)].filter(Boolean) as string[];
  // No `sizes`: it has to match the element exactly (see CUTOUT_W in cast.tsx).
  for (const src of cutouts) {
    // A single-size cutout is a plain <img>; warming its URL is the whole job.
    if (isSingleSize(src)) { new window.Image().src = src; continue; }
    targets.push({ src, quality: CAST_QUALITY, fill: false });
  }

  for (const t of targets) {
    try {
      const { props } = getImageProps({
        src: t.src,
        alt: '',
        ...(t.sizes ? { sizes: t.sizes } : {}),
        quality: t.quality,
        ...(t.fill ? { fill: true } : { width: CUTOUT_W, height: REF_H }),
      });
      const img = new window.Image();
      // sizes and srcSet BEFORE src, or the browser starts on the fallback.
      if (props.sizes) img.sizes = props.sizes;
      if (props.srcSet) img.srcset = props.srcSet;
      if (props.src) img.src = props.src;
    } catch {
      // Never let a prefetch break a frame.
    }
  }
}

/**
 * A room's picture, or the gradient it stands on when none has been drawn.
 *
 * `storage_path IS NULL` is a normal state in this curriculum, so a scene
 * without an image falls through to its deterministic gradient, never to an
 * error. Eager and high priority: only the current frame is mounted, so this is
 * always the image the reader is looking at.
 */
function StageArt({ artwork, stage }: { artwork: Artwork; aspect: Aspect; stage?: Stage }) {
  const src = artwork.src16x9 ?? artwork.src9x16;

  if (src) {
    /*
     * The room is fitted by HEIGHT, inside a box with the art's own aspect,
     * never cropped to cover. That is what lets the cast be sized in the
     * image's coordinates (scene-stage.ts): on a wide screen the box is
     * narrower than the stage and a blurred copy fills the sides, on a narrow
     * one the box is wider and its sides are cropped evenly.
     * Either way a desk and a person keep the same proportion.
     */
    return (
      <>
        <Image
          className="cx-room-fill"
          src={src}
          alt=""
          aria-hidden
          fill
          sizes={artSizes(false)}
          quality={ART_QUALITY}
          loading="eager"
        />
        <div
          className="cx-room-box"
          style={{ '--origin': stage?.originY ?? 1, '--zoom': stage?.zoom ?? 1 } as React.CSSProperties}
        >
          <Image
            src={src}
            alt={artwork.alt}
            fill
            sizes={artSizes(false)}
            quality={ART_QUALITY}
            loading="eager"
            fetchPriority="high"
          />
        </div>
      </>
    );
  }

  return (
    <div
      className="cx-room-fallback"
      role="img"
      aria-label={artwork.alt}
      style={artwork.fallbackKey ? { background: sceneFallback(artwork.fallbackKey) } : undefined}
    />
  );
}

/** The room behind the frame. Rendered by the player, keyed by `backdropKey`. */
export function FrameBackdrop({ frame, aspect }: { frame: CodexFrame; aspect: Aspect }) {
  const room = roomOf(frame);
  return (
    <div className="cx-room" data-frame={frame.type}>
      {room
        ? <StageArt artwork={room} aspect={aspect} stage={stageOf(frame)} />
        : <div className="cx-room-fallback" />}
    </div>
  );
}

/* ------------------------------------------------------------- bubbles -- */

/**
 * The narration note. It belongs to the frame rather than to anyone in it, so
 * it keeps one fixed slot under the top bar (CSS), and `CastLayer` treats its
 * bottom edge as the ceiling speech may not rise above.
 */
function Narration({ bubbles }: { bubbles: Bubble[] }) {
  return (
    <>
      {bubbles.filter((b) => b.kind === 'narration').map((b, i) => (
        <p key={i} className="cx-bubble" data-kind="narration">{b.text}</p>
      ))}
    </>
  );
}

/* --------------------------------------------------------------- types -- */

export type FrameProps = {
  aspect: Aspect;
  /** Lesson facts the cover and the finish show. */
  lessonMeta?: { label: string; facts: string[] };
  /** Opening: the cover's own start button. */
  onAdvance?: () => void;
  /** Decision frames only. */
  selected?: string | null;
  locked?: boolean;
  onSelect?: (id: string) => void;
  onCommit?: () => void;
  /** Complete frames only. */
  total?: number;
  breakdown?: { label: string; value: string; tone?: string }[];
  /** What the lesson taught, recapped on the finish so it can be recalled later. */
  recap?: { heading: string; detail?: string } | null;
  onRestart?: () => void;
  onAllLessons?: () => void;
  /** What that control is called — the player resolves it from where the reader came from. */
  allLessonsLabel?: string;
  nextHref?: string;
};

/** The lead, standing silent at the left while a sheet holds the right. */
function SheetCast({ cast, frame }: { cast?: CastFigure[]; frame: CodexFrame }) {
  const lead = cast?.[0];
  if (!lead) return null;
  return <CastLayer stage={stageOf(frame)} cast={[{ ...lead, position: 'left', says: [] }]} />;
}

/** A single cutout from a frame's own artwork: the opening's and finish's lead. */
function Lead({ frame, position }: { frame: CodexFrame; position: CastFigure['position'] }) {
  const { artwork } = frame;
  if (!artwork.cutout || !artwork.src16x9) return null;
  return (
    <CastLayer
      stage={stageOf(frame)}
      cast={[{ member: 'lead', mood: '', position, url: artwork.src16x9, says: [] }]}
    />
  );
}

function Opening({ frame, lessonMeta, onAdvance }: { frame: OpeningFrame } & FrameProps) {
  return (
    <>
      <div className="cx-opening-figure"><Lead frame={frame} position="right" /></div>
      <div className="cx-cover">
        {frame.eyebrow && <span className="cx-tag" data-kind="topic">{frame.eyebrow}</span>}
        <h1 className="cx-cover-title">{frame.title}</h1>
        {frame.standfirst && <p className="cx-cover-standfirst">{frame.standfirst}</p>}
        {lessonMeta && lessonMeta.facts.length > 0 && (
          <p className="cx-cover-meta">{lessonMeta.facts.map((f) => <span key={f}>{f}</span>)}</p>
        )}
        <button type="button" className="cx-cta" onClick={onAdvance}>
          Start the story <Arrow />
        </button>
      </div>
    </>
  );
}

function Scene({ frame }: { frame: SceneFrame } & FrameProps) {
  return (
    <>
      <CastLayer stage={stageOf(frame)} cast={frame.cast} />
      <Narration bubbles={frame.bubbles} />
    </>
  );
}

function Evidence({ frame }: { frame: EvidenceFrame } & FrameProps) {
  const { dataCard } = frame;
  return (
    <>
      <CastLayer stage={stageOf(frame)} cast={frame.cast} />
      <Narration bubbles={frame.bubbles} />
      <div className="cx-device">
        <div className="cx-device-in">
          <div className="cx-data-head">
            <span className="cx-data-title">{dataCard.title}</span>
            {/* `meta` is often the screen's internal key ("survey-results"); a
                slug is not something to show a reader. */}
            {dataCard.meta && !/^[a-z0-9-]+$/.test(dataCard.meta) && (
              <span className="cx-data-meta">{dataCard.meta}</span>
            )}
          </div>
          {dataCard.rows.map((r, i) => (
            <div
              key={i}
              className="cx-data-row"
              data-emphasis={r.emphasis ? 'true' : undefined}
              data-tone={r.tone ?? 'neutral'}
            >
              <span>{r.label}</span>
              <b>{r.value}</b>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

/**
 * Drop the verdict word the authored feedback opens with ("Right. They
 * can't..."). The verdict line above it already says it, in the same words for
 * every lesson; the feedback's job is the reasoning.
 */
function reasoning(text: string): string {
  return text.replace(/^(right|correct|exactly|yes|wrong|no|not quite|nope)\s*[.,!:—–-]+\s*/i, '');
}

/**
 * The decision frame: commit, then reveal.
 *
 * Before the reader locks in, nothing marks any option — the commit is the
 * generation step that makes the principle stick. After it, the sheet says how
 * the call read the evidence and WHY, for right and wrong answers alike, and
 * marks the option that read it best. A wrong call costs little and is told
 * what the evidence showed, never that they failed.
 */
function Decision({
  frame, selected, locked, onSelect, onCommit,
}: { frame: DecisionFrame } & FrameProps) {
  const chosen = locked ? frame.options.find((o) => o.id === selected) : undefined;
  const good = chosen?.readsEvidence ?? false;

  return (
    <>
      <SheetCast frame={frame} cast={frame.cast} />
      <aside className="cx-sheet" data-kind="decision" aria-label="Your call">
        <span className="cx-tag" data-kind="decision">{frame.eyebrow}</span>
        <h2 className="cx-sheet-title">{frame.question}</h2>
        <div className="cx-options" role="radiogroup" aria-label={frame.question}>
          {frame.options.map((o, i) => {
            const verdict = !locked
              ? undefined
              : o.readsEvidence ? 'right' : o.id === selected ? 'wrong' : 'other';
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={selected === o.id}
                className="cx-option"
                data-selected={selected === o.id ? 'true' : undefined}
                data-verdict={verdict}
                disabled={locked}
                onClick={() => onSelect?.(o.id)}
              >
                <b aria-hidden>{String.fromCharCode(65 + i)}</b>
                <span>{o.text}</span>
              </button>
            );
          })}
        </div>

        {chosen ? (
          <div className="cx-verdict" data-good={good ? 'true' : undefined} role="status">
            <b>
              {good
                ? `Good read. +${DECISION_BONUS.correct} Judgment`
                : `Not quite. ${DECISION_BONUS.incorrect} Judgment`}
            </b>
            {chosen.followUp && <p>{reasoning(chosen.followUp)}</p>}
          </div>
        ) : (
          <div className="cx-decision-foot">
            <span className="cx-decision-hint">{frame.hint}</span>
            <button
              type="button"
              className="cx-cta"
              disabled={!selected || locked}
              onClick={onCommit}
            >
              {frame.commitLabel}
            </button>
          </div>
        )}
      </aside>
    </>
  );
}

function Principle({ frame }: { frame: PrincipleFrame } & FrameProps) {
  return (
    <>
      <SheetCast frame={frame} cast={frame.cast} />
      <aside className="cx-sheet" data-kind="principle" aria-label={frame.eyebrow}>
        <span className="cx-tag" data-kind="principle">{frame.eyebrow}</span>
        <h2 className="cx-sheet-title">{frame.heading}</h2>
        {frame.body.map((p, i) => <p key={i} className="cx-sheet-p">{p}</p>)}
        {frame.takeaway && <p className="cx-sheet-cite">{frame.takeaway}</p>}
      </aside>
    </>
  );
}

/** The documented seventh type — a principle sheet whose body is a ladder. */
function Framework({ frame }: { frame: FrameworkFrame } & FrameProps) {
  return (
    <>
      <SheetCast frame={frame} cast={frame.cast} />
      <aside className="cx-sheet" data-kind="framework" aria-label={frame.eyebrow}>
        <span className="cx-tag" data-kind="framework">{frame.eyebrow}</span>
        <h2 className="cx-sheet-title">
          {frame.name}
          {frame.version && <span className="cx-version">v{frame.version}</span>}
        </h2>
        <ol className="cx-rungs">
          {frame.rungs.map((r, i) => (
            <li className="cx-rung" key={i}>
              <b aria-hidden>{i + 1}</b>
              <div>
                <strong>{r.label}</strong>
                <span>{r.detail}</span>
              </div>
            </li>
          ))}
        </ol>
      </aside>
    </>
  );
}

function Complete({
  frame, total = 0, breakdown = [], recap, nextHref, onRestart, onAllLessons,
  allLessonsLabel = 'All lessons', lessonMeta,
}: { frame: CompleteFrame } & FrameProps) {
  return (
    <div className="cx-finish">
      <div className="cx-finish-in">
        <span className="cx-finish-label">{frame.eyebrow}</span>
        <h2 className="cx-finish-title">{frame.title}</h2>
        {lessonMeta && <p className="cx-finish-lesson">{lessonMeta.facts.join(' · ')}</p>}

        <div className="cx-score">
          <span className="cx-score-total">
            <svg viewBox="0 0 16 16" aria-hidden>
              <path d="M9.2 1 3 9.1h4.3L6.6 15 13 6.8H8.6L9.2 1Z" fill="currentColor" />
            </svg>
            Judgment {total >= 0 ? `+${total}` : total}
          </span>
          <dl className="cx-score-rows">
            {breakdown.map((b, i) => (
              <div className="cx-score-row" key={i} data-tone={b.tone}>
                <dt>{b.label}</dt>
                <dd>{b.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {recap && (
          <div className="cx-recap">
            <span className="cx-tag" data-kind="principle">What you learned</span>
            <p className="cx-recap-heading">{recap.heading}</p>
            {recap.detail && <p className="cx-recap-detail">{recap.detail}</p>}
          </div>
        )}

        {frame.closing && <p className="cx-closing">{frame.closing}</p>}

        <div className="cx-next-up">
          {frame.nextLesson && nextHref && (
            <a className="cx-nu" data-primary="true" href={nextHref}>
              <span>Next lesson</span>
              <b>{frame.nextLesson.title}</b>
            </a>
          )}
          <button type="button" className="cx-nu" onClick={onAllLessons}>
            <span>Browse</span>
            <b>{allLessonsLabel}</b>
          </button>
        </div>
        <button type="button" className="cx-again" onClick={onRestart}>
          Read it again
        </button>
      </div>
    </div>
  );
}

export function Arrow() {
  return (
    <svg className="cx-arrow" viewBox="0 0 16 16" aria-hidden>
      <path d="M3 8h9.5M8.5 3.5 13 8l-4.5 4.5" fill="none" stroke="currentColor"
            strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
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
