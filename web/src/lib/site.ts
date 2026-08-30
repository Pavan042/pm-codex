/**
 * Where this site lives, resolved once.
 *
 * A sitemap has to state absolute URLs, `robots.txt` has to point at the
 * sitemap, and Open Graph images have to be absolute too — three files that
 * would otherwise each carry their own copy of the domain and each need editing
 * the day a custom domain is bought. This is that day's single edit.
 *
 * Order matters, most deliberate first:
 *
 *   NEXT_PUBLIC_SITE_URL           the canonical origin, set in Vercel. It wins,
 *                                  and it is set even though the fallback below
 *                                  would probably resolve — "probably" is not
 *                                  good enough for a canonical URL, and
 *                                  pm-codex.vercel.app, the name you would
 *                                  guess, belongs to an unrelated project.
 *   VERCEL_PROJECT_PRODUCTION_URL  Vercel supplies this at build time and it
 *                                  always names the PRODUCTION deployment, not
 *                                  the preview being built — which is what you
 *                                  want in a sitemap. (`VERCEL_URL`, by
 *                                  contrast, is the per-deployment hostname and
 *                                  would put a throwaway preview domain into
 *                                  the canonical URLs.)
 *   localhost                      so `next dev` renders something valid.
 */
export const SITE_URL = (() => {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, '');

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;

  return 'http://localhost:3000';
})();

/** An absolute URL for a site-relative path. */
export function absolute(path: string): string {
  return new URL(path, SITE_URL).toString();
}
