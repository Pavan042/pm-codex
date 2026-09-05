/**
 * Everything the site says about itself to a machine, in one place.
 *
 * Three kinds of caller read from here and they must not disagree, which is the
 * whole reason the module exists:
 *
 *   the pages      set <title>, description and canonical from these helpers
 *   the sitemap    lists the same URLs `lessonPath` builds
 *   the JSON-LD    describes the same lesson the page renders
 *
 * A canonical URL that disagrees with the sitemap, or structured data that
 * names a title the <h1> does not, is worse than having neither: it is a
 * mismatch a crawler reads as an unreliable site. Keeping the derivation in one
 * module means a lesson's URL, its title and its schema entry cannot drift
 * apart, because they are all computed from the same row by the same functions.
 */
import { SITE_URL, absolute } from '@/lib/site';

/* ------------------------------------------------------------- the author -- */

/**
 * The one description of who writes this, reused by every schema block.
 *
 * `sameAs` is what lets a search engine connect the byline on the page to a
 * real identity rather than treating "Pavan Chaudhari" as a string. It is the
 * same LinkedIn URL the footer links, deliberately — an author entity that
 * points somewhere the site does not visibly link is an assertion nothing
 * corroborates.
 */
export const AUTHOR = {
  name: 'Pavan Chaudhari',
  url: 'https://www.linkedin.com/in/pavan-chaudhari-441498185/',
} as const;

export const SITE_NAME = "The Product Manager's Codex";
export const SITE_TAGLINE = 'Product judgment, one illustrated story at a time.';

/** The `@id` of the author entity, so every block references one Person. */
const AUTHOR_ID = `${SITE_URL}/#author`;
/** The `@id` of the site entity. */
const SITE_ID = `${SITE_URL}/#website`;
/** The `@id` of the curriculum, which lessons declare themselves part of. */
export const COURSE_ID = `${SITE_URL}/#course`;

/* ---------------------------------------------------------------- slugs -- */

