import type { Metadata } from 'next';
import Link from 'next/link';
import { Library } from '@/components/home/library';
import { HeroCast } from '@/components/home/hero-cast';
import { CastGallery } from '@/components/home/cast-gallery';
import { FeaturedVoices, TestimonialWall } from '@/components/home/testimonials';
import { SiteHeader } from '@/components/site/site-header';
import { SiteFooter } from '@/components/site/site-footer';
import { getLibraryIndex } from '@/lib/codex/library';
import { DECISION_BONUS } from '@/lib/codex/judgment';
import { getTestimonials } from '@/lib/testimonials-read';
import { createSupabaseBuildClient } from '@/lib/supabase/server';
import {
  SITE_NAME, alternatesFor, authorEntity, courseEntity, faqEntity, graph, jsonLdScript,
  lessonPath, websiteEntity,
} from '@/lib/seo';

/**
 * The homepage, v5 (design/redesign/BUILD.md).
 *
 * The order is the funnel: who these people are and what a lesson feels like
 * (hero), then the library itself straight away (growth.design's lesson: the
 * catalogue is the product, not something behind a button), then how a lesson
 * works, the cast, the curriculum, what readers say, and the questions people
 * arrive with. Every section ends one step closer to opening a lesson.
 *
 * Server component except the library, the hero cast and the cast cards.
 */
export const revalidate = 300;

/**
 * Read without a session so the page can actually be prerendered. Reading
 * cookies opts a route into dynamic rendering whatever `revalidate` says; the
 * homepage measured 1.8-2.9 s to first byte that way. Nothing read here is
 * per-reader. If a lesson ever becomes visible to one reader and not another,
 * this has to go back to the request-scoped client.
 */
const READ_AS_ANYONE = { client: createSupabaseBuildClient() };

/**
 * `title.absolute`: the root layout appends the site name to every other title,
 * and here it would read "... Codex — The Product Manager's Codex". The keyword
 * leads and the brand follows, inside the ~60 characters a result shows.
 */
export const metadata: Metadata = {
  title: { absolute: `Learn product judgment — ${SITE_NAME}` },
  description:
    'A free product management curriculum told as illustrated stories. Each lesson ' +
    'is one real product decision in about eight minutes, and partway through, ' +
    'the call is yours.',
  alternates: alternatesFor('/'),
};

/**
 * The questions a visitor arrives with. ONE ARRAY, TWO CONSUMERS: the section
 * at the foot of the page and the FAQPage structured data. Google requires the
 * marked-up answers to be visible, so sharing the array makes that structural.
 */
const FAQS = [
  {
    q: 'What is The Product Manager’s Codex?',
    a: 'A free product management curriculum in which every lesson is a short illustrated story. ' +
      'A situation is set up, the evidence complicates it, and partway through you make the call ' +
      'yourself. Then the story shows what actually happened and names the principle behind it.',
  },
  {
    q: 'Is it free, and do I need an account?',
    a: 'Every published lesson is free to read and no account is required. There is no paywall, ' +
      'no sign-up wall and no email gate; a lesson opens straight from a link.',
  },
  {
    q: 'Who is it for?',
    a: 'Anyone making product decisions: new product managers, engineers and designers moving into ' +
      'product, and experienced PMs who want the underlying judgment named rather than frameworks recited. ' +
      'Lessons are graded from Foundations through to Practitioner.',
  },
  {
    q: 'What does a lesson actually teach?',
    a: 'One transferable idea, arrived at through a decision rather than stated up front: survivorship ' +
      'bias, jobs to be done, opportunity cost and so on. You commit to a call before you are told, ' +
      'which is what makes the idea stick.',
  },
  {
    q: 'How long does a lesson take?',
    a: 'About eight minutes. Lessons stand alone, so read them in any order, and your place in one is ' +
      'remembered if you leave partway.',
  },
  {
    q: 'Who writes it?',
    a: 'Pavan Chaudhari, a product manager. The curriculum is written by hand, lesson by lesson; the ' +
      'illustrations are made once and reused, which is why the same four people recur throughout.',
  },
] as const;

