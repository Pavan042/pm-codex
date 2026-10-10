import type { Metadata } from 'next';
import Link from 'next/link';
import { Shelf } from '@/components/home/shelf';
import { OutboundLink } from '@/components/home/outbound-link';
import { FrameBody } from '@/components/player/frames';
import { adaptLesson } from '@/lib/codex/adapt';
import { getLibraryIndex } from '@/lib/codex/library';
import { DECISION_BONUS } from '@/lib/codex/judgment';
import { FALLBACK_ARC, MeterArc } from '@/components/home/meter-arc';
import { getLesson, getLessonAssets } from '@/lib/lessons';
import { getTestimonials } from '@/lib/testimonials-read';
import { FeaturedVoices, TestimonialWall } from '@/components/home/testimonials';
import { createSupabaseBuildClient } from '@/lib/supabase/server';
import { roman } from '@/lib/codex/taxonomy';
import {
  SITE_NAME,
  alternatesFor,
  authorEntity,
  courseEntity,
  faqEntity,
  graph,
  jsonLdScript,
  lessonPath,
  websiteEntity,
} from '@/lib/seo';
import type { CodexFrame } from '@/lib/codex/types';
import '@/components/home/home.css';
import '@/components/player/player.css';

/**
 * The homepage — design handoff section C, direction 3a.
 *
 * "Player first, words second." A real frame from a real lesson runs full width
 * above the pitch, so the first thing a visitor sees is the thing the product
 * actually is. It is a still, not a running player: the mechanic is legible
 * from one frame, and shipping the whole state machine here would cost every
 * visitor the player's JavaScript to look at a picture.
 *
 * Everything on this route is a server component except the shelf, which owns
 * the shape filter.
 */
export const revalidate = 300;

/**
 * Read without a session, so this page can actually be prerendered.
 *
 * `revalidate` above was a lie until this existed. Every data source on this
 * route reached for the request-scoped Supabase client, which reads cookies —
 * and reading cookies opts a route into dynamic rendering, silently, whatever
 * `revalidate` says. Measured on production before the change: 1.8-2.9 seconds
 * to first byte, `Cache-Control: no-store`, every single request a cache MISS.
 * An already-prerendered lesson page answered in 39ms.
 *
 * That is the homepage. It is the page search engines index first, the page
 * most readers land on, and the one whose Largest Contentful Paint decides how
 * the site scores on Core Web Vitals.
 *
 * The same auth tripwire applies as on the lesson route, and for the same
 * reason — see the boxed note in `lessons/[id]/page.tsx`. Nothing read here is
 * per-reader: it is the published catalogue, the volume list, and the first
 * lesson's opening frame. If a lesson ever becomes visible to one reader and
 * not another, this page has to go back to the request-scoped client.
 */
const READ_AS_ANYONE = { client: createSupabaseBuildClient() };

/**
 * The homepage's own title and description.
 *
 * `title.absolute` rather than `title`, because the root layout appends the
 * site name to everything else — and the homepage's title already IS the site
 * name. Without `absolute` it reads "The Product Manager's Codex — The Product
 * Manager's Codex", which is the commonest title-template mistake there is.
 *
 * The keyword leads and the brand follows, at 52 characters, because a result
 * is truncated around 60 and the half that survives should be the half that
 * says what the page is about. Nobody searches for this site by name yet;
 * plenty of people search for what it teaches.
 */
export const metadata: Metadata = {
  title: { absolute: `Learn product judgment — ${SITE_NAME}` },
  description:
    'A free product management curriculum told as illustrated stories. Each lesson ' +
    'is one real product decision in about seven minutes — and partway through, ' +
    'the call is yours.',
  // The homepage is reachable as `/` and as the bare domain. Naming the
  // canonical settles which one a search engine keeps. Through `alternatesFor`
  // so the feed link survives — see that helper.
  alternates: alternatesFor('/'),
};

