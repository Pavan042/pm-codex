import Link from 'next/link';
import { assertCmsOpen } from '@/lib/cms';

export const metadata = { title: 'CMS — The Product Manager\'s Codex' };

// Nothing in the CMS may be statically cached: it is a view of live editorial
// state, and a cached draft list is a lie the moment anything is published.
export const dynamic = 'force-dynamic';

export default function CmsLayout({ children }: { children: React.ReactNode }) {
  assertCmsOpen();

  return (
    <div className="min-h-screen bg-stage text-ink">
      <header className="border-b border-edge bg-chrome/60 backdrop-blur sticky top-0 z-20">
        <div className="mx-auto max-w-7xl px-6 h-14 flex items-center gap-6">
          <Link href="/cms" className="display text-ink text-[15px]">Codex CMS</Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link href="/cms" className="px-3 py-1.5 rounded-md text-dim hover:text-ink hover:bg-white/5 transition-colors">
              Lessons
            </Link>
            <Link href="/cms/new" className="px-3 py-1.5 rounded-md text-dim hover:text-ink hover:bg-white/5 transition-colors">
              New lesson
            </Link>
            <Link href="/cms/scenes" className="px-3 py-1.5 rounded-md text-dim hover:text-ink hover:bg-white/5 transition-colors">
              Scenes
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
