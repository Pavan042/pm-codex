import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { LessonPlayer } from '@/components/player/player';
import { LessonTranscript } from '@/components/player/transcript';
import { adaptLesson } from '@/lib/codex/adapt';
import { getLesson, getLessonAssets, getLessonNeighbours, listPublicLessons } from '@/lib/lessons';
import { createSupabaseBuildClient } from '@/lib/supabase/server';
import {
  alternatesFor,
  breadcrumbs,
  authorEntity,
  conceptLabel,
  courseRef,
  graph,
  jsonLdScript,
  lessonEntity,
  lessonPath,
  lessonSlug,
  parseLessonRef,
  summarise,
} from '@/lib/seo';

type Props = { params: Promise<{ id: string }> };

/**
 * Pre-render every published lesson at build time.
 *
 * These pages are the site's search surface, and a page a crawler has to wait
 * for is a page it samples less of: time to first byte is an input to how much
 * of a site gets crawled, not only to how it scores. Nothing on a lesson page
 * is per-reader — the whole document is the same for everyone, and progress is
 * restored in the browser — so there is nothing to gain by building it on
 * demand.
 *
 * `dynamicParams` stays at its default of true, which is what makes a lesson
 * published AFTER the last build still resolve: it renders on first request and
 * is then cached like the rest. A build that cannot reach the database returns
 * an empty list rather than failing, and every page falls back to that same
 * on-demand path.
 */
export async function generateStaticParams() {
  // The cookie-free client, because this runs during `next build` where there
  // is no request and `cookies()` throws. Same key, same RLS, same published
  // rows — see `createSupabaseBuildClient`.
  const lessons = await listPublicLessons(READ_AS_ANYONE.client);
  return lessons.map((l) => ({ id: lessonSlug(l) }));
}

export const revalidate = 3600;

/**
 * Every read on this route goes through the build client, and that is a
 * deliberate architectural choice rather than a detail.
 *
 * ┌─ READ THIS BEFORE BUILDING AUTH (M3) ────────────────────────────────────┐
 * │ These reads do NOT carry the reader's session. While M3 does not exist   │
 * │ that is exactly equivalent to what shipped before — every session is     │
 * │ anonymous, every published lesson is public, and RLS returns the same    │
 * │ rows either way. The moment a lesson can be visible to one reader and    │
 * │ not another, this becomes wrong: a prerendered page is one page for      │
 * │ everybody, so a per-reader lesson has to go back to the request-scoped   │
 * │ client and this whole route back to dynamic rendering.                   │
 * │                                                                          │
 * │ The change is small — delete `READ_AS_ANYONE` and the two `revalidate`   │
 * │ lines — and the tripwire is that you cannot miss it while reading this.  │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * What it buys: the page is generated once and served as static HTML rather
 * than assembled from four database queries per visit. That is the difference
 * between a hundred-millisecond response and a cold one, and time to first byte
 * is an input to how much of a site a crawler samples, not only to how the page
 * scores. It also means a burst of traffic to a lesson costs the database
 * nothing.
 *
 * `revalidate` above is what keeps it current: an hour after a lesson changes,
 * the next request regenerates it in the background. Nobody waits.
 */
const READ_AS_ANYONE = { client: createSupabaseBuildClient() };

/**
 * What this lesson says about itself.
 *
 * The thing being fixed here is worth naming, because it was the site's largest
 * SEO defect: every lesson page carried the same static `title: 'Lesson'` and
 * inherited the same site-wide description. Twenty-six distinct pieces of
 * writing presented themselves to a search engine as twenty-six copies of one
 * page — which is how a set of pages ends up ranking for nothing.
 *
 * The premise line is the description because it is already the one-sentence
 * account of what the lesson is about, written for a reader rather than for a
 * crawler. `summarise` is what keeps it inside the width a result actually
 * shows.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const lessonId = parseLessonRef(id);
  const lesson = lessonId === null ? null : await getLesson(lessonId, READ_AS_ANYONE);

  if (!lesson) {
    // A page that is going to answer 404 must not also invite indexing. Without
    // this, the "not available" page is a candidate result for every unresolved
    // id a crawler ever guesses.
    return { title: 'Lesson not available', robots: { index: false, follow: true } };
  }

  const path = lessonPath(lesson);
  const description =
    summarise(lesson.premiseSituation) ||
    `A ${lesson.frames.length}-frame illustrated lesson in product judgment from ` +
      `The Product Manager's Codex.`;

  return {
    title: lesson.title,
    description,
    /*
     * The canonical is the whole reason the redirect below is safe.
     *
     * A lesson is reachable at `/lessons/1` and at `/lessons/1-its-title`, and
     * both must keep working. Naming one of them canonical is what stops a
     * search engine treating them as two pages competing with each other for
     * the same words.
     */
    alternates: alternatesFor(path),
    // Phrases, not the stored slugs. `keywords` carries little weight with
    // Google but is read verbatim by other engines and by link previews, and
    // "survivorship-bias" is not a phrase anyone types.
    keywords: lesson.concepts?.length ? lesson.concepts.map(conceptLabel) : undefined,
    authors: [{ name: 'Pavan Chaudhari' }],
    openGraph: {
      // `article` rather than `website`: this is a dated, authored piece inside
      // a larger site, which is exactly what the type means.
      type: 'article',
      title: lesson.title,
      description,
      url: path,
      publishedTime: lesson.publishedAt ?? undefined,
      authors: ['Pavan Chaudhari'],
      section: lesson.topic ?? undefined,
      tags: lesson.concepts?.map(conceptLabel),
    },
    twitter: { card: 'summary_large_image', title: lesson.title, description },
  };
}

