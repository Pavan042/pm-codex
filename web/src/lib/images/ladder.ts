/**
 * The one place that knows what sizes artwork exists in, and what those files
 * are called.
 *
 * WHY THIS EXISTS
 * ---------------
 * Until now the site shipped PNGs and let Vercel's image optimiser re-encode
 * them to AVIF/WebP on demand. That works, and it is metered: every distinct
 * (image, width, quality) is a billed "transformation" plus a cache write, and
 * a curriculum of thirty scenes, twenty-eight poses and twenty-six covers —
 * each at two or three widths, on a plan whose free tier is five thousand
 * transformations — burns through the allowance on traffic that has not
 * arrived yet. Re-encoding is also work we already know the answer to: the art
 * is drawn once, offline, on a machine with a GPU. There is nothing about it
 * that has to be decided at request time.
 *
 * So the encoding moved to where the drawing happens. Every asset is written
 * into the bucket ONCE, up front, as WebP, at each width the site can actually
 * ask for (scripts/build-image-variants.mjs). `next/image` still does all its
 * usual work — srcset, sizes, lazy loading, the prefetch in frames/index.tsx —
 * but its custom loader (loader.ts) now points at those pre-built files instead
 * of at `/_next/image`, so the optimiser is never invoked and nothing is
 * transformed, resized or re-encoded on the critical path.
 *
 * THE WIDTHS, AND WHY THESE THREE
 * -------------------------------
 * 768 is the ceiling because the source art IS 768x432 — the old optimiser was
 * being asked for 1180 and 1920 by `artSizes()` and quietly returned the same
 * 768 pixels every time, because it does not upscale. Below that, 384 is a
 * shelf card at 1x and a phone-width stage at 1x, and 256 is a cutout in its
 * 45vw column on a phone.
 *
 * THE LIST IS NOT A PREFERENCE, IT IS A CONTRACT WITH next.config.ts. Whatever
 * `deviceSizes` and `imageSizes` are set to there is what `next/image` puts in
 * a `srcset`, and each entry carries a `w` descriptor the browser uses to
 * choose. A descriptor with no file behind it still gets chosen — the loader
 * rounds up to a rung that does exist — so the picture is right but the browser
 * was told a width that was not true, and it made its bandwidth decision on it.
 * Keeping the two lists identical is what stops that: 256 is on this ladder
 * precisely because `imageSizes` emits a 256w candidate for the cutout column.
 * Change one list and change the other, then re-run the encoder.
 *
 * All three widths are built for cast cutouts too, even though a pose is only
 * ~240px wide, and that is deliberate rather than sloppy: see NEVER UPSCALED.
 */

/** The widths every asset is built at, ascending. */
export const LADDER = [256, 384, 768] as const;

/** The widest rung — what a caller gets when it asks for more than we have. */
export const LADDER_MAX = LADDER[LADDER.length - 1];

/**
 * NEVER UPSCALED — and why the name is a request, not a measurement.
 *
 * A file called `...-w768.webp` is "the version you get when you ask for 768",
 * not "a 768-pixel-wide image". If the source is narrower — every cast cutout
 * is, at ~200-280px — the rung is written at the source's own size and the
 * extra pixels are simply not invented.
 *
 * This is exactly how Vercel's optimiser behaved, and keeping it identical is
 * load-bearing rather than tidy: `intrinsicHeight()` in player/frames/cast.tsx
 * recovers a pose's true height by undoing the density descriptor the browser
 * matched, and its whole premise is a stated one — "the optimiser never
 * upscales, so asking for a width no pose exceeds guarantees the file that
 * comes back is the pose at its own full size". Both rungs therefore have to
 * exist as DISTINCT URLs even when they hold identical bytes, so that the `1x`
 * and `2x` candidates stay distinguishable and that division still comes out
 * right. Collapsing them to one URL would make every retina figure half height.
 */
export const NEVER_UPSCALED = true;

/** The route that serves artwork. Kept here so loader and helper agree. */
export const ART_PREFIX = '/api/art/';

/**
 * The rung to serve for a requested width: the narrowest one that covers it.
 *
 * `next/image` asks in terms of its configured `deviceSizes`/`imageSizes`,
 * which next.config.ts pins to this same ladder — so in practice this is an
 * identity function and exists for the case where it is not.
 */
export function ladderWidth(requested: number): number {
  return LADDER.find((w) => w >= requested) ?? LADDER_MAX;
}

/**
 * The storage path of one rung of an asset.
 *
 *   scenes/office-openplan/6f1c...e2.png  ->  scenes/office-openplan/6f1c...e2-w768.webp
 *
 * The original is left exactly where it is and still named in the database.
 * Variants are derived from it by name alone, which is what lets the proxy
 * authorise one by authorising the original (see the route) and what lets the
 * loader build one in the browser without knowing anything about the bucket.
 */
export function variantPath(originalPath: string, width: number): string {
  return `${stripExtension(originalPath)}-w${width}.webp`;
}

/**
 * The inverse: the original a variant path was derived from, minus its
 * extension. `null` when the path is not a variant at all.
 *
 * Unambiguous because no original's filename ends in `-w<digits>`: scene and
 * cover files are named with a UUID (hex and hyphens — `w` is not a hex digit)
 * and poses are named with a mood word. If that ever stops being true, the
 * collision is a variant shadowing an original, and the route's fallback still
 * serves real bytes rather than a 404.
 */
export function variantSource(path: string): { base: string; width: number } | null {
  const m = /^(.*)-w(\d+)\.webp$/.exec(path);
  if (!m) return null;
  return { base: m[1], width: Number(m[2]) };
}

/** A path with its extension removed; unchanged if it has none. */
export function stripExtension(path: string): string {
  const dot = path.lastIndexOf('.');
  const slash = path.lastIndexOf('/');
  return dot > slash ? path.slice(0, dot) : path;
}
