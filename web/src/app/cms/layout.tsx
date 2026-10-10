import Link from 'next/link';
import { assertCmsOpen } from '@/lib/cms';

/**
 * The CMS names itself.
 *
 * A nested template overrides the root one, so a page here reads
 * "Scenes — Codex CMS" rather than picking up the reader-facing site name.
 * The pages below it therefore set a bare noun and nothing repeats: before
 * this, each page carried its own "— Codex CMS" AND inherited the root
 * template, so the tab read a suffix twice.
 */
export const metadata = {
  title: { default: 'Codex CMS', template: '%s — Codex CMS' },
  /*
   * `noindex, nofollow` on the whole authoring surface.
   *
   * On the layout rather than page by page, so a CMS screen added later
   * inherits it and cannot be the one that leaks. `robots.txt` disallows /cms
   * as well, but a disallow only prevents crawling — an indexed URL needs this
   * header to be removed, and a rule a crawler is forbidden to fetch is a rule
   * it never reads.
   *
   * `nofollow` too, unlike /setup: these pages link to every draft lesson by
   * id, and those are URLs no crawler should be handed.
   */
  robots: { index: false, follow: false },
};

// Nothing in the CMS may be statically cached: it is a view of live editorial
// state, and a cached draft list is a lie the moment anything is published.
export const dynamic = 'force-dynamic';

export default function CmsLayout({ children }: { children: React.ReactNode }) {
  assertCmsOpen();

  return (
    <div className="min-h-screen bg-stage text-ink">
      <header className="border-b border-edge bg-chrome/60 backdrop-blur sticky top-0 z-20">
        <div className="mx-auto max-w-7xl px-6 h-14 flex items-center gap-6">
          {/* The reader's mark, so the two surfaces are visibly the same product.
              Amber on ink, exactly as the homepage nav draws it. */}
          <Link href="/cms" className="flex items-center gap-2.5 text-ink">
            <span
              aria-hidden
              className="grid h-[30px] w-[30px] place-items-center rounded-[9px] bg-ink text-[14px] font-extrabold"
              style={{ color: 'var(--amber)' }}
            >
              C
            </span>
            <span className="display text-[17px]">Codex CMS</span>
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link href="/cms" className="px-3 py-1.5 rounded-md text-dim hover:text-ink hover:bg-ink/5 transition-colors">
              Lessons
            </Link>
            <Link href="/cms/new" className="px-3 py-1.5 rounded-md text-dim hover:text-ink hover:bg-ink/5 transition-colors">
              New lesson
            </Link>
            <Link href="/cms/scenes" className="px-3 py-1.5 rounded-md text-dim hover:text-ink hover:bg-ink/5 transition-colors">
              Scenes
            </Link>
            <Link href="/cms/testimonials" className="px-3 py-1.5 rounded-md text-dim hover:text-ink hover:bg-ink/5 transition-colors">
              Testimonials
            </Link>
            <Link href="/cms/audit" className="px-3 py-1.5 rounded-md text-dim hover:text-ink hover:bg-ink/5 transition-colors">
              Layout audit
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="eyebrow">No auth yet · local only</span>
            <Link href="/" className="text-sm text-dim hover:text-ink transition-colors">
              View site →
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
    </div>
  );
}
