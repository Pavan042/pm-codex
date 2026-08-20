/**
 * M7 R3.1 — prompt composition. Five segments, one of them variable.
 *
 *   [STYLE PREFIX]   locked, lives HERE, never model-written
 *   [SUBJECT]        the only part that varies — authored, or reviewer-edited
 *   [CONSTRAINTS]    locked
 *   [REFERENCES]     approved images, attached by the caller (see references.ts)
 *   [SEED]           captured on generation, stored with the revision
 *
 * The prose in this file is the locked block from `assets/scene-prompts.md`,
 * moved into code because R3.1 says the prefix is a code constant. It is
 * reproduced word for word; that document explains *why* each clause is there
 * and is the thing to read before touching any of it.
 *
 * ONE DELIBERATE DIFFERENCE from the document: its single prefix block is split
 * here at the paragraph boundary — the register / camera / floor paragraphs are
 * the STYLE PREFIX, and the final prohibitions paragraph is CONSTRAINTS. Every
 * word survives; assembly puts the prohibitions after the subject instead of
 * before it, which is where R3.1 wants them and also the position where a model
 * is least likely to have forgotten them.
 */
import type { SceneRow } from './types';

/** Paragraphs 1–3 of the locked block: register, camera, floor and quiet bands. */
export const SCENE_STYLE_PREFIX = `Flat vector background illustration of an interior space, empty of people.
Simple flat colour fill, no gradients, no photographic texture, no rendered
lighting. Thin, soft, low-contrast outlines — noticeably lighter and finer
than a foreground character's outline would be. Muted, desaturated palette,
slightly darkened overall, as though the whole image sits one step back from
the viewer. Restrained editorial illustration: shapes and planes, not detail.

Straight-on eye-level view, camera at the eye height of a standing adult.
The horizon line sits about two-fifths of the way down from the top of the
frame. No tilt, no high angle, no low angle, no wide-angle distortion, no
converging verticals. Gentle one-point perspective with the vanishing point
off centre. 16:9 landscape.

The lower third of the frame is continuous, unobstructed floor running the
full width — an uninterrupted walkable surface with nothing standing on it
and nothing in front of it. Keep three vertical bands quiet and low in
contrast: the left band, the centre band, and the right band, from the
middle of the frame down to the bottom edge. Quiet means plain wall, plain
floor, or an even distant surface — no bright window, no lamp, no monitor,
no tall object, no strong edge, no light source. Put every piece of visual
interest either in the upper quarter of the frame or in the two narrow gaps
between those bands. Keep the subject inside the central vertical column so
a tall centre crop of this image still reads as the same room.`;

/** Paragraph 4 of the locked block: the prohibitions. M7 R3.3 lives here. */
export const SCENE_CONSTRAINTS = `No people, no figures, no faces, no human silhouettes, no reflections of
people. No text, letters, numerals, handwriting, signage, labels, logos,
brand marks, book spines, keyboard legends, or screen content of any kind —
every board, screen, page, poster, box, and sign is a blank, empty surface
of flat colour. No hard directional light, no cast shadows, no lens flare,
no bokeh, no photographic depth of field. Avoid large areas of deep teal,
rust orange, or light blue.`;

/**
 * Sent alongside the attached cast cutouts. `assets/scene-prompts.md` step 3
 * calls this the trick worth taking from that file: it binds palette and line
 * weight to the actual artwork the scene has to sit under, rather than to a
 * verbal description of it. The "draw no people" clause is repeated because
 * attaching pictures of people is exactly what makes a model draw people.
 */
export const REFERENCE_INSTRUCTION = `These figures will be placed into this scene. Match their palette and their
world, but draw the background with a lighter, finer outline than theirs.
Draw no people.`;

/**
 * Authored subject blocks.
 *
 * Only the keys a lesson actually references get one — generation is lazy and
 * key-bound, and `storage_path IS NULL` is a normal steady state, not a backlog.
 * These five are what lesson 1 needs. The other twenty-five fall through to
 * deriveSubject() below, which produces a first draft to be edited, not sent.
 *
 * The three office keys share the anchor's material vocabulary on purpose —
 * warm-grey walls, pale grey-green flooring, light wood — because the index
 * says they are the same floor seen three times.
 */
