'use client';

/**
 * The cast standing in a scene, and their speech.
 *
 * ============================================================================
 * THE SIZING RULES HERE ARE INHERITED, NOT INVENTED. Read before changing.
 * ============================================================================
 *
 * These constants were paid for once already in the previous reader, and the
 * comments in `scene-fallbacks.ts` record what each of them cost. The two that
 * matter most:
 *
 *   1. CAST ARE SCALED BY HEIGHT, NEVER BY WIDTH. The cutouts run 152–368px
 *      wide against a near-constant 591–633px tall, so clamping a figure
 *      against its own width divides by that pose's aspect ratio — and a
 *      character visibly shrinks when they raise their arms.
 *
 *   2. THE SHRINK FACTOR IS SHARED, NEVER PER-IMAGE. It is computed once from
 *      REF_W/REF_H and the stage's shape, so relative heights between
 *      characters survive exactly and nobody changes size between frames.
 *
 * What is new is that the shrink factor is CSS rather than JavaScript. The old
 * reader recomputed it in a layout pass on every resize; but the whole
 * expression scales with stage width, so it depends only on the stage's ASPECT
 * — 1 at 16:9, ~0.62 at 9:16 — and a custom property per aspect does the same
 * job with no measuring and no resize listener.
 *
 * Two things still need the browser, and they are what `useLayoutEffect` below
 * is for: each cutout's intrinsic height (which is what keeps a short character
 * shorter), and de-colliding two speakers' bubbles, which cannot be done
 * declaratively because it depends on rendered text metrics.
 */
import Image from 'next/image';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { BUBBLE_GAP, FIG_MAX_W, FIG_PCT, REF_H, REF_W } from '@/lib/codex/scene-fallbacks';
import type { CastFigure } from '@/lib/codex/types';

/**
 * The width every cutout is requested at — NOT a layout number.
 *
 * It has to be >= the widest pose in the bucket (380px today) for the reason
 * the `onLoad` handler below explains: the optimiser never upscales, so asking
 * for a width no pose exceeds guarantees the file that comes back is the pose
 * at its own full size, which is the only thing that makes its real height
 * recoverable. 384 is a width Next already generates.
 *
 * Exported alongside the quality because the prefetch in `frames/index.tsx`
 * has to ask for the SAME candidate this element will ask for; two copies that
 * drifted apart would warm one cache entry and then request another.
 */
export const CUTOUT_W = 384;
export const CAST_QUALITY = 85;

/**
 * Undo the density the browser folded into `naturalHeight`.
 *
 * `naturalWidth`/`naturalHeight` are NOT the file's pixel dimensions when the
 * image has a srcset — the browser divides them by the density it inferred for
 * the candidate it picked. That is why this has to be computed rather than
 * read: with a plain <img> the density was always 1 and `naturalHeight` was the
 * pose's real height; with a srcset it silently became the height divided by
 * something between 1 and 3, and every figure was scaled by a different wrong
 * number — one character half-height beside another at nine-tenths.
 *
 * The density is read from the DESCRIPTOR the browser matched, not from the
 * width in the URL, and the difference is not academic: with no `sizes` Next
 * emits `...w=384 1x, ...w=828 2x`, because 768 is not a width it will serve
 * and it rounds up to the next one it will. Dividing 828 by 384 gives 2.16
 * where the browser used exactly 2, and every retina figure would come out 8%
 * tall. The descriptor is the browser's own answer to the question.
 *
 * No srcset, or no entry matching, means there is no scaling to undo — hence
 * the fallback of 1, which is what the plain <img> always had.
 */
function intrinsicHeight(img: HTMLImageElement): number {
  if (!img.naturalHeight) return REF_H;
  return img.naturalHeight * srcsetDensity(img);
}

function srcsetDensity(img: HTMLImageElement): number {
  const set = img.srcset;
  const current = img.currentSrc;
  if (!set || !current) return 1;
  try {
    const href = new URL(current, window.location.href).href;
    for (const entry of set.split(',')) {
      const [url, descriptor] = entry.trim().split(/\s+/);
      if (!url || new URL(url, window.location.href).href !== href) continue;
      const x = /^([\d.]+)x$/.exec(descriptor ?? '');
      return x ? Number(x[1]) : 1;
    }
  } catch { /* fall through to 1 */ }
  return 1;
}

