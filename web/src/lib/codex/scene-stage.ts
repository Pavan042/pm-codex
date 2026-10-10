/**
 * Every character is the SAME size in every frame of every lesson. The rooms
 * are fitted to the people, never the other way round.
 *
 * WHY. The rooms were drawn with different cameras: a desk is 27% of the image
 * height in `office-desk-cluster` and a table was 18% in the old
 * `meeting-room`. Sizing people by the screen made adults child-sized beside
 * some desks. Sizing them by each room made them jump in size from one frame
 * to the next whenever the room changed. Both read as gimmicky. So the person
 * is fixed (PERSON) and each room is scaled until its furniture matches.
 *
 * HOW. The player fits the room image to the stage by height on every screen
 * (wide screens get blurred side bands, narrow ones crop the sides), so "image
 * height" and "stage height" are the same length. A figure is PERSON of that
 * height. Each room records where people stand in it and how tall an adult
 * would be at that spot in the ORIGINAL picture (measured from the furniture:
 * an adult is about 2.3 times a desk's height). The room is then zoomed by
 * PERSON / person:
 *
 *   zoom > 1  the room is too wide: scaled up about its floor line, which
 *             trims ceiling. Kept small (at most ~1.2) so the art stays sharp.
 *   zoom < 1  the room is too close: scaled down about its bottom edge, so the
 *             floor never leaves a gap. The top gap sits under the top bar and
 *             blends into the blurred fill.
 *
 * Rooms that needed more than that were redrawn at the right camera distance
 * (October 2026: call, meeting-room, whiteboard-wall). `canteen` is still the
 * old wide shot at a larger zoom, pending a redraw.
 *
 * A new scene must be added here, or it falls back to DEFAULT_ROOM. Check a new
 * entry by compositing the cast into it before shipping (tools/stage_check.py).
 */
export type Room = { floor: number; person: number };

/** An adult's height on screen, as a fraction of the stage height. Same everywhere. */
export const PERSON = 0.62;

export const DEFAULT_ROOM: Room = { floor: 0.84, person: PERSON };

/** Measured on the art in web/public/art/scenes. floor and person are image fractions. */
export const SCENE_ROOM: Record<string, Room> = {
  'call': { floor: 0.82, person: 0.6 },
  'canteen': { floor: 0.8, person: 0.46 },
  'corridor-chat': { floor: 0.9, person: 0.58 },
  'home-desk': { floor: 0.82, person: 0.62 },
  'meeting-room': { floor: 0.8, person: 0.55 },
  'office-desk-cluster': { floor: 0.8, person: 0.66 },
  'office-empty-evening': { floor: 0.82, person: 0.52 },
  'office-openplan': { floor: 0.86, person: 0.54 },
  'one-to-one': { floor: 0.82, person: 0.54 },
  'stairwell': { floor: 0.9, person: 0.62 },
  'whiteboard-wall': { floor: 0.86, person: 0.6 },
  'whiteboard': { floor: 0.9, person: 0.6 },
};

/**
 * How a frame's room is placed, and where feet go on screen.
 *
 *   zoom     scale applied to the room image
 *   originY  the point it is scaled about, as a fraction of image height
 *   floor    where feet land on screen after the zoom
 *   person   always PERSON
 */
export type Stage = { zoom: number; originY: number; floor: number; person: number };

export function stageFor(sceneKey: string | null | undefined): Stage {
  const room = (sceneKey && SCENE_ROOM[sceneKey]) || DEFAULT_ROOM;
  const zoom = PERSON / room.person;
  if (zoom >= 1) return { zoom, originY: room.floor, floor: room.floor, person: PERSON };
  // Scaled about the bottom edge, the floor line rises with the picture.
  return { zoom, originY: 1, floor: 1 - (1 - room.floor) * zoom, person: PERSON };
}

export const DEFAULT_STAGE: Stage = stageFor(null);

/** The scene art's aspect, width over height. Every /art scene is 1344 x 768. */
export const SCENE_ASPECT = 1344 / 768;