export const SCENE_SUBJECTS: Record<string, string> = {
  // ---- THE ANCHOR. Generate this one first, alone, and regenerate until it is
  // right: it is the reference for every scene that follows. ----
  'office-desk-cluster': `A small cluster of three or four office desks pushed together into one pod,
seen from a short distance. Plain desk surfaces, a few closed slim monitors
turned away from the viewer with blank dark screens, simple task chairs, a
low cabinet against the far wall. Soft neutral daylight from a window high
on the left, outside the frame. Warm-grey walls, pale grey-green flooring,
light wood desk tops. Relaxed and lived-in rather than formal — a mug, a
plant, a folded jacket over a chair back, all small and low.

Keep the left third and the centre third completely clear and quiet from the
middle of the frame to the bottom edge: unbroken floor below, plain wall
above, nothing standing in either band. The desk pod sits to the right of
centre and its far edge stays above the horizon line. The floor runs
uninterrupted across the full width of the lower third.

Draw no people of any kind. Every screen, board and surface is blank.`,

  // Sibling of the anchor. `group` occupancy, so all three bands must stay
  // walkable — which is why the desk rows are pushed above the horizon rather
  // than merely away from one side.
  'office-openplan': `A wide view down a long open-plan office floor, rows of desks receding
towards the far wall. Warm-grey walls, pale grey-green flooring, light wood
desk tops, simple task chairs, a run of low storage along the right wall.
Soft neutral daylight from tall windows high on the left, outside the frame.
Everyday and unremarkable — the room a team simply works in.

Every desk row sits entirely above the horizon line, receding into the upper
half of the frame. The lower half is open floor: unbroken, quiet, and clear
across the full width, with nothing standing in the left, centre or right
band and nothing lying on it.

Draw no people of any kind. Every screen, board and surface is blank.`,

  // Sibling of the anchor, after hours. Night = dimmer and cooler, still flat
  // and still muted; not a lighting effect, a palette shift.
  'office-empty-evening': `The same open-plan office floor after everyone has gone. Desks empty and
tidied, monitors closed and blank, chairs pushed in at odd angles. Warm-grey
walls reading darker and cooler in the low light, pale grey-green flooring
dimmed, light wood desk tops. Overall palette dim, cool and low in contrast —
evening, not night; the room is clearly still legible. Even ambient light
only, no lamps and no visible light source.

The desk pod and storage sit above the horizon line, right of centre. The
entire lower half is empty, quiet floor across the full width. Nothing stands
in the left, centre or right band. Stillness is the whole subject.

Draw no people of any kind. Every screen, board and surface is blank.`,

  // The awkward one. A meeting room's own furniture wants to occupy exactly the
  // floor the cast stands on, so the table is pushed wholly beyond the horizon.
  // Worth checking on review that it still reads as a meeting room.
  'meeting-room': `A meeting room seen from just inside the door. A long plain table with simple
chairs around it, sitting entirely in the far half of the room. One large
wall-mounted display on the far wall, switched off — a flat, dark, empty
rectangle. Warm-grey walls, pale grey-green flooring, light wood table top.
Soft even daylight from a window high on the left, outside the frame.
Restrained and formal: no clutter, nothing on the table.

The table's nearest edge sits above the horizon line, so the whole lower half
of the frame is open, unbroken floor across the full width. The display is
centred slightly right on the far wall, in the upper half. Keep the left,
centre and right bands quiet from the middle of the frame to the bottom edge.

The display surface is absolutely blank: no interface, no windows, no icons,
no charts, no slides, no logos, no letters, no numerals, no reflections of
anything. It is one flat dark rectangle and nothing else. The table surface is
bare — no laptops, no papers, no notebooks, no cups.

Draw no people of any kind.`,

  // The hard case. The model's prior for "whiteboard" is a whiteboard WITH
  // WRITING ON IT — the scene equivalent of the checkerboard trap, where the
  // thing being excluded is the thing the word means. Hence the enumeration.
  whiteboard: `A small meeting corner with one large wall-mounted board, wiped completely
clean. The board is a single unbroken rectangle of flat off-white with a
thin pale grey frame and a narrow empty tray along its bottom edge. Nothing
is on the board and nothing is on the tray. Plain warm-grey wall around it,
pale grey-green flooring, soft even daylight. One simple chair at the far
right edge of the frame, low and small.

The board occupies the upper half of the frame and is centred slightly left.
Its lower edge sits above the horizon line. The lower third of the frame is
plain, empty floor across the full width. Keep the left, centre and right
bands quiet from the middle of the frame to the bottom edge.

The board surface is absolutely blank. No writing, no handwriting, no marker
strokes, no letters, no numbers, no diagrams, no arrows, no boxes, no grids,
no lines, no sticky notes, no magnets, no smudges, no ghosting or half-erased
ink, no pens, no erasers. It is an empty flat rectangle of colour and nothing
else.

Draw no people of any kind.`,

  // ---- Round two: authored for lessons 2-4, 2026-08-21. ----
  // The library has to GROW per lesson or every lesson looks like the last one.
  // Four lessons sharing five keys put 22 frames in one room, which is what these
  // are for. All four reuse the anchor's material vocabulary — warm-grey walls,
  // pale grey-green flooring, light wood — because they are the same building.
  //
  // `call-multi` is deliberately NOT here. Its seed brief asks for a grid of call
  // participants, which collides head-on with the no-people rule, and a framed
  // rectangle of UI is exactly what made `whiteboard` fail three times: this LoRA
  // reads a blank panel as a screen and fills it with invented text.

  'one-to-one': `A small side room set for two, seen straight on. Two simple low chairs
angled slightly towards each other, a small low side table between them, a
closed door on the far wall, one narrow shelf with a plant. Warm-grey walls,
pale grey-green flooring, light wood on the table and door. Soft even
daylight from a window high on the left, outside the frame. Quiet and
unremarkable — a room for a conversation nobody wants an audience for.

The chairs and table sit to the right of centre and their far edges stay
above the horizon line. Keep the left band and the centre band clear and
quiet from the middle of the frame to the bottom edge: unbroken floor below,
plain wall above, nothing standing in either.

Draw no people of any kind. Every surface is blank.`,

  'corridor-chat': `An office corridor seen along its length, opening into a wider breakout edge
on the right. Plain walls, a run of low storage against the right wall, one
closed door set flush in the left wall, a tall narrow window at the far end.
Warm-grey walls, pale grey-green flooring, light wood on the door and
storage. Soft even daylight from the window at the far end, which is small
and distant. Ordinary and slightly anonymous — the place a decision gets
changed on the way to somewhere else.

The corridor recedes into the upper half of the frame and the storage run
stays above the horizon line. The lower half is open floor, unbroken and
quiet across the full width, with nothing standing in the left, centre or
right band. Keep the floor clear of the doorway itself.

Draw no people of any kind. Every surface is blank.`,

  'home-desk': `A simple desk at home against a plain wall, seen from a short distance. One
small desk with a bare wooden top, one plain chair pushed in, a closed slim
laptop turned away from the viewer with its lid down, a mug, a low stack of
two books, one small plant. A window high on the left, outside the frame.
Warm off-white walls, pale wood flooring, light wood desk top. Domestic and
calm rather than styled — smaller and softer than the office keys.

The desk sits to the right of centre and its far edge stays above the
horizon line. Keep the left band and the centre band clear and quiet from
the middle of the frame to the bottom edge: unbroken floor below, plain wall
above, nothing standing in either.

Draw no people of any kind. The laptop is closed and every surface is
blank.`,

  'canteen': `An empty office canteen, seen across the room. Two or three long tables with
plain light wood tops and simple benches, a serving counter along the far
wall, tall windows above the counter. Warm-grey walls, pale grey-green
flooring, light wood tables. Soft even daylight from the tall windows.
Everyday and a little institutional — bright, hard-surfaced, unglamorous.

THE ROOM IS EMPTY. No diners, no queue, no staff, no trays, no plates, no
food on any surface.

Every table sits entirely above the horizon line, receding into the upper
half of the frame. The lower half is open floor: unbroken, quiet and clear
across the full width, with nothing standing in the left, centre or right
band and nothing lying on it.

Draw no people of any kind. Every surface is blank.`,

  // Same hazard as `whiteboard`, and the same mitigation: establish the ROOM
  // first and let the boards arrive second. Leading with the board is what
  // produced a device mockup with no room at all — see STATE.md.
  'whiteboard-wall': `A plain workshop room interior with a visible wall and floor, seen straight
on. Along the upper part of the far wall runs a continuous run of two large
blank boards, thin frames, edge to edge. One simple chair at the far right
edge of the frame, low and small. Warm-grey walls, pale grey-green flooring,
light wood chair legs. Soft even daylight from a window high on the left,
outside the frame.

The board run occupies the upper half of the frame and its lower edge sits
above the horizon line. The lower half of the frame is plain, empty floor
across the full width. Keep the left band and the centre band quiet from the
middle of the frame to the bottom edge.

Every board surface is absolutely blank. No writing, no handwriting, no
marker strokes, no letters, no numbers, no diagrams, no arrows, no boxes, no
grids, no lines, no sticky notes, no magnets, no smudges, no ghosting or
half-erased ink, no pens, no erasers. They are empty flat rectangles of
colour and nothing else. They are boards on a wall, not screens or monitors.

Draw no people of any kind.`,
};