/**
 * The "how a lesson runs" row.
 *
 * Describes the meter as it actually behaves: it follows the story frame by
 * frame from the lesson's own authored values, and the reader's call bends it
 * for the rest of the lesson. Only the two numbers are live, pulled from
 * DECISION_BONUS so the page cannot advertise a figure the player disagrees
 * with — an earlier hand-written version had already drifted.
 */
const ACTS = [
  {
    id: 'setup',
    name: 'The setup',
    delta: 'climbing',
    tone: 'gain',
    reason: 'the read looks good, and the meter says so',
  },
  {
    id: 'turn',
    name: 'The evidence',
    delta: 'falling',
    sign: 'loss',
    tone: 'loss',
    reason: 'the numbers disagree, and it drops below the line',
  },
  {
    id: 'call',
    name: 'You make the call',
    delta: `+${DECISION_BONUS.correct} / ${DECISION_BONUS.incorrect}`,
    decision: true,
    tone: 'call',
    reason: 'the one move on the meter that is yours',
  },
  {
    id: 'after',
    name: 'What happened',
    delta: 'recovering',
    tone: 'gain',
    reason: 'and your call rides along with it to the end',
  },
] as const;

/**
 * The questions a visitor actually arrives with.
 *
 * ONE ARRAY, TWO CONSUMERS — the section rendered near the foot of this page,
 * and the `FAQPage` block in its structured data. Google requires marked-up
 * answers to be visible on the page, so the two must be the same words; sharing
 * the array is what makes that structural rather than something to remember.
 *
 * They are also the questions worth answering for their own sake. Each one is a
 * real objection to reading a curriculum told as a comic — is this serious, is
 * it free, who wrote it — and a page that leaves them unanswered loses the
 * reader who was going to ask them.
 */
const FAQS = [
  {
    q: 'What is The Product Manager’s Codex?',
    a:
      'A free product management curriculum in which every lesson is a short ' +
      'illustrated story. A lesson runs about thirteen comic-style frames and ' +
      'seven minutes: a product situation is set up, the evidence complicates ' +
      'it, and partway through you make the call yourself — then the story ' +
      'tells you what actually happened.',
  },
  {
    q: 'Is it free, and do I need an account?',
    a:
      'Every published lesson is free to read and no account is required. There ' +
      'is no paywall, no sign-up wall and no email gate; a lesson opens straight ' +
      'from a link.',
  },
  {
    q: 'Who is it for?',
    a:
      'Anyone making product decisions — new product managers, engineers and ' +
      'designers moving into product, and experienced PMs who want the ' +
      'underlying judgment named rather than the frameworks recited. Lessons ' +
      'are graded from foundations through to practitioner depth.',
  },
  {
    q: 'What does a lesson actually teach?',
    a:
      'One transferable idea, arrived at through a decision rather than stated ' +
      'up front. The story puts you in a situation where the obvious read is ' +
      'wrong, asks for your call, and then names the principle or framework the ' +
      'situation was built to demonstrate — survivorship bias, jobs to be ' +
      'done, opportunity cost and so on.',
  },
  {
    q: 'How long does a lesson take?',
    a:
      'About seven minutes. Lessons are self-contained, so they can be read in ' +
      'any order, and your position in one is remembered if you leave partway.',
  },
  {
    q: 'Who writes it?',
    a:
      'Pavan Chaudhari, a product manager. The curriculum is written by hand ' +
      'lesson by lesson; the artwork is generated once and reused, which is why ' +
      'the same four characters recur throughout.',
  },
] as const;

