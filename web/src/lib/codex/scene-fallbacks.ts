/**
 * Per-key CSS gradients and the cast sizing constants.
 *
 * This file lived under `components/reader/` until the reader it was written
 * for was deleted. Nothing else in that directory survived, but this did — the
 * shelf and the player both read from it — so it moved here rather than being
 * the last inhabitant of a folder named after something that no longer exists.
 * The sizing notes below are the expensive part and are unchanged.
 *
 * Per-key CSS gradients, used when a scene has no approved image.
 *
 * `storage_path IS NULL` is a NORMAL STEADY STATE, not a backlog — generation is
 * lazy and key-bound — so this is a first-class rendering path, not an error
 * path. M7 R5.4: a missing scene degrades to a flat treated background and never
 * breaks a frame.
 *
 * Every fallback is built the same way: a WALL behind, a FLOOR band in front, and
 * a horizon seam between them at 40% — the same two-fifths the generated scenes
 * are prompted for, because that is where a bottom-anchored cutout's eye level
 * lands (see REF_H / FIG_PCT below, and their use in player/frames/cast.tsx).
 *
 * THE FLOOR IS THE PART THAT MATTERS. The first version of this map was a single
 * dark fade per key. It looked fine empty, but a figure standing on it had no
 * ground plane to stand ON and no surface for a contact shadow to fall on, so the
 * cast read as pasted onto the frame however good the backdrop was. These are
 * also lifted well off black: a bright cutout on a near-black field separates so
 * hard that nothing can reconcile the two.
 */
const horizon = (wall: string, floorNear: string, floorFar: string) =>
  `linear-gradient(to bottom, transparent 0 38%, ${floorFar} 43%, ${floorNear} 100%), ${wall}`;

export const SCENE_FALLBACK: Record<string, string> = {
  'office-openplan': horizon(
    'linear-gradient(160deg,#3C4E66 0%,#2C3B4E 70%,#243040 100%)',
    '#2B3644',
    '#36434F',
  ),
  'office-desk-cluster': horizon(
    'radial-gradient(120% 90% at 40% 55%,#42566A 0%,#2C3B4B 62%,#243140 100%)',
    '#2E3947',
    '#3A4753',
  ),
  'office-empty-evening': horizon(
    'radial-gradient(110% 85% at 55% 34%,#26364A 0%,#1A2634 60%,#141E29 100%)',
    '#1C2531',
    '#24303D',
  ),
  'meeting-room': horizon(
    'linear-gradient(150deg,#42506B 0%,#2E3A4E 58%,#26313F 100%)',
    '#2D3745',
    '#3A4553',
  ),
  whiteboard: horizon(
    'linear-gradient(170deg,#4A5A6C 0%,#35434F 55%,#2B3743 100%)',
    '#313C48',
    '#3E4A56',
  ),
};

/**
 * A key with no gradient of its own still gets a floor.
 *
 * Twenty-five of the thirty keys are not in the map above, and returning a flat
 * colour for those would reintroduce exactly the no-ground-plane problem the map
 * exists to fix. A neutral room is a better default than a void.
 */
export const SCENE_FALLBACK_DEFAULT = horizon(
  'linear-gradient(155deg,#3A4657 0%,#2A3442 65%,#222B37 100%)',
  '#28313D',
  '#333D49',
);

/**
 * The gradient for a key. Always a `background-image` value, never a colour.
 *
 * That matters: the caller sets background-image as a LONGHAND. Returning a bare
 * colour here would force the caller back to the `background` shorthand, and the
 * shorthand is what silently resets background-size to `auto` and
 * background-repeat to `repeat` — the tiling bug this project already paid for
 * once. A frame with no scene at all is handled by the caller with
 * backgroundColor instead.
 */
export function sceneFallback(key: string): string {
  return SCENE_FALLBACK[key] ?? SCENE_FALLBACK_DEFAULT;
}

/** Shared scale denominator: the tallest trimmed cutout. */
export const REF_H = 645;
/** Figure height as a % of stage height, applied through the shared factor. */
export const FIG_PCT = 66;
/** Gap between the top of a figure and its bubble, in % of stage height. */
export const BUBBLE_GAP = 2.5;

/**
 * How much stage WIDTH the reference figure may occupy.
 *
 * FIG_PCT alone is denominated in stage HEIGHT, which is what keeps the roster's
 * relative heights, and says nothing about whether two figures fit side by side.
 * On 16:9 that never mattered — a figure lands around 19% of the width. Rotate to
 * 9:16 and the same 66% of a much taller box becomes roughly half the width, so
 * two characters overlap.
 *
 * READ REF_W BELOW BEFORE CHANGING HOW THIS IS APPLIED. It must scale every
 * figure by ONE shared factor, never per-image.
 */
export const FIG_MAX_W = 0.34;

/**
 * Reference figure WIDTH, the companion to REF_H — and the whole point is that
 * it is a constant rather than each cutout's own width.
 *
 * THIS EXISTS BECAUSE THE OBVIOUS VERSION IS A BUG THAT SHIPPED. Clamping each
 * figure against its own rendered width divides by that image's aspect ratio,
 * and the cutouts are 152 to 368 px wide against a near-constant 591 to 633 px
 * tall. So a wide pose gets clamped over twice as hard as a narrow one, and a
 * character visibly shrinks when they raise their arms — Maya at 175 px wide
 * neutral against 313 px happy, Sam at 221 against 368.
 *
 * That is the failure the decisions table already forbids: "Cast scaled by
 * HEIGHT, never width", and "by a shared factor, not to a common height". The
 * clamp has to obey it too.
 *
 * So the shrink factor is computed once from REF_W/REF_H and applied to every
 * figure equally. It depends only on the stage's dimensions — never on which
 * cutouts a frame happens to contain — so relative heights survive exactly and
 * nothing changes size between frames.
 *
 * 300 sits above the 85th percentile of real cutout widths rather than at the
 * 368 px maximum: pinning it to the widest arms-up pose would shrink every
 * ordinary frame to accommodate a rare one. At 300 the two widest poses still
 * fit side by side.
 */
export const REF_W = 300;
