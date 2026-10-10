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
 *   2. SIZE COMES FROM THE ROOM, NEVER FROM THE FRAME. A figure's feet and
 *      height are fractions of the scene image's height (`stage`, from
 *      lib/codex/scene-stage.ts), and the player fits that image to the stage
 *      by height on every screen. So people and furniture scale together, and
 *      nobody changes size between frames in the same room. (v5 removed both
 *      the per-aspect shrink factor and the per-frame "fit" that made Maya
 *      smaller whenever a frame had dialogue.)
 *
 * Two things still need the browser, and they are what `useLayoutEffect` below
 * is for: each cutout's intrinsic height (which is what keeps a short character
 * shorter), and de-colliding two speakers' bubbles, which cannot be done
 * declaratively because it depends on rendered text metrics.
 */
import Image from 'next/image';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { BUBBLE_GAP, REF_H } from '@/lib/codex/scene-fallbacks';
import { DEFAULT_STAGE, type Stage } from '@/lib/codex/scene-stage';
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
export function CastLayer({ cast, stage = DEFAULT_STAGE }: { cast: CastFigure[]; stage?: Stage }) {
  const layerRef = useRef<HTMLDivElement | null>(null);

  /**
   * Keep the speech on stage and off itself. NEVER resize the people.
   *
   * This used to shrink the whole cast until the tallest speech cleared the
   * narration. It looked like a fix per frame and was a bug across frames: a
   * frame with dialogue drew Maya smaller than the frame before it, in the same
   * room. Figure size now comes only from the room (see scene-stage.ts), so a
   * character is the same size in every frame set there.
   *
   *   SHIFT   a bubble over a speaker near the edge slides back on stage; the
   *           tail cancels the slide, so it still points at who is talking.
   *   LIFT    two speakers whose bubbles collide: the later holds and the
   *           EARLIER rises, so the exchange reads in the order it was said.
   *   BESIDE  a bubble with no room above the head (it would cross the
   *           narration or the top bar) drops to the ceiling and moves to the
   *           side of the head facing the room, tail hidden. Speech still sits
   *           next to its speaker, and nobody changes size.
   *
   * Narration is a CEILING, not a participant: it belongs to the frame and
   * never moves.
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
    const box = stageEl.getBoundingClientRect();
    if (box.width === 0) return;

    const gap = (BUBBLE_GAP / 100) * box.height;
    els.forEach((el) => {
      el.style.setProperty('--shift', '0px');
      el.style.setProperty('--lift', '0px');
      delete el.dataset.beside;
    });
    if (els.length === 0) return;

    /** The lowest edge speech may not rise above: the narration, the top bar, or the stage. */
    const ceiling = Math.max(
      box.top,
      ...Array.from(stageEl.querySelectorAll<HTMLElement>('.cx-bubble, [data-ceiling]')).map(
        (el) => el.getBoundingClientRect().bottom,
      ),
    ) + gap;

    // ---- shift: keep each bubble on stage ----
    for (const el of els) {
      const r = el.getBoundingClientRect();
      let shift = 0;
      if (r.left < box.left + EDGE) shift = box.left + EDGE - r.left;
      else if (r.right > box.right - EDGE) shift = box.right - EDGE - r.right;
      // Never slide so far that the tail leaves the bubble: a bubble that has
      // lost its tail no longer says who is speaking.
      const limit = Math.max(0, r.width / 2 - TAIL_INSET);
      el.style.setProperty('--shift', `${Math.max(-limit, Math.min(limit, shift))}px`);
    }

    // ---- lift: keep them off each other ----
    const placed: DOMRect[] = [];
    for (let i = els.length - 1; i >= 0; i--) {
      const el = els[i];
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

      // ---- beside: no room above the head ----
      const over = ceiling - rect.top;
      if (over > 0.5) {
        const fig = el.parentElement?.querySelector('img')?.getBoundingClientRect();
        const centre = box.left + box.width / 2;
        const toward = rect.left + rect.width / 2 < centre ? 1 : -1;
        const want = toward * (rect.width / 2 + (fig ? fig.width * 0.42 : 60));
        const r0 = rect.left + want;
        const clamped = Math.max(box.left + EDGE, Math.min(box.right - EDGE - rect.width, r0)) - rect.left;
        const prev = parseFloat(el.style.getPropertyValue('--shift')) || 0;
        el.dataset.beside = 'true';
        el.style.setProperty('--shift', `${prev + clamped}px`);
        el.style.setProperty('--lift', `${lift - over}px`);
        rect = el.getBoundingClientRect();
        // Two bubbles moved beside their speakers can land on the same line,
        // one hiding the other. Beside bubbles only ever move DOWN to clear.
        let drop = 0;
        for (const p of placed) {
          if (rect.left < p.right && rect.right > p.left && rect.top < p.bottom + gap && rect.bottom > p.top) {
            drop = Math.max(drop, p.bottom + gap - rect.top);
          }
        }
        if (drop > 0) {
          el.style.setProperty('--lift', `${lift - over - drop}px`);
          rect = el.getBoundingClientRect();
        }
      }
      placed.push(rect);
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
    <div
      className="cx-cast-layer"
      ref={layerRef}
      style={{ '--floor': stage.floor, '--person': stage.person } as React.CSSProperties}
    >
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
