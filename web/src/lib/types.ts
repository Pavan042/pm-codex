/**
 * The frame vocabulary. Closed and versioned on purpose — see ARCHITECTURE.md.
 *
 * An unknown `kind` is a validation failure, never a rendering fallback. That
 * rule is also a security control (M8 R3.2): a renderer that quietly handles
 * anything is a renderer that will draw whatever a poisoned row contains.
 *
 * These names match db/01-schema.sql and the output contract in M2 R3.1, so the
 * same shape moves from the model through validation into Postgres and out to
 * the renderer without translation.
 */

export const FRAME_KINDS = [
  'title', 'panel', 'device', 'principle', 'framework', 'quiz', 'lookahead',
] as const;
export type FrameKind = (typeof FRAME_KINDS)[number];

export const MOODS = [
  'neutral', 'happy', 'think', 'worried', 'shock', 'proud', 'frustrated',
] as const;
export type Mood = (typeof MOODS)[number];

export const POSITIONS = ['left', 'mid', 'right', 'corner'] as const;
export type Position = (typeof POSITIONS)[number];

export const ARC_TYPES = [
  'failure_recovery', 'investigation', 'two_paths', 'historical', 'teardown', 'dilemma',
] as const;
export type ArcType = (typeof ARC_TYPES)[number];

export type CastOnFrame = {
  member: string;        // cast_members.key
  mood: Mood;
  position: Position;
  imageUrl?: string;     // signed URL, resolved server-side
};

export type Bubble = {
  speaker: string;       // must be a member present in the same frame
  kind: 'speech' | 'thought';
  text: string;          // <= 140 chars
};

export type FramePayload = {
  kicker?: string;
  title?: string;
  duration?: string;
  /** Title frames: the spoiler-free hook on the cover and library tile (v5). */
  standfirst?: string;
  body?: string[];
  citation?: string;
  name?: string;
  version?: string;
  rungs?: { label: string; detail: string }[];
  question?: string;
  options?: { key: string; label: string; correct: boolean; feedback: string }[];
  text?: string;
  screen?: string;
  rows?: [string, string][];
};

export type Frame = {
  ordinal: number;
  kind: FrameKind;
  scene?: string;        // scenes.key
  sceneUrl?: string;     // signed URL, resolved server-side
  narration?: string;    // <= 200 chars
  meter?: number;        // -20..20
  cast?: CastOnFrame[];
  bubbles?: Bubble[];
  payload?: FramePayload;
};

export type Lesson = {
  id: number;
  number: number | null;
  title: string;
  arcType: ArcType | null;
  premiseSituation: string | null;
  /** `L100`..`L400`. Becomes the Codex depth badge. */
  difficulty?: string | null;
  /** The module's title, which is the Codex topic. Null if the module is unapproved. */
  topic?: string | null;
  volumeNumber?: number | null;
  volumeTitle?: string | null;
  /**
   * Authored concept slugs. Never rendered — they are what the lesson teaches,
   * stated in search terms, and they feed `teaches` in the page's JSON-LD.
   */
  concepts?: string[];
  /** When the lesson went public. The sitemap's `lastModified` for this row. */
  publishedAt?: string | null;
  frames: Frame[];
};

/** Narrow an unknown string to a FrameKind, or fail loudly. */
export function assertFrameKind(k: string): FrameKind {
  if ((FRAME_KINDS as readonly string[]).includes(k)) return k as FrameKind;
  throw new Error(
    `Unknown frame kind ${JSON.stringify(k)}. The vocabulary is closed; ` +
      `an unrecognised kind is a data error, not something to render around.`,
  );
}
