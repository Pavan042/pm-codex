/**
 * The testimonial CMS data layer.
 *
 * Same rules as `cms.ts`, for the same reasons: everything here runs under the
 * SECRET key and bypasses RLS, so the module is `server-only` and every caller
 * gates on `assertCmsOpen()`. Bypassing RLS is not a shortcut — there is no
 * write policy on `testimonials` at all (migration 006), deliberately, so the
 * secret key is the only thing that can write one. A leaked publishable key
 * cannot put words in a stranger's mouth on this site.
 */
import 'server-only';
import { randomUUID } from 'node:crypto';
import { throwDbError } from '@/lib/db-error';
import { createAdminClient } from '@/lib/supabase/admin';
import { sniffImageBytes, type FetchedImage } from '@/lib/linkedin-photo';
import {
  TESTIMONIAL_COLUMNS,
  slugify,
  toTestimonial,
  type Sentiment,
  type Testimonial,
  type TestimonialRow,
  type TestimonialStatus,
} from '@/lib/testimonials';

const BUCKET = 'assets';

/**
 * The migration this whole module depends on, named once.
 *
 * Migrations here are run by hand in the Supabase SQL Editor, so "the table is
 * not there yet" is the likeliest failure on a fresh checkout — and a screen
 * that says which file to run is worth far more than a stack trace. Same
 * treatment `asset_revisions` gets in lib/images/scenes.ts, for the same
 * reason.
 */
export const TESTIMONIALS_MIGRATION = 'db/migrations/006-testimonials.sql';

function missingTable(error: unknown): boolean {
  const e = (error ?? {}) as { code?: string; message?: string };
  return (
    e.code === '42P01' ||
    e.code === 'PGRST205' ||
    /relation .*testimonials.* does not exist/i.test(e.message ?? '') ||
    /could not find the table .*testimonials/i.test(e.message ?? '')
  );
}

/**
 * The CMS list, plus the banner text when the table is not there.
 *
 * Returns rather than throws, because the page it feeds is the page that tells
 * you how to fix it. Everything else propagates: a permissions failure or a
 * network fault must not be reported as "run the migration", which would send
 * someone to re-run SQL that is already applied.
 */
export async function readTestimonialsForCms(): Promise<{
  rows: Testimonial[];
  migration: string | null;
}> {
  try {
    return { rows: await listAllTestimonials(), migration: null };
  } catch (e) {
    if (e instanceof MissingTestimonialsTable) return { rows: [], migration: e.message };
    throw e;
  }
}

/** Thrown by the readers so the CMS page can offer the fix instead of a trace. */
export class MissingTestimonialsTable extends Error {
  readonly file = TESTIMONIALS_MIGRATION;
}

/** Every row, whatever its state. Newest first by the date it was posted. */
export async function listAllTestimonials(): Promise<Testimonial[]> {
  const db = createAdminClient();
  const { data, error } = await db
    .from('testimonials')
    .select(TESTIMONIAL_COLUMNS)
    .order('featured', { ascending: false })
    .order('sort_order', { ascending: true })
    .order('posted_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) {
    if (missingTable(error)) {
      throw new MissingTestimonialsTable(
        `The testimonials table does not exist yet. Run ${TESTIMONIALS_MIGRATION} in the ` +
          'Supabase SQL Editor — it creates the table and the two read policies that let the ' +
          'homepage see published rows. Nothing on the site changes until the first one is ' +
          `published. Postgres said: ${(error as { message?: string }).message ?? 'no message'}`,
      );
    }
    throwDbError(error, 'read the testimonials');
  }
  return (data ?? []).map((r) => toTestimonial(r as unknown as TestimonialRow));
}