/**
 * A title, reduced to the part of a URL a person can read and retype.
 *
 * Apostrophes are DROPPED rather than turned into separators, which is the
 * whole subtlety here: "The Users Who Aren't There" has to become
 * `the-users-who-arent-there` and not `the-users-who-aren-t-there`. Several of
 * this curriculum's titles contain an apostrophe, so getting that wrong would
 * be visible across the library.
 *
 * Everything else non-alphanumeric collapses to a single hyphen, and the result
 * is capped: a slug is a hint to a reader and a keyword to a crawler, and past
 * roughly eighty characters it is neither.
 */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    // Curly and straight apostrophes both vanish, leaving the letters joined.
    .replace(/['‘’ʼ]/g, '')
    // Anything that is not a letter or a digit becomes a boundary. The accented
    // Latin range is kept, which a bare `[a-z0-9]` class would delete.
    .replace(/[^a-z0-9À-ɏ]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

/**
 * A lesson's URL segment: its id, then its title.
 *
 * THE ID STAYS AT THE FRONT, and that is a deliberate trade against the purely
 * cosmetic `/lessons/the-users-who-arent-there`. Keeping the id makes the
 * segment self-identifying — one match resolves it, with no extra column, no
 * uniqueness constraint on titles, and no broken URL the day a lesson is
 * retitled. The words after it are the part that earns the keyword; the number
 * is the part that guarantees the link keeps working.
 */
export function lessonSlug(lesson: { id: number; title: string }): string {
  const words = slugify(lesson.title);
  return words ? `${lesson.id}-${words}` : String(lesson.id);
}

/** The site-relative canonical path of a lesson. */
export function lessonPath(lesson: { id: number; title: string }): string {
  return `/lessons/${lessonSlug(lesson)}`;
}

/** The absolute canonical URL of a lesson. */
export function lessonUrl(lesson: { id: number; title: string }): string {
  return absolute(lessonPath(lesson));
}

/**
 * The numeric id inside a `/lessons/[id]` segment, whatever shape it arrived in.
 *
 * Accepts `1` and `1-the-users-who-arent-there` alike, because both are valid
 * links to the same lesson and every numeric link already in the wild has to
 * keep resolving. Returns null for a segment that does not begin with digits,
 * which is a 404 rather than a redirect — there is no lesson to send the reader
 * to.
 *
 * `parseInt` would accept `1.5` and `0x10`; the anchored pattern does not.
 */
export function parseLessonRef(segment: string): number | null {
  const m = /^(\d+)(?:-[^/]*)?$/.exec(decodeURIComponent(segment));
  if (!m) return null;
  const id = Number(m[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/* --------------------------------------------------------- descriptions -- */

/**
 * A meta description, trimmed where a reader would trim it.
 *
 * Search results cut a description at roughly 155–160 characters and do it mid
 * word; cutting at the last space before the limit means the snippet ends on a
 * whole word instead. Text already short enough is returned untouched, with no
 * ellipsis — an ellipsis on a complete sentence advertises truncation that did
 * not happen.
 */
export function summarise(text: string | null | undefined, limit = 155): string {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit);
  const lastSpace = cut.lastIndexOf(' ');
  const kept = cut.slice(0, lastSpace > 40 ? lastSpace : limit);
  return `${kept.replace(/[\s,;:.–—-]+$/, '')}…`;
}

/**
 * A concept slug, as a phrase a person would write.
 *
 * The `concepts` column stores kebab-case identifiers — `survivorship-bias`,
 * `evidence-vs-anecdote` — which is right for a database key and wrong for
 * `teaches` and for `keywords`. Both of those are read as natural language, and
 * a hyphenated token is not a phrase anyone searches for. Case is left alone:
 * these are common nouns, and title-casing them would invent emphasis the
 * source does not have.
 */
export function conceptLabel(slug: string): string {
  return slug.replace(/-/g, ' ').trim();
}

/**
 * A page's `alternates`, with the feed link kept.
 *
 * THE BUG THIS EXISTS TO PREVENT, found by reading the rendered head rather
 * than the source: Next merges `metadata` field by field, and `alternates` is
 * one field. A page that sets `alternates: { canonical }` does not add a
 * canonical to the layout's alternates — it REPLACES the whole object, and the
 * `types` entry announcing `/feed.xml` disappears from that page. Every page
 * worth having a canonical on is therefore every page that silently lost the
 * feed link.
 *
 * Going through this helper means a page cannot set one without the other.
 */
export function alternatesFor(canonical: string) {
  return {
    canonical,
    types: {
      'application/rss+xml': [{ url: '/feed.xml', title: `${SITE_NAME} — new lessons` }],
    },
  };
}

/* ------------------------------------------------------------- JSON-LD -- */

/**
 * Serialise a schema block for a `<script type="application/ld+json">`.
 *
 * The `<` escape is not decoration. JSON-LD goes into the document through
 * `dangerouslySetInnerHTML`, which is the one place React does no escaping, and
 * inside a `<script>` element the closing-tag byte sequence ends the script no
 * matter where it appears — including in the middle of a JSON string. A lesson
 * title containing it would terminate the element early and spill the rest of
 * the schema into the page as markup. Escaping every `<` to its six-character
 * unicode escape is legal JSON, parses to the identical value, and cannot
 * close the tag.
 */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

type Crumb = { name: string; path: string };

/**
 * A breadcrumb trail, as schema.org understands it.
 *
 * This is what turns a bare URL in a search result into a readable path —
 * Codex, then Lessons, then the lesson. Worth having on every deep page: it is
 * the cheapest structured data there is, and the one Google displays most
 * reliably.
 */
export function breadcrumbs(trail: Crumb[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: absolute(c.path),
    })),
  };
}

/** The Person every other block points at. */
export function authorEntity() {
  return {
    '@type': 'Person',
    '@id': AUTHOR_ID,
    name: AUTHOR.name,
    url: AUTHOR.url,
    sameAs: [AUTHOR.url],
    jobTitle: 'Product Manager',
  };
}

/** The site itself. */
export function websiteEntity() {
  return {
    '@type': 'WebSite',
    '@id': SITE_ID,
    url: SITE_URL,
    name: SITE_NAME,
    alternateName: 'The PM Codex',
    description: SITE_TAGLINE,
    inLanguage: 'en',
    author: { '@id': AUTHOR_ID },
    publisher: { '@id': AUTHOR_ID },
  };
}

/**
 * The curriculum as a course.
 *
 * `hasCourseInstance` is required rather than optional garnish: without it a
 * `Course` is valid schema but not eligible for Google's course result, and
 * every field in it is a plain fact about this site — it is online, it is
 * self-paced, and it is free. `offers` at zero is the honest way to say free;
 * omitting price entirely reads as "unstated", which is a different claim.
 */
export function courseEntity(opts: { lessons: number; minutes: number }) {
  return {
    '@type': 'Course',
    '@id': COURSE_ID,
    url: SITE_URL,
    name: SITE_NAME,
    description:
      'A product management curriculum where every lesson is a short illustrated ' +
      'story: one real product decision, told in frames, with the call left to you.',
    inLanguage: 'en',
    isAccessibleForFree: true,
    teaches: 'Product judgment, product decision-making and product management practice',
    educationalLevel: 'Beginner to advanced practitioner',
    provider: { '@id': AUTHOR_ID },
    author: { '@id': AUTHOR_ID },
    numberOfLessons: opts.lessons,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD', category: 'Free' },
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'online',
      // Whole hours, rounded up from the library's total reading time. A
      // workload stated in minutes reads as a single lesson, not a curriculum.
      courseWorkload: `PT${Math.max(1, Math.ceil(opts.minutes / 60))}H`,
      instructor: { '@id': AUTHOR_ID },
    },
  };
}

/**
 * The homepage's questions, as `FAQPage`.
 *
 * FED THE SAME ARRAY THE PAGE RENDERS, which is not a convenience — it is the
 * rule. Google's FAQ guidance requires the marked-up question and answer to be
 * visible on the page, and marking up an answer the page does not show is a
 * structured-data violation rather than a clever trick. Passing one array to
 * both the section and this function makes the two impossible to separate.
 *
 * An honest note on what this earns. Google narrowed FAQ rich results in 2023
 * to government and health sites, so this will almost certainly NOT draw an
 * expanding FAQ block under the result. It is still worth carrying: the
 * question-and-answer shape is what assistants quote from when someone asks a
 * question this site answers, and the section earns its place for a human
 * reader regardless of what any crawler does with it.
 */
export function faqEntity(items: { q: string; a: string }[]) {
  return {
    '@type': 'FAQPage',
    '@id': `${SITE_URL}/#faq`,
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };
}

/**
 * The course as a bare reference, for pages that are not the homepage.
 *
 * A lesson page has to say what it is part of, and a crawler that arrived
 * straight from a search result has not read the homepage — so `isPartOf`
 * pointing at `COURSE_ID` would dangle. This is the minimum that resolves it:
 * the same `@id`, enough to name the thing, and NONE of the counts.
 *
 * Leaving the counts out is the point. `numberOfLessons` restated on a lesson
 * page would have to be either the whole library's figure, which that page has
 * not read, or `1`, which is false. An omitted field says nothing; a wrong one
 * says something wrong, and structured data that contradicts itself across
 * pages of the same site is worse than structured data that is merely thin.
 */
export function courseRef() {
  return {
    '@type': 'Course',
    '@id': COURSE_ID,
    url: SITE_URL,
    name: SITE_NAME,
    provider: { '@id': AUTHOR_ID },
  };
}

/**
 * One lesson, as a learning resource.
 *
 * `LearningResource` rather than `Article` because that is what a lesson is,
 * and the vocabulary carries the fields that actually describe it —
 * `learningResourceType`, `teaches`, `timeRequired`, `educationalLevel`. An
 * `Article` would have to leave all four unsaid and claim a shape the page does
 * not have.
 *
 * `teaches` is fed the lesson's authored concept slugs. The catalogue's own
 * comment calls those "not shown; they are search terms" — this is the surface
 * where a search term belongs.
 */
export function lessonEntity(lesson: {
  id: number;
  title: string;
  description: string;
  concepts?: string[];
  depth?: string | null;
  minutes: number;
  frames: number;
  topic?: string | null;
  publishedAt?: string | null;
  image?: string | null;
}) {
  const url = lessonUrl(lesson);
  return {
    '@type': 'LearningResource',
    '@id': `${url}#lesson`,
    url,
    name: lesson.title,
    headline: lesson.title,
    description: lesson.description,
    inLanguage: 'en',
    isAccessibleForFree: true,
    learningResourceType: 'Lesson',
    // The reader makes a call partway through, so the lesson is not something
    // one only watches. `active` is schema's word for that.
    interactivityType: 'active',
    timeRequired: `PT${Math.max(1, lesson.minutes)}M`,
    ...(lesson.depth ? { educationalLevel: lesson.depth } : {}),
    ...(lesson.concepts?.length ? { teaches: lesson.concepts.map(conceptLabel) } : {}),
    ...(lesson.topic ? { about: { '@type': 'Thing', name: lesson.topic } } : {}),
    ...(lesson.publishedAt
      ? { datePublished: lesson.publishedAt, dateModified: lesson.publishedAt }
      : {}),
    ...(lesson.image ? { image: lesson.image, thumbnailUrl: lesson.image } : {}),
    author: { '@id': AUTHOR_ID },
    publisher: { '@id': AUTHOR_ID },
    isPartOf: { '@id': COURSE_ID },
    // The frame count is the honest analogue of a word count for a comic: it
    // tells a machine how long the thing is in the units the thing has.
    numberOfItems: lesson.frames,
  };
}

/**
 * Wrap blocks in a single `@graph`.
 *
 * One script per page rather than several: inside a graph the shared entities —
 * the author, the site, the course — are declared once and referenced by `@id`,
 * so the Person is one node in the crawler's model instead of four copies it
 * has to guess are the same person.
 */
export function graph(...blocks: unknown[]) {
  return { '@context': 'https://schema.org', '@graph': blocks.filter(Boolean) };
}
