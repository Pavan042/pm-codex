import Image from 'next/image';
import Link from 'next/link';
import { SiteHeader } from './site-header';
import { SiteFooter } from './site-footer';

/**
 * The v5 404, shared by the site-wide `app/not-found.tsx` and the lesson one.
 *
 * Written as a scene from the book rather than an error box: the empty office
 * after hours, Maya looking for something that is not there. The caption is the
 * narration note the player uses, so even this page reads as part of the story.
 *
 * Static on purpose. A not-found boundary renders without route params, and
 * nothing here needs the database, so it costs nothing to serve a thousand
 * guessed URLs.
 */
export function NotFoundPanel({
  title, children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="site">
      <SiteHeader />
      <main id="main" className="s-wrap">
        <section className="s-nf" aria-labelledby="nf-title">
          <Image
            className="s-nf-scene"
            src="/art/scenes/office-empty-evening.webp"
            alt=""
            fill
            sizes="(max-width: 1240px) 100vw, 1176px"
            priority
          />
          <Image
            className="s-nf-maya"
            src="/art/cast/maya/worried.webp"
            alt=""
            width={240}
            height={680}
            unoptimized
          />
          <p className="s-nf-note">Later that evening. The office was empty.</p>
          <div className="s-nf-copy">
            <h1 id="nf-title">{title}</h1>
            {children}
            <div className="s-ctas">
              <Link className="s-btn s-btn--cta" href="/lessons">
                All lessons
                <svg viewBox="0 0 16 16" aria-hidden>
                  <path d="M3 8h9.5M8.5 3.5 13 8l-4.5 4.5" fill="none" stroke="currentColor"
                        strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
              <Link className="s-btn s-btn--ghost" href="/">Back to the homepage</Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
