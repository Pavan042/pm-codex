import Link from 'next/link';

/**
 * The public site's header: homepage, catalogue and the 404s.
 *
 * One component so the copies cannot drift (they had: the homepage ran
 * how / lessons / volumes, the catalogue home / volumes / how). Section links
 * are written `/#how`, which jumps in place on the homepage and navigates home
 * from anywhere else.
 *
 * NOT ON THE READER. A lesson is a full-attention surface with its own exit.
 * No sign-in link either: accounts do not exist, and a link that leads nowhere
 * is worse than none.
 */
export function SiteHeader({
  current,
  start,
}: {
  current?: 'home' | 'lessons';
  /** The first lesson. No lesson published, no start button. */
  start?: { href: string; label: string } | null;
}) {
  return (
    <header className="s-nav">
      <div className="s-wrap s-nav-in">
        <Link href="/" className="s-brand" aria-current={current === 'home' ? 'page' : undefined}>
          <span className="s-faces" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element -- tiny static crops */}
            <span><img src="/art/cast/maya/happy.webp" alt="" /></span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span><img src="/art/cast/dev/happy.webp" alt="" /></span>
          </span>
          <span className="s-word">The PM Codex</span>
        </Link>
        <nav className="s-navlinks" aria-label="Main">
          <Link href="/lessons" aria-current={current === 'lessons' ? 'page' : undefined}>Lessons</Link>
          <Link href="/#how" className="s-wide">How it works</Link>
          <Link href="/#volumes" className="s-wide">Volumes</Link>
        </nav>
        <span className="s-nav-sp" />
        {start && (
          <Link href={start.href} className="s-btn s-btn--cta s-btn--sm">{start.label}</Link>
        )}
      </div>
    </header>
  );
}
