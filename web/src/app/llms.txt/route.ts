import { getLibraryIndex } from '@/lib/codex/library';
import { SITE_URL, absolute } from '@/lib/site';
import { AUTHOR, SITE_NAME, lessonPath } from '@/lib/seo';

/**
 * `/llms.txt` — the site, written for a language model.
 *
 * The convention (llmstxt.org) is markdown at a well-known path: a short
 * description of what a site is, then a curated list of links with one line of
 * context each. It is `robots.txt`'s opposite number. Where that file says what
 * not to fetch, this says what is worth reading and what each thing is.
 *
 * WHY IT IS WORTH A ROUTE. A growing share of the traffic that used to arrive
 * from a search result now arrives from an answer — ChatGPT, Claude, Perplexity
 * and Google's own summaries citing a source. Those systems reach this site the
 * hard way: the lesson pages are a client-side player, and even with the
 * transcript in place a model has to render a page, find the transcript and
 * infer the curriculum's structure from twenty-six of them. This states it
 * outright, in the order the curriculum runs, in about two kilobytes.
 *
 * IT IS BUILT FROM THE LIBRARY INDEX rather than hand-written, which is the
 * only reason it can be trusted. A hand-kept summary of a curriculum is wrong
 * one lesson after it is written, and — like the sitemap — nothing renders it,
 * so nobody would see it go stale. Every title, count and URL here is the same
 * data the homepage draws.
 */
export const revalidate = 3600;

export async function GET() {
  const index = await getLibraryIndex();

  // Grouped by volume, in curriculum order — which is the shape of the thing
  // and the shape a reader of this file needs. `getLibraryIndex` already sorts
  // by volume, then module, then position, so grouping preserves that.
  const byVolume = new Map<number, typeof index.lessons>();
  for (const l of index.lessons) {
    const v = l.volumeNumber ?? 0;
    byVolume.set(v, [...(byVolume.get(v) ?? []), l]);
  }

  const volumeTitle = new Map(index.volumes.map((v) => [v.number, v.title]));

  const sections = [...byVolume.entries()]
    .sort(([a], [b]) => a - b)
    .map(([number, lessons]) => {
      const head = `## Volume ${number}${
        volumeTitle.get(number) ? ` — ${volumeTitle.get(number)}` : ''
      }`;
      const rows = lessons.map((l) => {
        // One line of context per link, which is what the convention asks for.
        // The lesson's own decision question is the best single line there is:
        // it states the dilemma the lesson exists to teach.
        const context = [
          l.topic,
          l.shape,
          l.depth,
          `${l.frameCount} frames`,
          l.question ? `asks: ${l.question}` : null,
        ]
          .filter(Boolean)
          .join('; ');
        return `- [${l.title}](${absolute(lessonPath(l))}): ${context}`;
      });
      return [head, '', ...rows].join('\n');
    });

  const unpublished = index.volumes
    .filter((v) => v.published === 0)
    .map((v) => `Volume ${v.number} — ${v.title}`);

  const body = [
    `# ${SITE_NAME}`,
    '',
    '> A product management curriculum in which every lesson is a short',
    '> illustrated story: one real product decision, told in comic-style frames',
    '> with a recurring cast, a running judgment meter, and the call left to the',
    '> reader. Free to read, no account required.',
    '',
    `Written and built by ${AUTHOR.name} (${AUTHOR.url}).`,
    '',
    '## How a lesson works',
    '',
    'A lesson runs about thirteen frames and seven minutes. The story sets up a',
    'product situation, the evidence complicates it, and partway through the',
    'reader makes the call — the one move on the judgment meter that is theirs.',
    'The remaining frames tell them what actually happened, then a principle or',
    'framework card names the transferable idea.',
    '',
    'Every lesson page carries a full text transcript under the player, which is',
    'the most reliable way to read a lesson without executing JavaScript.',
    '',
    '## Key pages',
    '',
    `- [Home](${SITE_URL}): what the curriculum is and how a lesson runs`,
    `- [All lessons](${absolute('/lessons')}): the full catalogue, filterable by volume and story shape`,
    `- [Feed](${absolute('/feed.xml')}): RSS of published lessons, newest first`,
    `- [Sitemap](${absolute('/sitemap.xml')}): every indexable URL`,
    '',
    `## Published lessons (${index.totalLessons})`,
    '',
    ...sections,
    '',
    ...(unpublished.length
      ? [
          '## Planned, not yet published',
          '',
          // Stated so a model summarising the site does not report the planned
          // volumes as available reading. The alternative is it inferring a
          // nine-volume curriculum exists in full, which is not true yet.
          ...unpublished.map((v) => `- ${v}`),
          '',
        ]
      : []),
  ].join('\n');

  return new Response(body, {
    headers: {
      // Plain text, not `text/markdown`: the convention's own files are served
      // as text/plain, and it is what makes the file readable in a browser tab
      // rather than offered as a download.
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
