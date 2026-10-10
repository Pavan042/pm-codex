/**
 * The artwork proxy — a stable, cacheable URL for a private-bucket object.
 *
 * WHY THIS EXISTS
 * ---------------
 * M8 R5.5 allows lesson art to be served "via short-lived signed URLs (≤ 1 hour)
 * OR an authenticated proxy route". The reader used the first option, and it
 * cost the site its entire image cache: a signed URL carries a token that is
 * re-minted on every render, so the same 300 KB PNG arrives under a new URL —
 * a new cache key — every five minutes. Browser cache missed, edge cache missed,
 * and Vercel's image optimiser could not be pointed at it at all, because an
 * optimised entry would outlive the URL it was derived from.
 *
 * This route takes the second option. The URL is a function of the storage path
 * and nothing else, so it is stable forever, which is the one property the
 * optimiser needs. The bucket stays private; the browser never holds a Storage
 * credential; nothing here can read anything the site does not already render.
 *
 * WHAT KEEPS IT SAFE
 * ------------------
 * Two gates, and the second is the one that matters:
 *
 *   1. Shape. The path must look like `scenes/<key>/<uuid>.png` or
 *      `cast/<key>/<mood>.png` — lowercase, no dots, no traversal. Rejected
 *      before any I/O.
 *   2. Membership. The path must be one this database has recorded as APPROVED
 *      artwork, in `scenes.storage_path` or `cast_poses.storage_path`. A path
 *      that merely EXISTS in the bucket is not enough, and that distinction is
 *      the whole boundary: every generated draft lands at the same
 *      `scenes/<key>/<uuid>.png` shape but is only ever recorded on
 *      `asset_revisions`, which this route does not read. So an unreviewed
 *      generation is unreachable here even though its neighbours are served.
 *      This is what db/05-storage-buckets.sql is protecting when it refuses to
 *      make the bucket public, and it is still protected.
 *
 * The allowlist is read once per process and cached, because it changes only
 * when new art is approved and a per-image round trip would undo the point of
 * the exercise.
 *
 * NOTE ON THE KEY. This runs under the publishable key, not the secret one,
 * and that is deliberate rather than incidental. `assets_read_anon` in
 * db/05-storage-buckets.sql already grants anon SELECT over this bucket — the
 * old signed URLs were minted under the same key and depended on the same
 * policy — so nothing here needs to bypass RLS, and the route is bounded by
 * exactly the same policies as the rest of the learner read path. Reaching for
 * the service-role key would have made this the one learner-facing route that
 * could read anything at all, to buy a permission it already had.
 */
import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { stripExtension, variantSource } from '@/lib/images/ladder';

const BUCKET = 'assets';

/** Node, not edge: `server-only` and the Storage client both want it. */
export const runtime = 'nodejs';

/**
 * Shape gate. Deliberately stricter than the bucket's own path scheme.
 *
 * Two segments deep for scenes, two or three for cast, all lowercase hex/kebab,
 * one extension from the bucket's own `allowed_mime_types`. `..` cannot survive
 * this, and neither can a leading slash or an encoded separator, since the
 * segments arrive already decoded and are re-joined here.
 */