export async function getTestimonial(id: string): Promise<Testimonial | null> {
  const db = createAdminClient();
  const { data, error } = await db
    .from('testimonials')
    .select(TESTIMONIAL_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (error) throwDbError(error, `read testimonial ${id}`);
  return data ? toTestimonial(data as unknown as TestimonialRow) : null;
}

export type TestimonialInput = {
  name: string;
  headline: string | null;
  linkedinUrl: string | null;
  quote: string;
  sentiment: Sentiment;
  postedAt: string | null;
  sourceUrl: string | null;
  status: TestimonialStatus;
  featured: boolean;
  sortOrder: number;
};

/**
 * A slug nobody else is using.
 *
 * The column is unique because it names a folder in Storage, and two people
 * called Priya Raman would otherwise share one. The suffix is a number rather
 * than a random string so the second Priya reads as `priya-raman-2` and stays
 * legible in a bucket listing.
 */
async function freeSlug(name: string, exceptId?: string): Promise<string> {
  const db = createAdminClient();
  const base = slugify(name);
  const { data, error } = await db
    .from('testimonials')
    .select('id, slug')
    .like('slug', `${base}%`);
  if (error) throwDbError(error, 'check for a free slug');

  const taken = new Set(
    (data ?? []).filter((r) => r.id !== exceptId).map((r) => r.slug as string),
  );
  if (!taken.has(base)) return base;
  for (let n = 2; n < 100; n += 1) {
    if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
  }
  return `${base}-${randomUUID().slice(0, 8)}`;
}

export async function createTestimonial(input: TestimonialInput): Promise<string> {
  const db = createAdminClient();
  const slug = await freeSlug(input.name);
  const { data, error } = await db
    .from('testimonials')
    .insert({
      slug,
      name: input.name,
      headline: input.headline,
      linkedin_url: input.linkedinUrl,
      quote: input.quote,
      sentiment: input.sentiment,
      posted_at: input.postedAt,
      source_url: input.sourceUrl,
      status: input.status,
      featured: input.featured,
      sort_order: input.sortOrder,
    })
    .select('id')
    .single();
  if (error) throwDbError(error, `add the testimonial from ${input.name}`);
  return data.id as string;
}

/**
 * Update everything except the photo, which has its own path.
 *
 * The slug is re-derived when the name changes, and the old avatar is MOVED
 * rather than left behind: the path is part of the row, so a stale folder would
 * be an orphan nothing points at. `updated_at` is stamped here because there is
 * no trigger — one column set by hand beats a trigger nobody remembers exists.
 */
export async function updateTestimonial(id: string, input: TestimonialInput): Promise<void> {
  const db = createAdminClient();

  const current = await getTestimonial(id);
  if (!current) throw new Error('That testimonial no longer exists.');

  let slug = current.slug;
  let avatarPath = current.avatarPath;
  if (slugify(input.name) !== slugify(current.name)) {
    slug = await freeSlug(input.name, id);
    if (avatarPath) avatarPath = await moveAvatar(avatarPath, slug);
  }

  const { error } = await db
    .from('testimonials')
    .update({
      slug,
      avatar_path: avatarPath,
      name: input.name,
      headline: input.headline,
      linkedin_url: input.linkedinUrl,
      quote: input.quote,
      sentiment: input.sentiment,
      posted_at: input.postedAt,
      source_url: input.sourceUrl,
      status: input.status,
      featured: input.featured,
      sort_order: input.sortOrder,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  if (error) throwDbError(error, `update the testimonial from ${input.name}`);
}

/** Publish / unpublish / archive, and the featured toggle. One-field writes. */
export async function setTestimonialStatus(id: string, status: TestimonialStatus) {
  const db = createAdminClient();
  const { error } = await db
    .from('testimonials')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throwDbError(error, `set testimonial ${id} to ${status}`);
}

export async function setTestimonialFeatured(id: string, featured: boolean) {
  const db = createAdminClient();
  const { error } = await db
    .from('testimonials')
    .update({ featured, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throwDbError(error, `${featured ? 'feature' : 'unfeature'} testimonial ${id}`);
}

/**
 * Move one row up or down the hero band.
 *
 * Implemented as a SWAP of two `sort_order` values among the featured rows, not
 * as "decrement mine". Decrementing produces ties, ties fall back to the date,
 * and the arrow then appears to do nothing — the commonest way a reorder
 * control ends up feeling broken. Swapping is always exactly one visible step.
 *
 * Rows that were all created at the default 0 are renumbered on the way, so the
 * first press on a fresh list works like every later one.
 */
export async function moveTestimonial(id: string, direction: 'up' | 'down') {
  const db = createAdminClient();
  const all = await listAllTestimonials();
  const strip = all.filter((t) => t.featured);

  const index = strip.findIndex((t) => t.id === id);
  if (index === -1) throw new Error('Only a featured testimonial can be reordered.');

  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= strip.length) return; // already at the end; not an error

  const order = [...strip];
  [order[index], order[target]] = [order[target], order[index]];

  const stamp = new Date().toISOString();
  for (let i = 0; i < order.length; i += 1) {
    if (order[i].sortOrder === i) continue;
    const { error } = await db
      .from('testimonials')
      .update({ sort_order: i, updated_at: stamp })
      .eq('id', order[i].id);
    if (error) throwDbError(error, 'reorder the featured testimonials');
  }
}

/**
 * Delete a row and its photo.
 *
 * The picture goes first. Deleting the row first and then failing on Storage
 * would leave a file nothing references and no way to find it again; failing
 * the other way round leaves a row whose avatar is missing, which the card
 * already renders (as the monogram) and which the editor can see and retry.
 * When only one of the two can be reliable, it should be the one that stays
 * visible.
 */
export async function deleteTestimonial(id: string): Promise<void> {
  const db = createAdminClient();
  const row = await getTestimonial(id);
  if (!row) return;

  if (row.avatarPath) {
    const { error } = await db.storage.from(BUCKET).remove([row.avatarPath]);
    // Not fatal. A photo that is already gone must not block deleting the quote.
    if (error) console.warn(`[testimonials] could not remove ${row.avatarPath}: ${error.message}`);
  }

  const { error } = await db.from('testimonials').delete().eq('id', id);
  if (error) throwDbError(error, `delete the testimonial from ${row.name}`);
}

// ------------------------------------------------------------------ photos

/**
 * Store one photo against a testimonial and point the row at it.
 *
 * CONTENT-ADDRESSED BY UUID, like scenes and covers: replacing a photo writes a
 * NEW path and re-points the row, so `/api/art` can serve the old URL as
 * immutable for a year and a replacement is never a cache problem. The previous
 * file is removed afterwards, on a best-effort basis — a stale object costs
 * pennies, a broken picture costs a reader.
 */
export async function storeAvatar(id: string, image: FetchedImage): Promise<string> {
  const sniffed = sniffImageBytes(image.bytes);
  if (!sniffed) {
    throw new Error('Those bytes are not a PNG, JPEG or WebP. Nothing was stored.');
  }

  const row = await getTestimonial(id);
  if (!row) throw new Error('That testimonial no longer exists.');

  const db = createAdminClient();
  const path = `testimonials/${row.slug}/${randomUUID()}.${sniffed.ext}`;

  const { error: upErr } = await db.storage.from(BUCKET).upload(path, image.bytes, {
    contentType: sniffed.mimeType,
    upsert: false, // fresh uuid every time; a collision means something is wrong
  });
  if (upErr) {
    throw new Error(
      `Upload to the ${BUCKET} bucket failed: ${upErr.message}. The bucket is private and ` +
        'server-write-only (db/05-storage-buckets.sql) — this needs the secret key.',
    );
  }

  const { error } = await db
    .from('testimonials')
    .update({ avatar_path: path, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) {
    // The row still points at the old picture, so the site is consistent; the
    // new object is the orphan. Say so rather than reporting success.
    await db.storage.from(BUCKET).remove([path]);
    throwDbError(error, `attach the photo to ${row.name}`);
  }

  if (row.avatarPath && row.avatarPath !== path) {
    const { error: rmErr } = await db.storage.from(BUCKET).remove([row.avatarPath]);
    if (rmErr) console.warn(`[testimonials] could not remove ${row.avatarPath}: ${rmErr.message}`);
  }

  return path;
}

/** Drop a photo and fall back to the monogram. */
export async function clearAvatar(id: string): Promise<void> {
  const db = createAdminClient();
  const row = await getTestimonial(id);
  if (!row?.avatarPath) return;

  const { error } = await db
    .from('testimonials')
    .update({ avatar_path: null, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throwDbError(error, `remove the photo for ${row.name}`);

  const { error: rmErr } = await db.storage.from(BUCKET).remove([row.avatarPath]);
  if (rmErr) console.warn(`[testimonials] could not remove ${row.avatarPath}: ${rmErr.message}`);
}

/**
 * Follow a renamed person's photo to their new slug.
 *
 * Copy-then-delete rather than `move`, because a failed move is ambiguous — did
 * the source survive? — whereas a failed copy has changed nothing and a failed
 * delete has only left litter. Returns the path the row should now hold, which
 * is the OLD one if the copy failed: the picture is still there under the old
 * slug, and /api/art serves whatever the row says.
 */
async function moveAvatar(from: string, toSlug: string): Promise<string> {
  const db = createAdminClient();
  const file = from.slice(from.lastIndexOf('/') + 1);
  const to = `testimonials/${toSlug}/${file}`;
  if (to === from) return from;

  const { error: copyErr } = await db.storage.from(BUCKET).copy(from, to);
  if (copyErr) {
    console.warn(`[testimonials] could not copy ${from} -> ${to}: ${copyErr.message}`);
    return from;
  }
  const { error: rmErr } = await db.storage.from(BUCKET).remove([from]);
  if (rmErr) console.warn(`[testimonials] could not remove ${from}: ${rmErr.message}`);
  return to;
}

/** Counts for the CMS header. */
export function summariseTestimonials(rows: Testimonial[]) {
  return {
    total: rows.length,
    published: rows.filter((t) => t.status === 'published').length,
    draft: rows.filter((t) => t.status === 'draft').length,
    archived: rows.filter((t) => t.status === 'archived').length,
    // Only a published row is visible, so the featured count is the
    // intersection — reporting the raw flag would overstate what is on the page.
    featuredLive: rows.filter((t) => t.featured && t.status === 'published').length,
    featuredHidden: rows.filter((t) => t.featured && t.status !== 'published').length,
    noPhoto: rows.filter((t) => !t.avatarPath).length,
  };
}
