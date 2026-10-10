/**
 * The `next/image` loader. Points every artwork URL at a file that already
 * exists, instead of at Vercel's optimiser.
 *
 * WHAT CHANGES AND WHAT DOES NOT
 * ------------------------------
 * Only the URL. `next/image` still builds the `srcset`, still honours `sizes`,
 * still lazy-loads the shelf and eager-loads the stage, and `getImageProps()`
 * in player/frames/index.tsx still returns the exact candidate list the real
 * element will use, so the next-frame prefetch keeps warming the same cache
 * entry the element then asks for. Every component keeps its `quality` prop and
 * its `sizes` string, and all of it means what it always meant.
 *
 * What goes away is `/_next/image?url=...&w=...&q=...`. A custom loader
 * bypasses that endpoint entirely, which is the whole point: no transformation
 * is billed, no optimiser cache is written, and the bytes a learner downloads
 * are a static object out of the bucket via the proxy, which the CDN can hold
 * for a year.
 *
 * `quality` IS IGNORED HERE, ON PURPOSE
 * ------------------------------------
 * Quality is an encoding decision, and the encoding now happens once, offline,
 * in scripts/build-image-variants.mjs — which applies the same numbers the
 * components ask for (75 for a shelf card, 85 for the stage and the cast).
 * Honouring the prop here would mean a second axis of pre-built files that
 * differ only in a number no caller varies at runtime. The props stay because
 * they are what the encoder is keyed off; they are read at build time instead
 * of request time.
 *
 * ANYTHING THAT IS NOT ARTWORK PASSES THROUGH UNTOUCHED. A custom loader is
 * global, so a future `<Image src="/logo.svg">` must not be rewritten into a
 * bucket path that was never generated. Such a src is returned as-is, which
 * serves the real file at its real size — the same thing `unoptimized` does.
 */
import { ART_PREFIX, ladderWidth, variantPath } from './ladder';

export default function artLoader({ src, width }: { src: string; width: number }): string {
  /*
   * The illustrated set in web/public/art (tools/publish_art.py) ships two widths
   * per scene: 1344 and a 768 `-sm` file. Phones and small tiles get the small
   * one. Cast cutouts ship at one size and pass through.
   */
  if (src.startsWith('/art/scenes/') && width <= 768 && !src.endsWith('-sm.webp')) {
    return src.replace(/\.webp$/, '-sm.webp');
  }
  if (!src.startsWith(ART_PREFIX)) return src;

  const path = src.slice(ART_PREFIX.length);

  // A src that already names a variant (or anything without a plain extension)
  // is left alone rather than double-suffixed.
  if (/-w\d+\.webp$/.test(path)) return src;

  return ART_PREFIX + variantPath(path, ladderWidth(width));
}
