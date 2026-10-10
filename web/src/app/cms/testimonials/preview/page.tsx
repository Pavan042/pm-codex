import Link from 'next/link';
import { FeaturedVoices, TestimonialWall } from '@/components/home/testimonials';
import { readTestimonialsForCms } from '@/lib/cms-testimonials';
import type { Testimonial } from '@/lib/testimonials';
import '@/components/home/home.css';

/**
 * The two homepage sections, on their own page.
 *
 * WHY THIS EXISTS. Both sections render nothing when they have no rows, which
 * is the right behaviour on a live homepage and completely unhelpful while you
 * are building them: there is no way to look at the thing you just wrote, and
 * "the section is missing" is indistinguishable from "the section is broken".
 * So this page shows them with whatever the table holds, and — when the table
 * is empty or the migration has not been run yet — with SAMPLE rows and a
 * banner saying so.
 *
 * It renders the REAL components off the REAL homepage CSS. That is the whole
 * point: a preview built from its own markup is a preview that can disagree
 * with what ships, which is the one thing a preview must never do.
 *
 * Under /cms, so it inherits the layout's `noindex, nofollow` and the
 * `assertCmsOpen()` gate — the sample names must never be reachable on the
 * live site, because a fabricated testimonial with a plausible name is exactly
 * the thing this feature must not produce.
 */
export const metadata = { title: 'Preview' };

/**
 * Samples that exercise every branch the cards have: a long quote and a
 * short one, a published critique, a person with no photo (all of them, since
 * nothing is uploaded), and one with no profile link and no date.
 *
 * Obviously fictional on purpose. The cast of the curriculum, reused — a sample
 * that reads like a real stranger's endorsement is a sample somebody eventually
 * screenshots.
 */
const SAMPLES: Testimonial[] = (
  [
    {
      name: 'Maya Chen (sample)',
      headline: 'Product Manager — a character from the lessons, not a real reader',
      linkedinUrl: 'https://www.linkedin.com/in/example',
      quote:
        'I sent lesson 3 to my whole team. The decision frame is the part that works — you cannot skim past it, you have to actually choose, and then you have to live with it for the rest of the story.',
      sentiment: 'praise',
      postedAt: '2026-09-02',
      featured: true,
      sortOrder: 0,
    },
    {
      name: 'Dev Kapoor (sample)',
      headline: 'Engineering Manager — sample row',
      linkedinUrl: 'https://www.linkedin.com/in/example',
      quote: 'Seven minutes, and I understood survivorship bias better than from a whole book chapter.',
      sentiment: 'praise',
      postedAt: '2026-08-30',
      featured: true,
      sortOrder: 1,
    },
    {
      name: 'Sam Okonkwo (sample)',
      headline: 'Group PM — sample row',
      linkedinUrl: 'https://www.linkedin.com/in/example',
      quote:
        'Good, but the comic format undersells it. I nearly did not click, because it looked like it was for beginners and it is not.',
      sentiment: 'critique',
      postedAt: '2026-08-28',
      featured: true,
      sortOrder: 2,
    },
    {
      name: 'Priya Raman (sample)',
      headline: 'Design lead — sample row',
      linkedinUrl: 'https://www.linkedin.com/in/example',
      quote: 'The judgment meter is a gimmick that turned out not to be a gimmick.',
      sentiment: 'praise',
      postedAt: '2026-08-26',
      featured: true,
      sortOrder: 3,
    },
    {
      name: 'Anita Rao (sample)',
      headline: 'Founder — sample row',
      linkedinUrl: 'https://www.linkedin.com/in/example',
      quote:
        'Read four on a train. The one about opportunity cost changed a decision I was about to make that week.',
      sentiment: 'praise',
      postedAt: '2026-08-24',
      featured: true,
      sortOrder: 4,
    },
    // Deliberately not featured, and no photo, no profile link, no date — the
    // wall has to render that row too, and it is the one most likely to break.
    {
      name: 'Tom Whitfield (sample)',
      headline: null,
      linkedinUrl: null,
      quote: 'Short, sharp, and it does not waste the first two minutes explaining what a PM is.',
      sentiment: 'praise',
      postedAt: null,
      featured: false,
      sortOrder: 0,
    },
  ] as const
).map((s, i) => ({
  ...s,
  id: `sample-${i}`,
  slug: `sample-${i}`,
  avatarPath: null,
  sourceUrl: null,
  status: 'published' as const,
  createdAt: new Date().toISOString(),
}));

export default async function TestimonialPreview() {
  const { rows, migration } = await readTestimonialsForCms();

  // Only PUBLISHED rows, ordered the way the homepage orders them — so this
  // page answers "what does the site look like", not "what is in the table".
  // The list page next door already answers the second question.
  const live = rows
    .filter((t) => t.status === 'published')
    .sort(
      (a, b) =>
        (b.postedAt ?? b.createdAt).localeCompare(a.postedAt ?? a.createdAt),
    );
  const featured = live
    .filter((t) => t.featured)
    .sort(
      (a, b) => a.sortOrder - b.sortOrder || (b.postedAt ?? '').localeCompare(a.postedAt ?? ''),
    );

  const usingSamples = live.length === 0;
  const shownAll = usingSamples ? SAMPLES : live;
  const shownFeatured = usingSamples ? SAMPLES.filter((s) => s.featured) : featured;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href="/cms/testimonials"
            className="text-sm text-dim transition-colors hover:text-ink"
          >
            ← All testimonials
          </Link>
          <h1 className="display mt-2 text-2xl">How they look on the homepage</h1>
          <p className="mt-1 max-w-2xl text-sm text-dim">
            The real sections, rendered from the real components and the real homepage
            stylesheet. Only <strong className="text-ink">published</strong> rows appear here,
            in the order the homepage puts them.
          </p>
        </div>
        <a
          href="/#readers"
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-edge px-3 py-1.5 text-sm text-dim transition-colors hover:border-dim hover:text-ink"
        >
          Open the real homepage →
        </a>
      </div>

      {migration && (
        <div className="rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
          <strong className="text-ink">The table does not exist yet.</strong> {migration}
        </div>
      )}

      {usingSamples && (
        <div className="rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm">
          <strong className="text-ink">These are samples, not real people.</strong>{' '}
          <span className="text-dim">
            Nothing is published yet, so there would be nothing to show — and an empty preview
            cannot tell you whether the layout works. The names are the curriculum&rsquo;s own
            cast and every one is marked &ldquo;(sample)&rdquo;. Publish one real testimonial and
            they all disappear from this page for good.
          </span>
        </div>
      )}

      {/*
        The `hm` / `hm-shell` wrapper is what the homepage puts around every
        section — paper ground, the display face, the 1320px measure and the
        page gutter. Without it these components inherit the CMS surface and
        the preview lies about spacing, which is most of what a preview is for.
      */}
      <div className="overflow-hidden rounded-xl border border-edge">
        <main className="hm">
          <div className="hm-shell">
            <FeaturedVoices testimonials={shownFeatured} />
            <TestimonialWall testimonials={shownAll} />
          </div>
        </main>
      </div>

      <p className="text-[11px] leading-relaxed text-dim">
        The width here is the CMS&rsquo;s content column, which is narrower than the homepage&rsquo;s
        — so the strip and the wall may show fewer columns than they will in place. Both drop
        from three to two to one as the page narrows; that is the same breakpoint behaviour the
        real page has, seen earlier.
      </p>
    </div>
  );
}