/**
 * The learner's player. ARCHITECTURE.md's second flow: NO MODEL RUNS HERE.
 *
 * Read through the publishable key, so RLS decides what is visible — which is
 * the real access boundary, because Supabase is queried directly from clients.
 * A draft lesson and a lesson that does not exist are deliberately
 * indistinguishable from here.
 *
 * Fetch, adapt and score all happen on the server. `LessonPlayer` is the only
 * thing that reaches the browser, and it receives a finished lesson document.
 * The transcript beside it is a server component and ships no JavaScript at
 * all — see `transcript.tsx` for why the page needs one.
 */
export default async function LessonPage({ params }: Props) {
  const { id } = await params;
  const lessonId = parseLessonRef(id);
  if (lessonId === null) notFound();

  const lesson = await getLesson(lessonId, READ_AS_ANYONE);

  /*
   * A LESSON NOBODY CAN READ IS A 404, NOT A PAGE THAT SAYS SO.
   *
   * This used to render an explanatory panel and return HTTP 200. The
   * explanation was right and is kept — it moved to `not-found.tsx`, unchanged
   * in substance — but the status code was wrong, and wrong in a way that
   * costs: a 200 that says "not available" is a soft 404, and a crawler that
   * receives one indexes it as a real page. Twenty-six lesson ids with gaps in
   * them (1–4 and 13–34) means guessed URLs are not hypothetical.
   *
   * `notFound()` renders the same words with a 404 attached.
   */
  if (!lesson) notFound();

  /*
   * Send every non-canonical spelling of this lesson to the canonical one.
   *
   * `/lessons/1` and `/lessons/1-an-old-title` both resolve, and both are
   * permanently redirected to `/lessons/1-the-current-title`. 308 rather than
   * 302 because the move is permanent and a search engine should transfer the
   * link's standing to the new URL rather than keep checking back.
   *
   * Deliberately AFTER the fetch: the canonical slug is built from the title in
   * the row, so there is nothing to redirect to until the row is in hand.
   */
  const canonical = lessonSlug(lesson);
  if (id !== canonical) permanentRedirect(lessonPath(lesson));

  const [assets, neighbours] = await Promise.all([
    getLessonAssets(lesson, READ_AS_ANYONE),
    getLessonNeighbours(lesson, READ_AS_ANYONE),
  ]);

  const codex = adaptLesson({
    lesson,
    scenes: assets.scenes,
    cast: assets.cast,
    topic: lesson.topic ?? null,
    volumeNumber: lesson.volumeNumber ?? null,
    volumeTitle: lesson.volumeTitle ?? null,
    difficulty: lesson.difficulty ?? null,
    minutes: null,
    next: neighbours.next ? { id: neighbours.next.id, title: neighbours.next.title } : null,
  });

  /*
   * The page's structured data, as one graph.
   *
   * The course and the author are declared here as well as on the homepage, and
   * that is correct rather than duplication: a lesson page is frequently the
   * first page a search engine sees, and `isPartOf` pointing at a course node
   * defined only on a page the crawler has not read yet is a dangling
   * reference. Same `@id`s, so the two pages describe one entity.
   */
  const schema = graph(
    authorEntity(),
    courseRef(),
    lessonEntity({
      id: lesson.id,
      title: lesson.title,
      description:
        summarise(lesson.premiseSituation) || codex.standfirst || lesson.title,
      concepts: lesson.concepts,
      depth: codex.depth,
      minutes: codex.minutes,
      frames: codex.frames.length,
      topic: lesson.topic,
      publishedAt: lesson.publishedAt,
    }),
    breadcrumbs([
      { name: 'Home', path: '/' },
      { name: 'Lessons', path: '/lessons' },
      { name: lesson.title, path: lessonPath(lesson) },
    ]),
  );

  return (
    <>
      <script
        type="application/ld+json"
        // Escaped by `jsonLdScript`, which is the only reason this is safe —
        // see the note there about what a `<` inside a lesson title would do.
        dangerouslySetInnerHTML={{ __html: jsonLdScript(schema) }}
      />
      <LessonPlayer
        lesson={codex}
        homeHref="/lessons"
        followReturnPath
        nextHref={neighbours.next ? lessonPath(neighbours.next) : null}
      />
      <LessonTranscript lesson={codex} />
    </>
  );
}
