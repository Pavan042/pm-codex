import Link from 'next/link';
import { Shelf } from '@/components/home/shelf';
import { getLibraryIndex } from '@/lib/codex/library';
import '@/components/home/home.css';

export const metadata = {
  title: 'All lessons — The Product Manager\'s Codex',
  description: 'Every published lesson, filterable by the shape of the story.',
};

export const revalidate = 300;

/**
 * The catalogue.
 *
 * Deliberately the same shelf component the homepage uses, rather than a second
 * browse UI with its own filters. The previous catalogue filtered by volume and
 * difficulty as well as shape; the redesign's filter row is shape only, and
 * running two different browse surfaces means every future change to a card has
 * to be made twice. Depth is still on every card as a badge.
 */
export default async function LessonsPage() {
  const index = await getLibraryIndex();

  return (
    <main className="hm">
      <div className="hm-shell">
        <nav className="hm-nav hm-pad">
          <div className="hm-brand">
            <span className="hm-mark" aria-hidden>C</span>
            <Link href="/" className="hm-wordmark">The PM Codex</Link>
          </div>
          <div className="hm-navlinks">
            <Link href="/">Home</Link>
            <Link href="/#volumes">Volumes</Link>
            <Link href="/#how">How scoring works</Link>
          </div>
        </nav>

        <div className="hm-head hm-pad">
          <div>
            <span className="hm-chip">{index.totalLessons} published</span>
            <h1 className="hm-h1">Every lesson.</h1>
          </div>
          <div>
            <p className="hm-standfirst">
              Each one is a single real product decision, told in frames. Filter by the
              shape of the story — an investigation reads differently from a dilemma.
            </p>
          </div>
        </div>

        <Shelf lessons={index.lessons} shapes={index.shapes} />

        <footer className="hm-footer hm-pad">
          <span>The PM Codex — product judgment, one illustrated story at a time.</span>
          <Link href="/setup">Setup check</Link>
        </footer>
      </div>
    </main>
  );
}
