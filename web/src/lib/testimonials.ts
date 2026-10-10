/**
 * Testimonials — the shared vocabulary. Pure, and deliberately so.
 *
 * Nothing here touches Supabase, `next/headers` or `server-only`, because the
 * CMS form is a client component and needs the sentiment list and the slug
 * rule. The reads live next door in two server-only modules:
 *
 *   testimonials-read.ts   published rows, for the site. Publishable key, RLS.
 *   cms-testimonials.ts    every row plus the writes. Secret key, no RLS.
 *
 * Keeping the constants out of both is what stops the CMS and the site
 * disagreeing about what a sentiment is.
 */
import { ART_PREFIX } from '@/lib/images/ladder';

export const SENTIMENTS = ['praise', 'critique'] as const;
export type Sentiment = (typeof SENTIMENTS)[number];

export const TESTIMONIAL_STATUSES = ['draft', 'published', 'archived'] as const;
export type TestimonialStatus = (typeof TESTIMONIAL_STATUSES)[number];

export type Testimonial = {
  id: string;
  slug: string;
  name: string;
  headline: string | null;
  linkedinUrl: string | null;
  avatarPath: string | null;
  quote: string;
  sentiment: Sentiment;
  postedAt: string | null;
  sourceUrl: string | null;
  status: TestimonialStatus;
  featured: boolean;
  sortOrder: number;
  createdAt: string;
};

/** The row shape as PostgREST returns it. Shared by both readers. */
export type TestimonialRow = {
  id: string;
  slug: string;
  name: string;
  headline: string | null;
  linkedin_url: string | null;
  avatar_path: string | null;
  quote: string;
  sentiment: string;
  posted_at: string | null;
  source_url: string | null;
  status: string;
  featured: boolean;
  sort_order: number;
  created_at: string;
};

export function toTestimonial(r: TestimonialRow): Testimonial {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    headline: r.headline,
    linkedinUrl: r.linkedin_url,
    avatarPath: r.avatar_path,
    quote: r.quote,
    sentiment: (SENTIMENTS as readonly string[]).includes(r.sentiment)
      ? (r.sentiment as Sentiment)
      : 'praise',
    postedAt: r.posted_at,
    sourceUrl: r.source_url,
    status: r.status as TestimonialStatus,
    featured: r.featured,
    sortOrder: r.sort_order,
    createdAt: r.created_at,
  };
}

/** Every column, once, so the two readers cannot select different things. */
export const TESTIMONIAL_COLUMNS =
  'id, slug, name, headline, linkedin_url, avatar_path, quote, sentiment, ' +
  'posted_at, source_url, status, featured, sort_order, created_at';

/**
 * A name turned into a URL-safe slug.
 *
 * This is not cosmetic: the slug is the avatar's folder in Storage, and
 * `/api/art`'s shape gate only serves lowercase `[a-z0-9-]` segments starting
 * with an alphanumeric. A slug this function would not produce is a photo the
 * site cannot display, so the same rule has to hold here and there.
 *
 * Accents are folded rather than stripped, so "José Álvarez" becomes
 * "jose-alvarez" and not "jos-lvarez".
 */
export function slugify(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  // A name written entirely in a script the fold cannot romanise would produce
  // an empty string, and an empty path segment is a 404 rather than an error.
  return base || 'reader';
}

/**
 * The monogram shown when there is no photo, which is the common case.
 *
 * One letter from the first word and one from the last — "Priya Raman" is PR,
 * "Dev" is D. Never more than two: three initials in a 44px circle is a texture,
 * not a label.
 *
 * THE QUALIFIER IS CUT OFF FIRST, and that is not hypothetical tidying. The
 * first version read the raw first character of the last word, so "Maya Chen
 * (sample)" rendered as "M(" — and the real-world version of that is "Priya
 * Raman (she/her)" or "Dev Kapoor, PMP", which is exactly how people write
 * their names on LinkedIn. Taking the letter INSIDE the bracket is no better:
 * that name's monogram would be PS, for a surname that is not there.
 *
 * So everything from the first bracket or comma is dropped, and only then are
 * the first and last words read. A parenthesis in a monogram reads as a
 * rendering fault, because it is one; a wrong initial reads as a different
 * person.
 */
export function initials(name: string): string {
  const words = name
    // "Priya Raman (she/her)" and "Dev Kapoor, PMP" are both the same name plus
    // a qualifier. The qualifier is never part of a monogram.
    .split(/[(,[|·]/)[0]
    .trim()
    .split(/\s+/)
    // Then drop leading punctuation on what is left, so "J. Alvarez" is JA.
    .map((w) => w.replace(/^[^\p{L}\p{N}]+/u, ''))
    .filter((w) => /^[\p{L}\p{N}]/u.test(w));
  if (words.length === 0) return '?';
  const first = words[0][0] ?? '';
  const last = words.length > 1 ? words[words.length - 1][0] ?? '' : '';
  return (first + last).toUpperCase();
}

/**
 * Where a stored avatar is served from.
 *
 * Through the same proxy as every other picture on the site, so the bucket
 * stays private and the URL stays stable. NOT through `next/image`: the loader
 * rewrites artwork URLs to pre-built WebP rungs that `npm run images` writes
 * for scenes, cast and covers, and an avatar uploaded five minutes ago has no
 * rungs. The proxy would fall back to the original and cache it for a minute,
 * so every visitor would re-fetch a picture that never changes. A plain `<img>`
 * asks for the file that exists and gets it cached for a year.
 */
export function avatarSrc(path: string): string {
  return ART_PREFIX + path;
}

/**
 * A LinkedIn URL reduced to the handle, for display under a name.
 * `https://www.linkedin.com/in/priya-raman/` -> `in/priya-raman`.
 */
export function linkedinHandle(url: string): string | null {
  const m = /linkedin\.com\/(in\/[^/?#]+)/i.exec(url);
  return m ? m[1].toLowerCase() : null;
}

/** "3 Sep 2026" — short, unambiguous, and the same string on server and client. */
export function shortDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}