/** Which tag slot means what. `db/03-seed-scenes.sql` documents the vocabulary. */
const OCCUPANCY_FLOOR: Record<string, string> = {
  solo: 'Keep the centre band clear and quiet from the middle of the frame to the bottom edge.',
  pair: 'Keep two of the three vertical bands clear and quiet from the middle of the frame to the bottom edge.',
  group: 'Keep all three vertical bands — left, centre and right — clear and quiet from the middle of the frame to the bottom edge.',
};

const LIGHT_CLAUSE: Record<string, string> = {
  day: 'Soft even daylight from a window high outside the frame. No visible light source.',
  night:
    'Low, cool, dim ambient light — evening rather than pitch dark, and the room still clearly legible. No visible light source, no lamps, no glow.',
};

/**
 * A first-draft subject for a key nobody has authored yet.
 *
 * The mapping is the one written down in `assets/scene-prompts.md`: title
 * becomes the opening noun phrase, the description's contents sentence becomes
 * the object list, its quiet clause is layered on, and the four tags set floor
 * width, materials, formality and light. The narrative sentence is discarded —
 * that is direction for M2's casting, not for the illustrator.
 *
 * This is deliberately mechanical and deliberately thin. It gives a reviewer
 * something to edit in the CMS; it is not a substitute for authoring the block,
 * and the five keys above show what an authored one looks like.
 */
