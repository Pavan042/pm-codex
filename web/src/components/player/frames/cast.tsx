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
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { BUBBLE_GAP, FIG_MAX_W, FIG_PCT, REF_H, REF_W } from '@/components/reader/scene-fallbacks';
import type { CastFigure } from '@/lib/codex/types';

/** Clearance kept between a bubble and the stage edge. */
const EDGE = 10;
/** How close a shifted bubble's own edge may come to its tail. */
const TAIL_INSET = 20;

/** The shared shrink factor for a stage of the given aspect. See note above. */
export function shrinkFor(aspectW: number, aspectH: number): number {
  const refHeight = (FIG_PCT / 100) * (aspectH / aspectW); // as a fraction of width
  const refWidth = refHeight * (REF_W / REF_H);
  return Math.min(1, FIG_MAX_W / refWidth);
}

export function CastLayer({ cast }: { cast: CastFigure[] }) {
  const layerRef = useRef<HTMLDivElement | null>(null);

  /**
   * Place the speech bubbles: keep each on stage, then keep them off each other.
   *
   * Two passes, in this order, because the second depends on the first:
   *
   *   1. SHIFT (horizontal). A bubble is centred over its speaker's head. A
   *      character standing near an edge would push it off the stage, so it
   *      slides back inside — and the tail cancels the slide, so the point
   *      still lands on the speaker.
   *
   *   2. LIFT (vertical). Two characters standing close together, or any two on
   *      a 9:16 stage, have bubbles that overlap. The later speaker holds their
   *      position and the EARLIER one rises, so the exchange still reads top to
   *      bottom in the order it was said.
   *
   * This is the one piece of layout the previous reader kept imperative, for the
   * same reason it stays imperative here: it measures boxes whose height depends
   * on how the text wrapped, and nothing declarative knows that in advance.
   */
  const declutter = useCallback(() => {
    const layer = layerRef.current;
    if (!layer) return;

    // Speech order, not DOM order. Bubbles are grouped under their speaker, so
    // DOM order follows where people are STANDING; an exchange has to stack in
    // the order it was said or the reply ends up above the question.
    const els = Array.from(layer.querySelectorAll<HTMLElement>('.cx-cast-bubble'))
      .sort((a, b) => Number(a.dataset.order ?? 0) - Number(b.dataset.order ?? 0));
    if (els.length === 0) return;

    const stage = layer.getBoundingClientRect();
    if (stage.width === 0) return;
    const gap = (BUBBLE_GAP / 100) * stage.height;

    els.forEach((el) => {
      el.style.setProperty('--shift', '0px');
      el.style.setProperty('--lift', '0px');
    });

    // ---- pass 1: shift each bubble back onto the stage ----
    for (const el of els) {
      const r = el.getBoundingClientRect();
      let shift = 0;
      if (r.left < stage.left + EDGE) shift = stage.left + EDGE - r.left;
      else if (r.right > stage.right - EDGE) shift = stage.right - EDGE - r.right;

      // Never slide so far that the tail leaves the bubble: a bubble that has
      // lost its tail no longer says who is speaking, which is worse than one
      // hanging slightly over the edge.
      const limit = Math.max(0, r.width / 2 - TAIL_INSET);
      el.style.setProperty('--shift', `${Math.max(-limit, Math.min(limit, shift))}px`);
    }

    if (els.length < 2) return;

    // ---- pass 2: lift earlier bubbles clear of later ones ----
    const placed: DOMRect[] = [];
    for (let i = els.length - 1; i >= 0; i--) {
      const el = els[i];
      let rect = el.getBoundingClientRect();
      let lift = 0;

      // Two passes: lifting clear of one bubble can slide a box under another.
      for (let pass = 0; pass < 2; pass++) {
        for (const p of placed) {
          const sideBySide = rect.left < p.right && rect.right > p.left;
          if (!sideBySide) continue;
          const needed = rect.bottom + gap - p.top;
          if (needed > 0) lift += needed;
        }
        if (lift === 0) break;
        el.style.setProperty('--lift', `${lift}px`);
        rect = el.getBoundingClientRect();
      }

      // Never push a bubble off the top of the stage: a line that is cut off is
      // worse than one that sits a little close to its neighbour.
      if (rect.top < stage.top) {
        el.style.setProperty('--lift', `${Math.max(0, lift - (stage.top - rect.top))}px`);
        rect = el.getBoundingClientRect();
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
    <div className="cx-cast-layer" ref={layerRef}>
      {cast.map((c) => (
        <div className="cx-cast" data-pos={c.position} key={`${c.member}-${c.position}`}>
          {/* A missing cutout must not break the frame — the bubbles and the
              narration still carry the beat (M7 R5.4). */}
          {c.url && (
            /* eslint-disable-next-line @next/next/no-img-element -- a signed
               Storage URL; next/image would cache it past its own expiry. */
            <img
              src={c.url}
              alt=""
              onLoad={(e) => {
                const img = e.currentTarget;
                const ratio = (img.naturalHeight || REF_H) / REF_H;
                // Set on the figure, not the image: the bubble above the head
                // has to know the same number to clear it.
                img.parentElement?.style.setProperty('--fig-h', String(ratio));
                declutter();
              }}
            />
          )}

          {c.says.map((b, n) => (
            <div className="cx-cast-bubble" data-kind={b.kind} data-order={b.order} key={n}>
              {b.text}
              <span className="cx-bubble-tail" aria-hidden />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