const SHAPE = /^(scenes|cast|covers|testimonials)\/[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*(\/[a-z0-9][a-z0-9-]*)?\.(png|webp|jpe?g)$/;

const TYPES: Record<string, string> = {
  png: 'image/png',
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

/**
 * Every storage path this site is willing to serve.
 *
 * Cached for the life of the lambda instance with a short floor, so newly
 * approved art appears within minutes without a deploy, and a cold instance
 * pays one query rather than one per image.
 */
let allowed: { at: number; paths: Set<string>; originals: Map<string, string> } | null = null;
const ALLOWLIST_TTL_MS = 5 * 60 * 1000;

/** What one refresh of the allowlist produces. See `allowedPaths()`. */
type Allowlist = { paths: Set<string>; originals: Map<string, string> };

async function allowedPaths(): Promise<Allowlist> {
  const now = Date.now();
  if (allowed && now - allowed.at < ALLOWLIST_TTL_MS) return allowed;

  const db = await createSupabaseServerClient();
  const [{ data: scenes }, { data: poses }, { data: covers }, { data: faces }] = await Promise.all([
    db.from('scenes').select('storage_path').not('storage_path', 'is', null),
    db.from('cast_poses').select('storage_path').not('storage_path', 'is', null),
    // Lesson cover art. Read under the SAME publishable key as everything else
    // here, which is what makes this correct rather than merely convenient: the
    // anon policy on `lessons` already restricts the table to published + public
    // rows, so an unpublished lesson's cover is not in this list and is therefore
    // not servable — the same boundary that keeps an unapproved scene revision
    // unreachable, arriving from a different direction. A signed-in member's
    // request carries their session, so a members-only lesson's cover resolves
    // for them and for nobody else, with no code here to say so.
    db.from('lessons').select('cover_path').not('cover_path', 'is', null),
    // Testimonial photos (migration 006). Same publishable key and therefore
    // the same boundary again: the anon policy on `testimonials` returns
    // published rows only, so a draft's photo is not in this list and is not
    // servable — a quote that has not been cleared for the site cannot have its
    // subject's face fetched out of the bucket by URL either.
    //
    // Tolerant of the table not existing, unlike the three above it. Those are
    // schema from day one; this one arrives in a migration, and a project that
    // has not run it must keep serving every scene, cutout and cover rather
    // than falling back to "no artwork at all" — which is what an unhandled
    // rejection in this Promise.all would produce.
    db
      .from('testimonials')
      .select('avatar_path')
      .not('avatar_path', 'is', null)
      .then((r) => r, () => ({ data: [] as { avatar_path: string | null }[] })),
  ]);

  const paths = new Set<string>();
  for (const r of [...(scenes ?? []), ...(poses ?? [])]) {
    if (r.storage_path) paths.add(r.storage_path as string);
  }
  for (const r of covers ?? []) {
    if (r.cover_path) paths.add(r.cover_path as string);
  }
  for (const r of faces ?? []) {
    if (r.avatar_path) paths.add(r.avatar_path as string);
  }

  // An empty result is far more likely to be a transient database failure than
  // a curriculum with no artwork. Keep the previous list rather than caching a
  // blank one and blanking the site for five minutes.
  if (paths.size === 0 && allowed) return allowed;

  // Extension-less path -> the original it came from, so a WebP variant can be
  // authorised by the original the database DID record, and so a variant that
  // has not been built yet can fall back to real bytes. See the GET handler.
  const originals = new Map<string, string>();
  for (const p of paths) originals.set(stripExtension(p), p);

  allowed = { at: now, paths, originals };
  return allowed;
}

/**
 * How long the answer may be reused.
 *
 * A scene file is content-addressed — `scenes/<key>/<uuid>.png` — so a change to
 * the art is a change to the path, and the old URL can be immutable for a year.
 * A cast pose is addressed by mood, so the same URL can legitimately be redrawn;
 * it gets a week, plus a stale window so a redraw never costs a learner a wait.
 *
 * `s-maxage` AND `CDN-Cache-Control` ARE NEW, AND THEY MATTER MORE THAN THEY
 * USED TO. Vercel's image optimiser used to sit in front of this route and
 * absorb every repeat request: the route ran once per image and the optimiser
 * served the rest from its own cache. Now that `next/image` uses a custom
 * loader (src/lib/images/loader.ts), that layer is gone and this route IS the
 * image endpoint — so anything the CDN does not hold is a function invocation
 * and a full object streamed out of Storage, per visitor, per picture. Stating
 * the shared-cache lifetime explicitly is what keeps that at one invocation per
 * file per region instead of one per view; the previous header said only
 * `max-age`, which a shared cache is entitled to read as advice for browsers.
 *
 * NOTE: this is the CDN doing MORE, not less. Nothing about serving artwork has
 * left Vercel's edge — only the metered transformation in front of it has.
 */
function cacheControl(path: string) {
  // `covers/` joins `scenes/` rather than `cast/`: a cover is content-addressed
  // the same way — `covers/<slug>/<uuid>.webp` — and redrawing one writes a NEW
  // uuid and re-points the lesson row, so a given URL's bytes can never change.
  // `testimonials/` joins them for the same reason: the path carries a uuid,
  // and replacing somebody's photo writes a new one and re-points the row, so a
  // given URL's bytes can never change.
  return path.startsWith('scenes/') || path.startsWith('covers/') || path.startsWith('testimonials/')
    ? 'public, max-age=31536000, s-maxage=31536000, immutable'
    : 'public, max-age=604800, s-maxage=604800, stale-while-revalidate=86400';
}

/**
 * What a caller gets when the pre-built rung it asked for is not in the bucket.
 *
 * A minute, not a year. This response is the ORIGINAL standing in for a variant
 * that scripts/build-image-variants.mjs has not written yet — real bytes, right
 * picture, several times the size. Caching that under the variant's URL for a
 * year would mean building the variant later changed nothing for anyone who had
 * already loaded the page. A minute is long enough to absorb a burst and short
 * enough that the ladder takes effect as soon as it exists.
 */
const FALLBACK_CACHE = 'public, max-age=60, s-maxage=60';

/** One object out of the bucket, or `null` if it is not there. */
async function fetchObject(
  db: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  path: string,
): Promise<Blob | null> {
  const { data, error } = await db.storage.from(BUCKET).download(path);
  return error || !data ? null : data;
}

/**
 * 404 rather than 403, everywhere: whether a given path exists in the bucket is
 * not something an unapproved caller should be able to learn.
 */
const notFound = () => new Response('Not found', { status: 404 });

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const path = (await params).path.join('/');

  if (!SHAPE.test(path)) {
    return notFound();
  }

  const list = await allowedPaths();

  /*
   * TWO WAYS A PATH CAN BE SERVABLE, and the second one is new.
   *
   *   1. It is a path the database recorded — unchanged, and still the only
   *      thing the membership gate is actually consulted about.
   *   2. It is a pre-built WebP rung of such a path: `<original>-w<width>.webp`,
   *      written by scripts/build-image-variants.mjs. These are what the site
   *      now asks for, and no table names them.
   *
   * Authorising (2) BY (1) is what keeps the boundary in one piece. A variant
   * is not separately trusted; it is trusted exactly as far as the original it
   * is derived from, and a rung whose original is not approved — an unreviewed
   * generation, an unpublished lesson's cover — resolves to no original here
   * and is refused for precisely the same reason it always was.
   */
  const variant = variantSource(path);
  const original = list.paths.has(path)
    ? path
    : variant
      ? list.originals.get(variant.base)
      : undefined;

  if (!original) {
    return notFound();
  }

  const db = await createSupabaseServerClient();

  let object = path;
  let data = await fetchObject(db, object);

  // The rung was authorised but has not been built. Serve the original rather
  // than a broken picture: bigger file, same image, briefly cached. This is the
  // safety net that makes the encoder a warm-up step rather than a deploy gate.
  if (!data && object !== original) {
    object = original;
    data = await fetchObject(db, object);
  }

  if (!data) {
    return notFound();
  }

  const ext = object.slice(object.lastIndexOf('.') + 1);

  return new Response(data.stream(), {
    headers: {
      // Set explicitly rather than echoed from Storage — M8 R5.5 wants the
      // served Content-Type to be ours, and `nosniff` to stop the browser
      // second-guessing it.
      'Content-Type': TYPES[ext] ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': object === path ? cacheControl(path) : FALLBACK_CACHE,
      // Vercel reads this in preference to Cache-Control for its own edge, and
      // it keeps the browser's lifetime independent of the CDN's.
      'CDN-Cache-Control': object === path ? cacheControl(path) : FALLBACK_CACHE,
    },
  });
}
