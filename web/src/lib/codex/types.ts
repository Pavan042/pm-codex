/**
 * The Codex frame model — the design handoff's data contract, in TypeScript.
 *
 * This mirrors `src/design/frame-types.schema.json` field for field. That file
 * is the authority; if the two ever disagree, the schema wins and this is the
 * bug. Keeping both means the shape can be validated as data AND checked at
 * compile time, which matters because the renderer refuses unknown types rather
 * than falling back — see `FRAME_TYPES` below.
 *
 * ONE DELIBERATE EXTENSION: `framework`.
 *
 * The handoff lists six frame types. The curriculum has a seventh, `framework`
 * (a named ladder of rungs), used on twelve frames across the library. Dropping
 * it would mean deleting authored teaching to satisfy a list, so it is here,
 * built from the handoff's own primitives — it renders as a `principle` split
 * stage whose body is the rungs. If the design later grows an official seventh
 * type, this is the one place to reconcile.
 */

/** The control bar's left cell. Names the act the reader is in. */
export const ACTS = [
  'Opening', 'The setup', 'The evidence', 'You make the call', 'What happened', 'Complete',
] as const;
export type Act = (typeof ACTS)[number];

export const FRAME_TYPES = [
  'opening', 'scene', 'evidence', 'decision', 'principle', 'framework', 'complete',
] as const;
export type FrameType = (typeof FRAME_TYPES)[number];

export const SHAPES = [
  'Investigation', 'Dilemma', 'Failure & recovery', 'Two paths', 'Historical', 'Teardown',
] as const;
export type Shape = (typeof SHAPES)[number];

export const DEPTHS = ['Foundations', 'Core', 'Practitioner'] as const;
export type Depth = (typeof DEPTHS)[number];

export const TOPICS = [
  'Identity', 'Why Humans Change', 'Value', 'Trust', 'Systems', 'Seeing Reality',
  'Human Systems', 'Synthesis', 'Capstone', 'Jobs & Progress', 'Decision Making', 'Attention',
] as const;
export type Topic = (typeof TOPICS)[number];

/**
 * A move on the judgment meter.
 *
 * Note what this is NOT: it is not the story's meter. The curriculum's existing
 * `meter` column tracks how the protagonist is doing and legitimately goes
 * negative mid-lesson. This tracks how the READER is reading, accumulates toward
 * a ceiling, and is the reader's own state — which is exactly why the handoff
 * puts it on the paper outside the artwork rather than inside the frame.
 */
export type JudgmentDelta = {
  /** Signed. Positive = amber fill + ink chip; negative = coral fill + coral chip. */
  value: number;
  /** One short lower-case clause, set under the rail in Newsreader italic. */
  reason: string;
  /** `choice` frames show a dashed pending fill until the reader locks in. */
  awardedOn: 'enter' | 'choice';
};

/** Two crops of one scene, plus where the character's head is. */
export type Artwork = {
  src16x9: string | null;
  src9x16: string | null;
  /** Fractional head position, so intermediate aspects crop without decapitation. */
  focal?: { x: number; y: number };
  /** Character-only art on a transparent ground; composed over the frame's own floor. */
  cutout?: boolean;
  alt: string;
  /** Scene key, when no image has been drawn — drives the deterministic gradient. */
  fallbackKey?: string | null;
  /** Cutouts only: the room the character stands in (null src = gradient for `key`). */
  backdrop?: { src: string | null; key: string };
};

export type BubbleAnchor = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type BubbleTail = 'none' | 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';

export type Bubble = {
  /** narration = butter, Newsreader italic, no tail. dialogue = white, Bricolage, tailed. */
  kind: 'narration' | 'dialogue';
  text: string;
  at: { x: number; y: number; anchor: BubbleAnchor; tail: BubbleTail };
  /** px at the 16:9 design width. Narration ~420, dialogue ~300. */
  maxWidth: number;
};

/**
 * A character standing in a scene.
 *
 * This curriculum's artwork is an EMPTY ROOM plus separate transparent cutouts,
 * composited at render time — not one illustration containing its characters,
 * which is what the handoff assumes. So a scene frame carries its cast, and the
 * player places them. See `CastLayer` for the sizing rules, which are inherited
 * from the previous reader and are not free to reinvent.
 */
export type CastFigure = {
  /** `cast_members.key`. */
  member: string;
  mood: string;
  position: 'left' | 'mid' | 'right' | 'corner';
  /** Signed URL of the cutout, or null when none has been drawn yet. */
  url: string | null;
  /**
   * This character's lines, shown above their head.
   *
   * `order` is the line's index among ALL of the frame's dialogue, not just
   * this character's. The player needs it to stack an exchange so it reads top
   * to bottom in the order it was spoken — grouping by speaker loses that.
   */
  says: { kind: 'speech' | 'thought'; text: string; order: number }[];
};