export function deriveSubject(scene: SceneRow): string {
  const [setting = 'office', occupancy = 'pair', register = 'neutral', light = 'day'] = scene.tags;

  // Every seed description is written in the same three parts, in this order:
  // what is in the room, what the room is FOR, and where the quiet background
  // is. So the first sentence is the object list, any sentence about quiet or
  // clear space is per-key art direction that outranks the generic clause, and
  // whatever is left is the narrative sentence — which is direction for M2's
  // casting, not for the illustrator, and is dropped.
  const sentences = (scene.description ?? '').trim().split(/(?<=\.)\s+/).filter(Boolean);
  const isQuiet = (s: string) => /\bquiet\b|\bclear\b|\bleave\b/i.test(s);
  const contents = sentences[0] && !isQuiet(sentences[0]) ? sentences[0] : '';
  const quiet = sentences.filter(isQuiet);

  return [
    `${scene.title}. ${contents}`.trim(),
    `A ${setting} interior, ${register} in register. ${LIGHT_CLAUSE[light] ?? LIGHT_CLAUSE.day}`,
    [OCCUPANCY_FLOOR[occupancy] ?? OCCUPANCY_FLOOR.pair, ...quiet].join(' '),
    'Draw no people of any kind. Every screen, board and surface is blank.',
    '[DRAFT — derived from the seed row, not authored. Edit before generating:\n' +
      'name the furniture, the palette, and anything that must stay above the\n' +
      'horizon line, then delete this note.]',
  ].join('\n\n');
}

/** The subject the CMS shows first: authored if there is one, derived if not. */
export function subjectFor(scene: SceneRow): { subject: string; authored: boolean } {
  const authored = SCENE_SUBJECTS[scene.key];
  return authored ? { subject: authored, authored: true } : { subject: deriveSubject(scene), authored: false };
}

/**
 * Assemble the prompt actually sent. Order is R3.1's: prefix, subject,
 * constraints — plus the reference instruction only when references are
 * attached, because promising the model figures and sending none reads as a
 * missing input.
 */
export function assemblePrompt(subject: string, opts: { withReferences: boolean }): string {
  return [
    SCENE_STYLE_PREFIX,
    subject.trim(),
    SCENE_CONSTRAINTS,
    ...(opts.withReferences ? [REFERENCE_INSTRUCTION] : []),
  ].join('\n\n');
}

/** Guard against a runaway prompt (M8 R3.3, input caps). */
export const SUBJECT_MAX = 4000;
