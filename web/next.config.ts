import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /*
   * Image optimisation.
   *
   * Every learner-facing image is a PNG in a private Supabase bucket, served
   * through the proxy at `/api/art` (see that route for why it exists). The
   * source art is a 768x432 illustration at ~300 KB; as AVIF it is a fraction
   * of that, at a quality no one can tell apart from the original.
   *
   * No `remotePatterns` is needed and none is wanted: the proxy makes every
   * image same-origin, so the optimiser never fetches from Supabase directly
   * and the bucket host is never an allowlisted remote.
   */
  images: {
    // AVIF first, WebP for the browsers that lack it, original PNG for the rest.
    // Order matters — the first entry matching the request's Accept header wins.
    formats: ["image/avif", "image/webp"],

    // The counterpart to not having remotePatterns: the optimiser will resize
    // NOTHING but artwork coming through the proxy. `search: ''` refuses any
    // query string, so a caller cannot smuggle a different upstream in.
    localPatterns: [{ pathname: "/api/art/**", search: "" }],

    // 75 for card thumbnails and cutouts; 85 for the stage, which is the one
    // image a learner actually looks at. Next 16 requires the allowlist —
    // an unlisted quality is a 400, not a silent downgrade.
    qualities: [75, 85],

    // The proxy already declares a year on scene art (its path is content-
    // addressed) and a week on cast poses. This is the floor under both, so a
    // pose that is never redrawn is not re-encoded monthly for no reason.
    minimumCacheTTL: 2678400, // 31 days
  },
};

export default nextConfig;