export default async function HomePage() {
  /*
   * The catalogue and the testimonials, in parallel.
   *
   * Sequential awaits here would add a whole round trip to the page every
   * reader lands on, for two reads that have nothing to do with each other.
   * Both go through READ_AS_ANYONE, so both stay prerenderable — see the note
   * on that constant.
   */
  const [index, { all: testimonials, featured }] = await Promise.all([
    getLibraryIndex(READ_AS_ANYONE),
    getTestimonials(READ_AS_ANYONE),
  ]);
  const first = index.lessons[0] ?? null;

  // The demo still: the first scene frame of the first published lesson, which
  // is the frame type that shows the mechanic best — art with narration over it.
  let demo: { frame: CodexFrame; title: string; topic: string; volume: number } | null = null;
  /** The demo lesson's per-frame meter, for the "how a lesson runs" cards. */
  let arc: number[] = FALLBACK_ARC;
  let decisionAt = -1;
  if (first) {
    const lesson = await getLesson(first.id, READ_AS_ANYONE);
    if (lesson) {
      const assets = await getLessonAssets(lesson, READ_AS_ANYONE);
      const codex = adaptLesson({
        lesson,
        scenes: assets.scenes,
        cast: assets.cast,
        topic: lesson.topic ?? null,
        volumeNumber: lesson.volumeNumber ?? null,
        volumeTitle: lesson.volumeTitle ?? null,
        difficulty: lesson.difficulty ?? null,
        minutes: null,
      });
      const frame =
        codex.frames.find((f) => f.type === 'scene' && f.bubbles.length > 0) ??
        codex.frames[1] ??
        codex.frames[0];
      if (frame) {
        demo = { frame, title: codex.title, topic: String(codex.topic), volume: codex.volume };
      }
      arc = codex.frames.map((f) => f.storyMeter);
      decisionAt = codex.frames.findIndex((f) => f.type === 'decision');
    }
  }

  /*
   * Which stretch of the curve belongs to each act.
   *
   * Read off the SHAPE of the real curve rather than fixed frame numbers, so
   * each highlight matches the word on its card. An earlier version ran "the
   * evidence" from the first evidence frame all the way to the decision, which
   * covered the collapse AND the recovery — a segment labelled "falling" that
   * ended higher than it started.
   *
   *   the setup      up to the last high point before the collapse
   *   the evidence   that high point down to the lowest point   (falling)
   *   the call       the decision frame, a single point
   *   what happened  the lowest point to the end                (recovering)
   */
  const end = arc.length - 1;
  const low = arc.indexOf(Math.min(...arc));
  const peak = arc.slice(0, Math.max(1, low)).reduce(
    (best, v, i, a) => (v >= a[best] ? i : best), 0,
  );
  const call = decisionAt >= 0 ? decisionAt : Math.round(end * 0.7);

  const SEGMENTS: Record<string, { from: number; to: number }> = {
    setup: { from: 0, to: Math.max(1, peak) },
    turn: { from: Math.max(0, peak), to: Math.max(peak + 1, low) },
    call: { from: call, to: call },
    after: { from: Math.min(low, end), to: end },
  };

  const published = index.totalLessons;
  const medianFrames =
    index.lessons.length > 0
      ? [...index.lessons.map((l) => l.frameCount)].sort((a, b) => a - b)[
          Math.floor(index.lessons.length / 2)
        ]
      : 13;

  /*
   * The site's structured data, as one graph.
   *
   * The homepage is where the shared entities are DEFINED — the site, the
   * author, and the course with its real counts — because this is the page a
   * crawler treats as the site's root. Lesson pages reference the same `@id`s
   * and carry only a stub, so the whole library resolves to one Person and one
   * Course rather than to twenty-seven copies of each.
   *
   * The reading time is the library's total, which is what `courseWorkload`
   * means: how long the course is, not how long a lesson is.
   */
  const schema = graph(
    websiteEntity(),
    authorEntity(),
    courseEntity({
      lessons: published,
      minutes: index.lessons.reduce((total, l) => total + l.minutes, 0),
    }),
    faqEntity(FAQS.map((f) => ({ q: f.q, a: f.a }))),
  );

  return (
    <main className="hm">
      <script
        type="application/ld+json"
        // Escaped by `jsonLdScript` — see the note there on what an unescaped
        // `<` inside a title would do to the enclosing script element.
        dangerouslySetInnerHTML={{ __html: jsonLdScript(schema) }}
      />
      <div className="hm-shell">
        {/* ------------------------------------------------------------ nav */}
        <nav className="hm-nav hm-pad">
          <div className="hm-brand">
            <span className="hm-mark" aria-hidden>PC</span>
            <Link href="/" className="hm-wordmark">The PM Codex</Link>
          </div>
          <div className="hm-navlinks">
            {/* In the order the page actually runs. These read
                lessons/volumes/how while the page runs how/lessons/volumes, so
                the third link jumped backwards past the first two. The label
                matches the heading it lands on now, too — it called itself "How
                scoring works" and arrived at "How a lesson runs". */}
            <a href="#how">How a lesson runs</a>
            {/* A REAL LINK TO /lessons, not the in-page anchor it used to be.
                The catalogue was reachable only from the sitemap: nothing on
                the homepage pointed at it, which leaves it orphaned — a page
                with no internal links is a page a crawler reaches last and
                weights lowest, and a reader never finds at all. */}
            <Link href="/lessons">Lessons</Link>
            <a href="#volumes">Volumes</a>
            {first && (
              <Link href={lessonPath(first)} className="hm-cta-coral">Read free →</Link>
            )}
          </div>
        </nav>

        {/* --------------------------------------------------------- player */}
        {demo && first && (
          <div className="hm-player-wrap hm-pad">
            <div className="hm-player">
              <div className="hm-player-bar">
                <span>← All lessons</span>
                <b>
                  Volume {roman(demo.volume)} · {demo.topic} · {demo.title}
                </b>
              </div>
              <div className="hm-player-progress"><i style={{ width: '22%' }} /></div>
              <div className="hm-player-stage">
                <FrameBody frame={demo.frame} aspect="16:9" />
                <span className="cx-frame-counter">
                  {String(demo.frame.ordinal).padStart(2, '0')} /{' '}
                  {String(first.frameCount).padStart(2, '0')}
                </span>
              </div>
              <div className="hm-player-foot">
                <span className="hm-pbtn">← Back</span>
                <Link href={lessonPath(first)} className="hm-pbtn hm-pbtn--primary">
                  Advance →
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------- headline */}
        <div className="hm-head hm-pad">
          <div>
            <span className="hm-chip">Free to read · no account needed</span>
            <h1 className="hm-h1">Product judgment, one illustrated story at a time.</h1>
          </div>
          <div>
            <p className="hm-standfirst">
              Thirteen frames, seven minutes, one real product decision. Somewhere in the
              middle you make the call — then the story tells you what actually happened.
            </p>
            <div className="hm-head-ctas">
              {first && (
                <Link href={lessonPath(first)} className="hm-cta-ink">
                  Read lesson {String(first.displayNumber).padStart(2, '0')}
                </Link>
              )}
              {/* Also pointed at the catalogue rather than scrolling to the
                  four-card shelf below. "Browse all" that shows four is a
                  promise the anchor could not keep, and the page it should
                  have been sending people to had no inbound link. */}
              <Link href="/lessons" className="hm-cta-outline">Browse all {published}</Link>
            </div>
          </div>
        </div>

        {/* ---------------------------------------------------- stats rule */}
        <div className="hm-stats">
          <div className="hm-stat"><b>7 min</b><span>per lesson</span></div>
          <div className="hm-stat"><b>{medianFrames}</b><span>frames</span></div>
          <div className="hm-stat"><b>1</b><span>real decision</span></div>
          <div className="hm-stat"><b>{published}</b><span>published</span></div>
        </div>

        {/* ------------------------------------------------ featured voices */}
        {/* Directly under the stats, which is where a visitor has just been
            told four numbers about the product and has nobody's word for it but
            ours. Renders nothing at all until somebody is featured. */}
        <FeaturedVoices testimonials={featured} />

        {/* -------------------------------------------------- how it runs */}
        <div className="hm-pad" id="how">
          <div className="hm-section-head">
            <h2>How a lesson runs</h2>
            <span className="hm-section-note">
              The meter follows the story, frame by frame. Your call is the one
              move on it that is yours.
            </span>
          </div>
          <div className="hm-acts">
            {ACTS.map((a) => (
              <div
                className="hm-act"
                key={a.id}
                data-decision={'decision' in a && a.decision ? 'true' : undefined}
              >
                <div className="hm-act-art">
                  <MeterArc
                    values={arc}
                    segment={SEGMENTS[a.id]}
                    tone={a.tone as 'gain' | 'loss' | 'call'}
                  />
                </div>
                <div className="hm-act-body">
                  <div className="hm-act-name">
                    {a.name}{' '}
                    <span
                      className="hm-act-delta"
                      data-sign={'sign' in a ? a.sign : undefined}
                    >
                      {a.delta}
                    </span>
                  </div>
                  <div className="hm-act-reason">{a.reason}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ------------------------------------------------ filter + shelf */}
        {/* Four at a time. The shelf is one section of a long page, and all 26
            cards buried the volumes map and everything under it. */}
        <Shelf lessons={index.lessons} shapes={index.shapes} pageSize={4} />

        {/* -------------------------------------------------------- volumes */}
        <div className="hm-volumes-wrap hm-pad" id="volumes">
          <div className="hm-volumes">
            <div className="hm-volumes-head">
              <h2>The nine volumes</h2>
              <span>Humans → products → metrics → strategy</span>
            </div>
            <div className="hm-volume-grid">
              {index.volumes.map((v) => (
                <div
                  className="hm-volume"
                  key={v.number}
                  data-published={v.published > 0 ? 'true' : undefined}
                >
                  <span className="hm-volume-n">{String(v.number).padStart(2, '0')}</span>
                  <span className="hm-volume-name">{v.title}</span>
                  <span className="hm-volume-count">
                    {v.published > 0 ? v.published : '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* --------------------------------------------------------- the wall */}
        {/* After the volumes and before the questions: a visitor who has read
            the whole pitch and is still deciding wants other people's words,
            and they want them before they start asking whether it is free. */}
        <TestimonialWall testimonials={testimonials} />

        {/* ------------------------------------------------------------ faq */}
        {/*
          Placed after the volumes and before the footer, which is where a
          visitor who has read the whole page still has an unanswered question.
          Marked up as `FAQPage` from the SAME array — see FAQS above for why
          that is structural rather than tidy.

          `<details>` rather than a bank of open paragraphs: six answers set
          out in full would be the longest thing on the page and would bury the
          footer. Collapsed content is still in the HTML, so nothing is hidden
          from a crawler or a screen reader by closing it.
        */}
        <div className="hm-faq-wrap hm-pad" id="questions">
          <div className="hm-section-head">
            <h2>Questions</h2>
            <span className="hm-section-note">
              What people ask before they read the first one.
            </span>
          </div>
          <div className="hm-faq">
            {FAQS.map((item) => (
              <details className="hm-faq-item" key={item.q}>
                <summary className="hm-faq-q">{item.q}</summary>
                <p className="hm-faq-a">{item.a}</p>
              </details>
            ))}
          </div>
        </div>

        {/* --------------------------------------------------------- footer */}
        <footer className="hm-footer hm-pad">
          <div>
            <p>The PM Codex — product judgment, one illustrated story at a time.</p>
            <p className="hm-byline">
              Written and built by{' '}
              <OutboundLink
                className="hm-byline-link"
                href="https://www.linkedin.com/in/pavan-chaudhari-441498185/"
                location="footer-byline"
              >
                Pavan Chaudhari
              </OutboundLink>
              .
            </p>
          </div>
          <div className="hm-footer-links">
            {/*
              The feed, given a link a person can find. `rel="alternate"` with
              the RSS type is what a browser extension and a feed reader's
              "find the feed" button look for in the body as well as the head.
            */}
            <a href="/feed.xml" type="application/rss+xml" rel="alternate">
              RSS
            </a>
            {/*
              `nofollow` on the diagnostic. It is linked from the footer of
              every reader page — the most-repeated link on the site — and it
              is `noindex`, so every crawl of it is budget spent on a page that
              will never be a result. The link stays because it is genuinely
              useful to whoever is running the site.
            */}
            <Link href="/setup" rel="nofollow">
              Setup check
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
