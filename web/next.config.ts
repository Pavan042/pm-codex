import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /*
   * Images: encoded by us, up front — not by Vercel, per request.
   *
   * This block used to configure Vercel's image optimiser (AVIF/WebP output,
   * a localPatterns allowlist, a 31-day cache floor). It did the right thing
   * and it was metered doing it: every distinct (image, width, quality) costs
   * a transformation and a cache write, and this site's artwork alone —
   * 30 scenes, 28 poses, 26 covers, each at two widths — is a standing bill
   * against a 5,000-transformation allowance, paid again whenever the
   * optimiser's cache turns over. On the traffic the site actually has, the
   * limit would arrive long before the audience did.
   *
   * It was also work with a known answer. The art is drawn once, offline, on a
   * machine with a GPU; nothing about the encode has to wait for a visitor. So
   * every asset is now written into the bucket as WebP at every width the site
   * can ask for (scripts/build-image-variants.mjs), and the custom loader
   * below points `next/image` straight at those files.
   *
   * NOTHING IS LOST BY THIS. srcset, sizes, lazy loading, priority hints and
   * the next-frame prefetch are all `next/image` features and all still work —
   * see src/lib/images/loader.ts. The one behaviour that came from the
   * optimiser rather than from the component, "never upscale", is reproduced by
   * the encoder and documented in ladder.ts, because cast.tsx measures figures
   * against it.
   */
  images: {
    // The loader replaces /_next/image. Its presence is what makes every
    // setting below about WHICH FILE to ask for, rather than how to make one.
    loader: "custom",
    loaderFile: "./src/lib/images/loader.ts",

    /*
     * The candidate widths `next/image` is allowed to emit — pinned to the two
     * rungs that exist in the bucket (LADDER in src/lib/images/ladder.ts).
     *
     * This is the piece that has to agree with the encoder, and it is not enough
     * for it to agree loosely. `next/image` builds its `srcset` from these two
     * arrays and stamps each entry with a `w` descriptor; the browser then picks
     * a candidate using that number. A width listed here but not built is not a
     * 404 — the loader rounds up to a rung that exists — it is worse than that:
     * the browser chose on a figure that was a lie. So the union of these two
     * arrays is exactly LADDER in src/lib/images/ladder.ts, 256/384/768, and
     * changing either one means re-running `npm run images`.
     *
     * `deviceSizes` is what `fill`/`sizes` images pick from — the stage and the
     * shelf cards. `imageSizes` is folded in on top of it for images that give a
     * `sizes` string, which is where the 256 rung earns its place: a cast cutout
     * in its 45vw column on a phone.
     *
     * 768 was the ceiling because the bucket art IS 768 wide. The old config let
     * `artSizes()` ask for 1180 and 1920; the optimiser never upscales, so it
     * returned the same 768 pixels each time under three different cache keys.
     *
     * 1344 was added in v5 (October 2026) for the illustrated scenes in
     * web/public/art, which ship at 1344 and 768 (-sm). Without it the largest
     * candidate was 768, so the loader served every room at 768 even on a large
     * desktop, where the full-screen player shows it at ~1300 px: visibly soft.
     * Bucket art is unaffected: ladderWidth() clamps a 1344 request to its 768
     * rung, which is the same file it was getting. Nothing here is transformed
     * at request time; both widths are static WebP files.
     */
    deviceSizes: [384, 768, 1344],
    imageSizes: [256],

    /*
     * Still declared, though the loader ignores it: Next 16 rejects a `quality`
     * prop that is not on this list, and the props are how the encoder knows
     * what to bake — 75 for a shelf card, 85 for the stage and the cast.
     */
    qualities: [75, 85],
  },
};

export default nextConfig;