/**
 * Whether a cutout ships at exactly one size (the illustrated set in /art).
 *
 * Those files pass through the loader unchanged, so `next/image` would emit
 * `file 1x, file 2x` — one URL twice. Chrome then reports `naturalHeight`
 * divided by 2 while `srcsetDensity` matches the 1x entry, and every figure
 * came out half height. Served without a srcset there is nothing to undo.
 * Exported so the prefetch asks for the same plain URL.
 */
export const isSingleSize = (url: string) => url.startsWith('/art/');

/** Clearance kept between a bubble and the stage edge. */
const EDGE = 10;
/** How close a shifted bubble's own edge may come to its tail. */
const TAIL_INSET = 20;
/** The cast never shrink below this share of their proper height. */
const MIN_FIT = 0.55;

/** The shared shrink factor for a stage of the given aspect. See note above. */
export function shrinkFor(aspectW: number, aspectH: number): number {
  const refHeight = (FIG_PCT / 100) * (aspectH / aspectW); // as a fraction of width
  const refWidth = refHeight * (REF_W / REF_H);
  return Math.min(1, FIG_MAX_W / refWidth);
}

export function CastLayer({ cast }: { cast: CastFigure[] }) {
  const layerRef = useRef<HTMLDivElement | null>(null);

  /**
   * Fit the figures and their speech into the stage, then keep them off each other.
   *
   * A phone cannot hold a full-height figure, a narration band and two lines of
   * dialogue at once, and no fixed percentage survives 26 lessons of varying
   * frame content — tuning one number fixed a frame and broke three. So the
   * layout MEASURES: it shrinks the cast by one shared factor until the tallest
   * speech stack clears the narration, and no further.
   *
   * Order matters and each pass depends on the last:
   *
   *   FIT    one factor for every figure, so relative heights survive (the rule
   *          from scene-fallbacks.ts: shared, never per-image). Reduced only as
   *          far as needed, so a frame with one short line keeps a big figure.
   *   SHIFT  a bubble centred over a speaker near the edge slides back on stage;
   *          the tail cancels the slide, so it still points at who is talking.
   *   LIFT   two speakers whose bubbles collide — the later one holds and the
   *          EARLIER rises, so the exchange still reads in the order it was said.
   *
   * Narration is a CEILING, not a participant. It belongs to the frame rather
   * than to anyone in it and never moves; treating it as something to lift over
   * pushed dialogue clean off the top of the stage.
   */
  const declutter = useCallback(() => {
    const layer = layerRef.current;
    if (!layer) return;

    // Speech order, not DOM order. Bubbles are grouped under their speaker, so
    // DOM order follows where people are STANDING; an exchange has to stack in
    // the order it was said or the reply ends up above the question.
    const els = Array.from(layer.querySelectorAll<HTMLElement>('.cx-cast-bubble'))
      .sort((a, b) => Number(a.dataset.order ?? 0) - Number(b.dataset.order ?? 0));

    const stageEl = layer.closest('.cx-stage') ?? layer;
    const stage = stageEl.getBoundingClientRect();
    if (stage.width === 0) return;

    const gap = (BUBBLE_GAP / 100) * stage.height;
    const figure = layer.querySelector<HTMLImageElement>('.cx-cast img');

    layer.style.setProperty('--cx-fit', '1');
    els.forEach((el) => {
      el.style.setProperty('--shift', '0px');
      el.style.setProperty('--lift', '0px');
    });

    if (els.length === 0) return;

    /** The lowest edge speech may not rise above: the narration, the top bar, or the stage. */
    const ceiling = Math.max(
      stage.top,
      ...Array.from(stageEl.querySelectorAll<HTMLElement>('.cx-bubble, [data-ceiling]')).map(
        (el) => el.getBoundingClientRect().bottom,
      ),
    ) + gap;

    const place = () => {
      // ---- shift: keep each bubble on stage ----
      for (const el of els) {
        el.style.setProperty('--shift', '0px');
        const r = el.getBoundingClientRect();
        let shift = 0;
        if (r.left < stage.left + EDGE) shift = stage.left + EDGE - r.left;
        else if (r.right > stage.right - EDGE) shift = stage.right - EDGE - r.right;
        // Never slide so far that the tail leaves the bubble: a bubble that has
        // lost its tail no longer says who is speaking.
        const limit = Math.max(0, r.width / 2 - TAIL_INSET);
        el.style.setProperty('--shift', `${Math.max(-limit, Math.min(limit, shift))}px`);
      }

      // ---- lift: keep them off each other ----
      const placed: DOMRect[] = [];
      for (let i = els.length - 1; i >= 0; i--) {
        const el = els[i];
        el.style.setProperty('--lift', '0px');
        let rect = el.getBoundingClientRect();
        let lift = 0;
        for (let pass = 0; pass < 2; pass++) {
          for (const p of placed) {
            if (!(rect.left < p.right && rect.right > p.left)) continue;
            const needed = rect.bottom + gap - p.top;
            if (needed > 0) lift += needed;
          }
          if (lift === 0) break;
          el.style.setProperty('--lift', `${lift}px`);
          rect = el.getBoundingClientRect();
        }
        placed.push(rect);
      }
      return Math.min(...els.map((e) => e.getBoundingClientRect().top));
    };

    // ---- fit: shrink the cast until the speech clears the ceiling ----
    const base = figure?.getBoundingClientRect().height ?? 0;
    let fit = 1;
    for (let pass = 0; pass < 5; pass++) {
      const highest = place();
      const over = ceiling - highest;
      if (over <= 0.5 || base === 0) break;
      // MIN_FIT stops a pathological frame shrinking the cast to nothing; it
      // would rather overlap slightly than reduce a character to a smudge.
      const next = Math.max(MIN_FIT, (base * fit - over) / base);
      if (Math.abs(next - fit) < 0.01) break;
      fit = next;
      layer.style.setProperty('--cx-fit', String(fit));
    }
  }, []);

  useLayoutEffect(() => {
    declutter();
  }, [declutter, cast]);

  // The stage changes size with the aspect toggle and with the window; bubble
  // boxes rewrap, so the measurement has to be redone.
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(declutter);
    ro.observe(layer);
    return () => ro.disconnect();
  }, [declutter]);

  if (cast.length === 0) return null;

  return (
    <div className="cx-cast-layer" ref={layerRef}>
      {cast.map((c) => (
        <div className="cx-cast" data-pos={c.position} key={`${c.member}-${c.position}`}>
          {/* A missing cutout must not break the frame — the bubbles and the
              narration still carry the beat (M7 R5.4). */}
          {c.url && (
            /*
             * No `sizes`, deliberately — see CUTOUT_W. A `sizes` string makes
             * the browser pick a w-descriptor candidate whose density is some
             * arbitrary fraction, and that fraction lands inside `naturalHeight`,
             * which is the one number this layout is measured from. Serving one
             * known width costs a few KB on a phone and buys a figure that is
             * the right size.
             *
             * The width/height props are the box the browser assumes BEFORE the
             * image arrives; `.cx-cast img` then sizes by height with
             * `width: auto`, so the real silhouette decides the final box. Both
             * dimensions are overridden in CSS, which is what keeps Next quiet.
             *
             * Eager for the same reason as the stage: only the current frame is
             * mounted, so a cutout is always on screen.
             */
            <Image
              src={c.url}
              alt=""
              width={CUTOUT_W}
              height={REF_H}
              quality={CAST_QUALITY}
              unoptimized={isSingleSize(c.url)}
              loading="eager"
              onLoad={(e) => {
                const img = e.currentTarget;
                const ratio = intrinsicHeight(img) / REF_H;
                // Set on the figure, not the image: the bubble above the head
                // has to know the same number to clear it.
                img.parentElement?.style.setProperty('--fig-h', String(ratio));
                declutter();
              }}
            />
          )}

          {c.says.map((b, n) => (
            <div className="cx-cast-bubble" data-kind={b.kind} data-order={b.order} key={n}>
              <span className="cx-who">{c.member.charAt(0).toUpperCase() + c.member.slice(1)}</span>
              {b.text}
              <span className="cx-bubble-tail" aria-hidden />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