export type DataRow = {
  label: string;
  value: string;
  /** The row that matters: its label goes 700 ink. */
  emphasis?: boolean;
  /** Colours the value: ink / coral-deep / green. */
  tone?: 'neutral' | 'bad' | 'good';
};

export type DataCard = { title: string; meta?: string; rows: DataRow[] };

export type DecisionOption = {
  id: string;
  text: string;
  /**
   * Whether this choice reflects reading the evidence. Scores the frame. It is
   * never shown BEFORE the reader commits — the commit is the generation step
   * that makes the principle stick. Once committed, the v5 player reveals it
   * with the option's `followUp` (design/redesign/BUILD.md, "feedback explains").
   */
  readsEvidence: boolean;
  /** The reasoning for this option, shown in the verdict after locking in. */
  followUp?: string;
};

/** Fields every frame carries, whatever its type. */
type FrameBase = {
  /** 1-based position in the lesson. */
  ordinal: number;
  act: Act;
  /**
   * The authored standing of the story at this frame — `lesson_frames.meter`.
   *
   * This is what drives the meter, and it is the reason the rail moves on
   * nearly every frame instead of at a handful of abstract moments. Signed:
   * negative means the protagonist's read of the situation is going badly.
   * Carried forward from the previous frame when a frame does not set it.
   */
  storyMeter: number;
  judgmentDelta?: JudgmentDelta;
};

export type OpeningFrame = FrameBase & {
  type: 'opening';
  eyebrow?: string;
  title: string;
  standfirst?: string;
  cta: string;
  artwork: Artwork;
};

export type SceneFrame = FrameBase & {
  type: 'scene';
  artwork: Artwork;
  /** Narration only. Dialogue rides on its speaker — see `cast`. */
  bubbles: Bubble[];
  cast: CastFigure[];
};

export type EvidenceFrame = FrameBase & {
  type: 'evidence';
  artwork: Artwork;
  bubbles: Bubble[];
  cast: CastFigure[];
  dataCard: DataCard;
};

export type DecisionFrame = FrameBase & {
  type: 'decision';
  act: 'You make the call';
  eyebrow: string;
  question: string;
  hint: string;
  commitLabel: string;
  artwork: Artwork;
  judgmentDelta: JudgmentDelta;
  options: DecisionOption[];
  /** The lead, carried in silent so the reader decides alongside them — see `carryCast`. */
  cast?: CastFigure[];
};

export type PrincipleFrame = FrameBase & {
  type: 'principle';
  eyebrow: string;
  heading: string;
  body: string[];
  takeaway?: string;
  artwork: Artwork;
  /** Inherited from the last frame that cast someone — see `carryCast`. */
  cast: CastFigure[];
};

/** The documented extension. See the header note. */
export type FrameworkFrame = FrameBase & {
  type: 'framework';
  eyebrow: string;
  name: string;
  version?: string;
  rungs: { label: string; detail: string }[];
  artwork: Artwork;
  /** Inherited from the last frame that cast someone — see `carryCast`. */
  cast: CastFigure[];
};

export type CompleteFrame = FrameBase & {
  type: 'complete';
  act: 'Complete';
  eyebrow: string;
  title: string;
  closing?: string;
  nextLesson?: { id: number; title: string } | null;
  artwork: Artwork;
};

export type CodexFrame =
  | OpeningFrame | SceneFrame | EvidenceFrame | DecisionFrame
  | PrincipleFrame | FrameworkFrame | CompleteFrame;

export type CodexLesson = {
  id: number;
  number: number | null;
  volume: number;
  volumeTitle: string | null;
  topic: Topic | string;
  title: string;
  standfirst: string | null;
  /** The dilemma in one line. Shown on shelf cards in Newsreader italic. */
  question: string | null;
  shape: Shape | null;
  depth: Depth | null;
  minutes: number;
  /** The extent of this lesson's rail, widened for the reader's bonus. */
  meterRange: { min: number; max: number };
  frames: CodexFrame[];
};

/**
 * Narrow a string to a FrameType, or fail loudly.
 *
 * The vocabulary is closed on purpose, and this mirrors `assertFrameKind` in
 * `@/lib/types` — a renderer that quietly handles anything is a renderer that
 * will draw whatever a bad row contains.
 */
export function assertFrameType(t: string): FrameType {
  if ((FRAME_TYPES as readonly string[]).includes(t)) return t as FrameType;
  throw new Error(
    `Unknown Codex frame type ${JSON.stringify(t)}. The vocabulary is closed; ` +
      `an unrecognised type is a data error, not something to render around.`,
  );
}
