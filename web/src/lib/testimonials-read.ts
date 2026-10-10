/**
 * The reader-facing testimonial read path.
 *
 * Note what is absent, exactly as in `lessons.ts`: any `status = 'published'`
 * filter. The RLS policy on `testimonials` already enforces it for both anon
 * and authenticated roles, and filtering here as well would hide whether the
 * policy actually works. The archived and draft rows are invisible because the
 * database says so.
 *
 * The homepage is prerendered, so it passes its own session-free client — see
 * `createSupabaseBuildClient` and the note above `READ_AS_ANYONE` in
 * `app/page.tsx`. Reaching for cookies here would silently make the whole
 * homepage dynamic again.
 */
import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { throwDbError } from '@/lib/db-error';
import {
  TESTIMONIAL_COLUMNS,
  toTestimonial,
  type Testimonial,
  type TestimonialRow,
} from '@/lib/testimonials';

/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- the build and
   request clients are generically different types; this module only ever calls
   .from().select(). Same compromise as lessons.ts. */
type AnyClient = SupabaseClient<any, any, any>;

export type TestimonialReadOpts = { client?: AnyClient };

async function clientFor(opts: TestimonialReadOpts = {}) {
  return opts.client ?? (await createSupabaseServerClient());
}

/**
 * Everything the homepage needs, in ONE query rather than two.
 *
 * The hero band and the wall are two readings of the same published rows,
 * so asking the database twice would double the round trip to render one page
 * — and, worse, could return a row to one section and not the other if
 * something were published between the two calls.
 *
 * ORDER. The wall is newest-first by the date the person actually posted on
 * LinkedIn, falling back to when the row was created for a quote whose date was
 * never recorded. The strip re-sorts by `sort_order` so the editor can put a
 * particular voice first, and only then by date. `posted_at` nulls sort last in
 * both, because "no date" should never lead a section whose promise is
 * "recently".
 */
export async function getTestimonials(
  opts: TestimonialReadOpts = {},
): Promise<{ all: Testimonial[]; featured: Testimonial[] }> {
  const db = await clientFor(opts);
  const { data, error } = await db
    .from('testimonials')
    .select(TESTIMONIAL_COLUMNS)
    .order('posted_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (error) {
    // A missing table is the expected state until migration 006 is applied, and
    // it must not take the homepage down over a section that renders nothing
    // when empty. Everything else is a real fault and is thrown.
    if (isMissingTable(error)) return { all: [], featured: [] };
    throwDbError(error, 'read the testimonials');
  }

  const all = (data ?? []).map((r) => toTestimonial(r as unknown as TestimonialRow));
  const featured = all
    .filter((t) => t.featured)
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder ||
        (b.postedAt ?? '').localeCompare(a.postedAt ?? ''),
    );

  return { all, featured };
}

/**
 * PostgREST's code for "that relation does not exist".
 *
 * Checked by code rather than by message text, because the message is
 * localised-ish prose and the code is the contract. `PGRST205` is the schema
 * cache saying it has never heard of the table, which is what a project that
 * has not run migration 006 yet will get.
 */
function isMissingTable(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  return code === '42P01' || code === 'PGRST205' || code === 'PGRST106';
}
