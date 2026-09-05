import { ImageResponse } from 'next/og';
import { OG_SIZE, OgCard } from '@/components/og/card';
import { getLesson, listPublicLessons } from '@/lib/lessons';
import { depthFromDifficulty, roman } from '@/lib/codex/taxonomy';
import { OG_FONT_FAMILY, ogFonts } from '@/lib/og-font';
import { lessonSlug, parseLessonRef, summarise } from '@/lib/seo';
import { createSupabaseBuildClient } from '@/lib/supabase/server';

/**
 * The card a lesson becomes when someone shares its link.
 *
 * Before this, the site declared `twitter:card = summary_large_image` and
 * supplied no image, so every share — LinkedIn, Slack, WhatsApp, X — rendered
 * as a bare grey link with a domain underneath. The declaration was a promise
 * the markup did not keep.
 *
 * Drawn rather than composed from the lesson's own art, for a mechanical
 * reason: the artwork lives in a private bucket behind a proxy that needs a
 * running server and a key, and an image generated at build time has neither.
 * Type on ink and amber is also the more honest thing to show — a frame lifted
 * out of a comic reads as a screenshot of something else, while this reads as
 * the Codex.
 *
 * File-based metadata outranks anything `generateMetadata` sets, so this
 * route's existence is the whole wiring: `og:image`, its dimensions, its type
 * and its alt text are emitted for every lesson automatically, and the page
 * never mentions it.
 */
/**
 * One card per lesson, generated at build rather than per request.
 *
 * A share card is a pure function of a lesson that changes only when the lesson
 * does, so rendering it on demand means paying for a font fetch, a database
 * read and a PNG encode every time a crawler or a chat client asks — and they
 * ask far more often than people share. Generating the same list of slugs the
 * page prerenders keeps the two in step: a lesson that has a page has a card.
 */
export async function generateStaticParams() {
  const lessons = await listPublicLessons(createSupabaseBuildClient());
  return lessons.map((l) => ({ id: lessonSlug(l) }));
}

export const alt = "A lesson from The Product Manager's Codex";
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function LessonOgImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const lessonId = parseLessonRef(id);

  // Both in parallel: the fonts are a network fetch and the lesson is a
  // database read, and neither waits on the other.
  const [lesson, fonts] = await Promise.all([
    // The cookie-free client, for the same reason `page.tsx` uses it: this
    // image is generated alongside the page it belongs to, where there is no
    // request to read a session from.
    lessonId === null ? Promise.resolve(null) : getLesson(lessonId, { client: createSupabaseBuildClient() }),
    ogFonts(),
  ]);

  /*
   * A card still renders for a lesson that cannot be read.
   *
   * This is the image a crawler or a chat client gets for a stale or guessed
   * URL, and a broken image placeholder is a worse answer than the site's own
   * name. The page itself still answers 404 — this is only what the preview
   * shows.
   */
  const eyebrow = lesson
    ? [
        lesson.volumeNumber ? `Volume ${roman(lesson.volumeNumber)}` : null,
        lesson.topic,
        depthFromDifficulty(lesson.difficulty),
      ]
        .filter(Boolean)
        .join('  ·  ')
    : null;

  return new ImageResponse(
    (
      <OgCard
        eyebrow={eyebrow}
        title={lesson?.title ?? "The Product Manager's Codex"}
        /*
         * 160, not 130. The premise lines in this curriculum run to about 140
         * characters, so a 130-character cut clipped most of them one word
         * from the end — "had already…" instead of "had already left". At 26px
         * across the card's 900px measure, 160 characters is three lines, which
         * is what the layout has room for.
         */
        body={summarise(lesson?.premiseSituation, 160)}
        badge={
          lesson && lesson.frames.length > 0
            ? `${lesson.frames.length} frames · free to read`
            : 'Free to read'
        }
        fontFamily={fonts.length ? OG_FONT_FAMILY : undefined}
      />
    ),
    { ...size, fonts: fonts.length ? fonts : undefined },
  );
}
