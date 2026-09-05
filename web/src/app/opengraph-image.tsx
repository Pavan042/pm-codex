import { ImageResponse } from 'next/og';
import { OG_SIZE, OgCard } from '@/components/og/card';
import { listPublicLessons } from '@/lib/lessons';
import { createSupabaseBuildClient } from '@/lib/supabase/server';
import { OG_FONT_FAMILY, ogFonts } from '@/lib/og-font';

/**
 * The site's own share card — the one every page gets that has no card of its own.
 *
 * Sitting at the root of `app/`, this covers the homepage, the catalogue and
 * anything added later; a lesson overrides it with its own. That inheritance is
 * the reason it is worth having rather than only doing the lesson cards: a
 * share of the site itself is the link most likely to be posted first.
 *
 * The lesson count is read live rather than written into the headline. A card
 * that says "26 lessons" is a card someone has to remember to re-export the day
 * the 27th publishes, and nobody ever does — which is how a site ends up
 * advertising a number it has outgrown.
 */
export const alt = "The Product Manager's Codex — product judgment, one illustrated story at a time";
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function SiteOgImage() {
  const [lessons, fonts] = await Promise.all([
    // The same query the homepage counts from, so the card and the page cannot
    // advertise different figures. It never throws — an unreachable database
    // returns an empty list, and a card without a count is fine where a build
    // that breaks over one is not.
    // The cookie-free client, which is what lets this card be generated once
    // at build instead of on every request. The count it reads is public.
    listPublicLessons(createSupabaseBuildClient()),
    ogFonts(),
  ]);

  const published = lessons.length;

  return new ImageResponse(
    (
      <OgCard
        eyebrow="A product management curriculum"
        title="Product judgment, one illustrated story at a time."
        body={
          'Thirteen frames, seven minutes, one real product decision. Somewhere in the ' +
          'middle you make the call — then the story tells you what actually happened.'
        }
        badge={published > 0 ? `${published} lessons · free to read` : 'Free to read'}
        strapline="The Product Manager's Codex"
        fontFamily={fonts.length ? OG_FONT_FAMILY : undefined}
      />
    ),
    { ...size, fonts: fonts.length ? fonts : undefined },
  );
}
