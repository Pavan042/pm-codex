/**
 * Vocabulary translation: curriculum terms -> design terms.
 *
 * The database and the design handoff name the same things differently, because
 * they were written for different readers. `arc_type: 'failure_recovery'` is a
 * column value; "Failure & recovery" is what a shelf card says. Every one of
 * those translations lives here, so renaming a shape on the site is a one-line
 * edit in one file rather than a search across components.
 */
import type { Depth, Shape, Topic } from './types';

/** `lessons.arc_type` -> the shape shown on shelf cards and in the filter row. */
export const SHAPE_BY_ARC: Record<string, Shape> = {
  failure_recovery: 'Failure & recovery',
  investigation: 'Investigation',
  two_paths: 'Two paths',
  historical: 'Historical',
  teardown: 'Teardown',
  dilemma: 'Dilemma',
};

/**
 * `lessons.difficulty` -> the depth badge.
 *
 * Four levels collapse into three because the design has three badges. L300 and
 * L400 both read as "Practitioner" — the distinction between them matters when
 * sequencing a curriculum and not at all when choosing what to read next.
 */
export const DEPTH_BY_DIFFICULTY: Record<string, Depth> = {
  L100: 'Foundations',
  L200: 'Core',
  L300: 'Practitioner',
  L400: 'Practitioner',
};

/** The twelve topics, in curriculum order. Drives the filter row and the tints. */
export const TOPIC_ORDER: Topic[] = [
  'Seeing Reality', 'Why Humans Change', 'Decision Making', 'Trust', 'Jobs & Progress',
  'Attention', 'Identity', 'Value', 'Systems', 'Human Systems', 'Synthesis', 'Capstone',
];

/**
 * The CSS custom-property slug for a topic's tint pair.
 *
 * The pairs themselves are in tokens.json and reach CSS as
 * `--topic-{slug}-bg` / `--topic-{slug}-ink`. Returning a slug rather than a hex
 * keeps the rule that no component hardcodes a colour.
 */
/**
 * A lesson's reading time, estimated from its length.
 *
 * ONE formula for every surface. The homepage used thirteen frames to seven
 * minutes and the player used two frames a minute, so lesson 1 read "9 min" on
 * its tile and "8 min" on its own cover. Both overstated it: measured in
 * October 2026, a lesson is ~575 words (about three minutes at 200 wpm) plus
 * the decision, and the lessons' own authored durations say 5 to 7 minutes.
 * Saying nine to a reader choosing whether to start is a cost, not caution.
 * 0.4 minutes a frame gives 5 for a 13-frame lesson and 6 for 16.
 */
export function lessonMinutes(frameCount: number): number {
  return Math.max(4, Math.round(frameCount * 0.4));
}

export function topicSlug(topic: string | null | undefined): string {
  return (topic ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'value';
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];

/** Volume numbers are set in roman on frames and eyebrows, arabic in the volumes panel. */
export function roman(n: number | null | undefined): string {
  return n && n > 0 && n < ROMAN.length ? ROMAN[n] : String(n ?? '');
}

export function shapeFromArc(arc: string | null | undefined): Shape | null {
  return arc ? (SHAPE_BY_ARC[arc] ?? null) : null;
}

/**
 * The arc key behind a shape name — the inverse of SHAPE_BY_ARC.
 *
 * Used for the catalogue's `?arc=` parameter. The shape NAMES are display
 * strings with spaces and an ampersand in them ("Failure & recovery"), so
 * putting them in a URL means percent-encoding the reader can neither read nor
 * type; the arc key is also what the previous catalogue's links carried, so old
 * bookmarks keep working.
 */
export function arcFromShape(shape: Shape | null | undefined): string | null {
  if (!shape) return null;
  return Object.entries(SHAPE_BY_ARC).find(([, name]) => name === shape)?.[0] ?? null;
}

export function depthFromDifficulty(d: string | null | undefined): Depth | null {
  if (!d) return null;
  // Difficulty is occasionally a range ("L200-L300"); the lower bound governs.
  const first = d.split(/[^A-Za-z0-9]+/)[0]?.toUpperCase();
  if (!first) return null;
  return DEPTH_BY_DIFFICULTY[first] ?? null;
}
