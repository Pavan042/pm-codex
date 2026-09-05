import { listPublicLessons } from '@/lib/lessons';
import { SITE_URL, absolute } from '@/lib/site';
import { AUTHOR, SITE_NAME, SITE_TAGLINE, lessonPath, summarise } from '@/lib/seo';

/**
 * An RSS 2.0 feed of published lessons.
 *
 * Worth having for a reason that is not nostalgia: a feed is the only way
 * someone can follow a site that has no account system and no mailing list. It
 * is also read by machines that will never crawl the site — feed readers,
 * newsletter tools, aggregators, and the Slack and Discord integrations that
 * post new items into channels. Each of those is a route to a reader that
 * search does not cover.
 *
 * RSS 2.0 rather than Atom, which is the better-specified format, purely on
 * reach: every reader parses RSS, and some of the tools that matter here only
 * parse RSS.
 *
 * NEWEST FIRST, which is the opposite of the curriculum's own order. A feed is
 * read as a timeline — a reader who subscribes wants to be told what is new,
 * not to be handed lesson one again. Rows with no publication date sort last
 * rather than being dropped: the feed's job is to be complete.
 */
export const revalidate = 3600;

/**
 * Escape text for an XML text node or attribute.
 *
 * All five predefined entities, not just the obvious three. An unescaped `&` in
 * a lesson title is the classic way a feed becomes unparseable — and it fails
 * loudly at the READER, not here, so nothing on the site would show a symptom.
 */
function xml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET() {
  const lessons = await listPublicLessons();

  const items = [...lessons]
    .sort((a, b) => {
      // Undated rows sort to the end. `''` compares below every real ISO
      // timestamp, so the descending comparison puts them last.
      const at = a.publishedAt ?? '';
      const bt = b.publishedAt ?? '';
      return bt.localeCompare(at) || b.id - a.id;
    })
    .map((l) => {
      const url = absolute(lessonPath(l));
      const description = summarise(l.premise, 300);
      const topic = [l.volumeTitle, l.moduleTitle].filter(Boolean).join(' · ');
      return [
        '    <item>',
        `      <title>${xml(l.title)}</title>`,
        `      <link>${xml(url)}</link>`,
        // `isPermaLink="false"` because the guid is an identity, not an address.
        // Retitling a lesson changes its URL; a reader must not then re-announce
        // it as a new item, and keying on the id is what prevents that.
        `      <guid isPermaLink="false">${xml(`${SITE_URL}/lessons/${l.id}`)}</guid>`,
        description ? `      <description>${xml(description)}</description>` : '',
        l.publishedAt
          ? `      <pubDate>${new Date(l.publishedAt).toUTCString()}</pubDate>`
          : '',
        topic ? `      <category>${xml(topic)}</category>` : '',
        `      <author>${xml(AUTHOR.name)}</author>`,
        '    </item>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(SITE_NAME)}</title>
    <link>${xml(SITE_URL)}</link>
    <description>${xml(SITE_TAGLINE)}</description>
    <language>en</language>
    <managingEditor>${xml(AUTHOR.name)}</managingEditor>
    <!-- The feed naming its own address. A reader that finds this file by any
         other route can tell it is canonical, and an aggregator that has moved
         can correct itself. -->
    <atom:link href="${xml(absolute('/feed.xml'))}" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;

  return new Response(body, {
    headers: {
      // `application/rss+xml` is what a reader sniffs for. `charset` is stated
      // because the curriculum's titles contain typographic apostrophes and em
      // dashes, and a feed reader guessing latin-1 renders them as mojibake.
      'Content-Type': 'application/rss+xml; charset=utf-8',
      // An hour at the edge, a day of stale-while-revalidate. A feed reader
      // polls on its own schedule and neither needs nor deserves a database
      // read per poll.
      'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
