import Link from 'next/link';
import { isCmsOpen } from '@/lib/cms';

/**
 * Header and footer for the public pages — the homepage and the catalogue.
 *
 * NOT used by the reader at `/lessons/[id]`. A reader is a full-attention
 * surface: it already carries its own back link and a completion screen, and a
 * persistent site nav above a 16-frame story is one more thing competing with
 * the frame the learner is meant to be looking at.
 */
export function SiteHeader({ active }: { active?: 'lessons' } = {}) {
  return (
    <header className="sticky top-0 z-20 border-b border-edge/70 bg-stage/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-6">
        <Link href="/" className="display text-[15px] text-ink transition-colors hover:text-accent">
          The Product Manager&apos;s Codex
        </Link>
        <nav className="flex items-center gap-1 text-sm">
          <Link
            href="/lessons"
            className={`rounded-md px-3 py-1.5 transition-colors hover:bg-white/5 hover:text-ink ${
              active === 'lessons' ? 'text-ink' : 'text-dim'
            }`}
          >
            Lessons
          </Link>
        </nav>
        {/* Deliberately no sign-in link: auth is M3 and does not exist, and a nav
            item that leads nowhere is worse than an absent one. */}
        {isCmsOpen() && (
          <Link
            href="/cms"
            className="ml-auto text-sm text-dim transition-colors hover:text-ink"
            title="Authoring. Local only — the CMS has no authentication yet."
          >
            CMS →
          </Link>
        )}
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-edge/70">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-dim">
        <span>The Product Manager&apos;s Codex — product judgment, one illustrated story at a time.</span>
        <Link href="/setup" className="transition-colors hover:text-ink">
          Setup check
        </Link>
      </div>
    </footer>
  );
}