export default async function HomePage() {
  // In parallel: two reads with nothing to do with each other.
  const [index, { all: testimonials, featured }] = await Promise.all([
    getLibraryIndex(READ_AS_ANYONE),
    getTestimonials(READ_AS_ANYONE),
  ]);
  const first = index.lessons[0] ?? null;
  const published = index.totalLessons;
  const avgMinutes = index.lessons.length
    ? Math.round(index.lessons.reduce((t, l) => t + l.minutes, 0) / index.lessons.length)
    : 8;
  const start = first ? { href: lessonPath(first), label: `Start lesson ${String(first.displayNumber).padStart(2, '0')}` } : null;

  /*
   * The site's structured data, as one graph. The homepage DEFINES the shared
   * entities (site, author, course with real counts); lesson pages reference the
   * same @ids, so the library resolves to one Person and one Course.
   */
  const schema = graph(
    websiteEntity(),
    authorEntity(),
    courseEntity({ lessons: published, minutes: index.lessons.reduce((t, l) => t + l.minutes, 0) }),
    faqEntity(FAQS.map((f) => ({ q: f.q, a: f.a }))),
  );

  return (
    <div className="site">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(schema) }} />
      <SiteHeader current="home" start={start} />

      <main id="main">
        {/* ------------------------------------------------------------ hero */}
        <div className="s-hero">
          <div className="s-wrap s-hero-in">
            <div>
              <p className="s-label s-up">Free · {published} illustrated lessons · No sign-up</p>
              <h1 className="s-up" style={{ '--i': 1 } as React.CSSProperties}>
                Product judgment, one <em>illustrated story</em> at a time.
              </h1>
              <p className="s-lede s-up" style={{ '--i': 2 } as React.CSSProperties}>
                Each lesson is a real product decision told as a short story. Halfway through, you make the call.
              </p>
              <div className="s-ctas s-up" style={{ '--i': 3 } as React.CSSProperties}>
                {start && (
                  <Link href={start.href} className="s-btn s-btn--cta">
                    {start.label}
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                  </Link>
                )}
                <a href="#lessons" className="s-btn s-btn--ghost">Browse lessons</a>
              </div>
              <div className="s-proof s-up" style={{ '--i': 4 } as React.CSSProperties}>
                <span><b>{published}</b> lessons</span>
                <span><b>~{avgMinutes}</b> min each</span>
                <span><b>1</b> decision per story</span>
              </div>
            </div>
            <div style={{ position: 'relative' }}>
              <HeroCast />
              {first && (
                <Link href={lessonPath(first)} className="s-play">
                  <span className="s-play-ico" aria-hidden>
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5.5v13l11-6.5z" /></svg>
                  </span>
                  <span><b>{first.title}</b><small>Lesson {String(first.displayNumber).padStart(2, '0')} · {first.minutes} min{first.depth ? ` · ${first.depth}` : ''}</small></span>
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* --------------------------------------------------------- library */}
        <section className="s-wrap" id="lessons" style={{ paddingTop: 24 }}>
          <Library lessons={index.lessons} shapes={index.shapes} pageSize={6} surface="home" />
        </section>

        {/* Social proof sits right after the library: a visitor has just seen
            what the lessons are and has only our word for them. Renders
            nothing until somebody is featured. */}
        <FeaturedVoices testimonials={featured} />

        {/* ----------------------------------------------------- how it works */}
        <section className="s-wrap s-sec" id="how">
          <h2 className="s-h2">Read the story. Then make the call.</h2>
          <p className="s-p">
            Every lesson follows the same shape, so your attention goes to the decision, not the format.
            A Judgment meter follows the story; your call moves it {`+${DECISION_BONUS.correct}`} or {DECISION_BONUS.incorrect}.
          </p>
          <div className="s-how">
            <figure className="s-beat" style={{ margin: 0 }}>
              <div className="s-beat-art">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="s-sc" src="/art/scenes/meeting-room-sm.webp" alt="" loading="lazy" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="s-w" style={{ left: '6%' }} src="/art/cast/maya/think.webp" alt="" loading="lazy" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="s-w" style={{ right: '6%' }} src="/art/cast/priya/worried.webp" alt="" loading="lazy" />
                <p className="s-cap">Churn is up four points. Priya needs to know why before the board asks.</p>
              </div>
              <figcaption className="s-beat-body"><b>A real situation</b><p>A product problem, told in illustrated scenes with the same four people.</p></figcaption>
            </figure>
            <figure className="s-beat" style={{ margin: 0 }}>
              <div className="s-beat-art">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="s-sc" src="/art/scenes/office-desk-cluster-sm.webp" alt="" loading="lazy" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="s-w" style={{ left: '8%' }} src="/art/cast/maya/happy.webp" alt="" loading="lazy" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="s-w" style={{ right: '6%' }} src="/art/cast/sam/pitch.webp" alt="" loading="lazy" />
                <p className="s-cap">412 responses. Average score 4.6. Top request: bulk export.</p>
              </div>
              <figcaption className="s-beat-body"><b>Evidence that misleads</b><p>The obvious read looks right. It usually isn&rsquo;t.</p></figcaption>
            </figure>
            <figure className="s-beat s-beat--call" style={{ margin: 0 }}>
              <div className="s-beat-art">
                <div className="s-mini"><b>A</b>Users who found it annoying</div>
                <div className="s-mini" data-on=""><b>B</b>Users who had already cancelled</div>
                <div className="s-mini"><b>C</b>Users on the free plan</div>
              </div>
              <figcaption className="s-beat-body"><b>Your call</b><p>Commit to an answer before you&rsquo;re told. Then see what happened, and the principle behind it.</p></figcaption>
            </figure>
          </div>
        </section>

        {/* ------------------------------------------------------------- cast */}
        <section className="s-wrap s-sec" id="cast">
          <h2 className="s-h2">Same office. Same four people.</h2>
          <p className="s-p">The cast carries across every lesson, so you learn the room as well as the idea. Click anyone to see their other reactions.</p>
          <CastGallery />
        </section>

        {/* ---------------------------------------------------------- volumes */}
        <section className="s-wrap s-sec" id="volumes">
          <h2 className="s-h2">Nine volumes, one curriculum.</h2>
          <p className="s-p">From how people think, to how products grow, to how companies win. The volumes with lessons are open now; the rest are being written.</p>
          <div className="s-vols">
            {index.volumes.map((v) => (
              <div className="s-vol" key={v.number} data-live={v.published > 0 ? '' : undefined}>
                <span className="s-vol-n">{String(v.number).padStart(2, '0')}</span>
                <div><b>{v.title}</b><span>{v.published > 0 ? `${v.published} lessons · Read now` : 'In writing'}</span></div>
              </div>
            ))}
          </div>
        </section>

        <TestimonialWall testimonials={testimonials} />

        {/* -------------------------------------------------------------- faq */}
        <section className="s-wrap s-sec" id="questions">
          <h2 className="s-h2">Questions</h2>
          <div className="s-faq">
            {FAQS.map((f) => (
              <div className="s-qa" key={f.q}><h3>{f.q}</h3><p>{f.a}</p></div>
            ))}
          </div>
        </section>

        {start && (
          <div className="s-wrap">
            <div className="s-final">
              <div>
                <h2>{avgMinutes} minutes. One real decision. Yours to make.</h2>
                <p>Start with the lesson most readers begin with.</p>
              </div>
              <Link href={start.href} className="s-btn s-btn--cta">{start.label} →</Link>
            </div>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
