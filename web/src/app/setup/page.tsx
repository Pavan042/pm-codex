import Link from 'next/link';
import { getCounts } from '@/lib/lessons';
import { isConfigured } from '@/lib/supabase/env';

/**
 * `noindex`, alongside the `robots.txt` disallow.
 *
 * The disallow stops this page being CRAWLED; it does not stop it being
 * INDEXED. A URL that is linked from anywhere can still surface as a bare
 * result with no description — and because the robots rule forbids fetching it,
 * a crawler never reads the page to learn it was unwelcome. This header is what
 * actually removes it, and it is reached because the footer of every reader
 * page links here.
 *
 * `follow` stays on: the only outbound links are back into the site, and there
 * is no reason to strand them.
 */
export const metadata = {
  title: 'Setup check',
  robots: { index: false, follow: true },
};

/**
 * Setup / health page. Not a product screen — it exists so the first thing you
 * do with the app tells you whether the database connection and RLS actually
 * work, before any UI is built on top of that assumption.
 *
 * It was `/` until the real homepage landed, and it was MOVED rather than
 * deleted: it is still the only page that proves the database connection works
 * at all, and every other page treats a failed read as "nothing published yet".
 */
export default async function SetupPage() {
  const configured = isConfigured();

  let counts: Record<string, number | string> | null = null;
  let failure: string | null = null;

  if (configured) {
    try {
      counts = await getCounts();
    } catch (e) {
      failure = e instanceof Error ? e.message : String(e);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-16 font-sans">
      <p className="mb-2 text-xs uppercase tracking-[0.14em] text-accent">
        The Product Manager&apos;s Codex
      </p>
      <h1 className="mb-3 text-2xl font-semibold text-ink">Setup check</h1>
      <p className="mb-8 text-sm text-dim/70">
        <Link href="/" className="text-accent hover:underline">
          ← Back to the site
        </Link>
      </p>

      {!configured && (
        <div className="rounded-lg border border-warn/30 bg-warn/10 p-5 text-sm leading-relaxed text-warn">
          <p className="mb-3 font-semibold">Your Supabase keys aren&apos;t filled in yet.</p>
          <p className="mb-3">
            Open <code className="rounded bg-ink/[0.06] px-1.5 py-0.5">web/.env.local</code> and
            replace two placeholders: <code>NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
            <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>. Both are in the Supabase dashboard
            under <em>Project Settings → API Keys</em> — the URL is on the API page, and the
            publishable key is the one starting <code>sb_publishable_</code>.
          </p>
          <p className="mb-3 text-warn/80">
            Then <strong>restart the dev server</strong> — Next.js reads environment variables at
            boot, not per request, so saving alone won&apos;t change this page. Stop it with{' '}
            <code>Ctrl+C</code> and run <code>npm run dev</code> again.
          </p>
          <p className="text-warn/80">
            Leave <code>SUPABASE_SECRET_KEY</code> empty. Nothing on the learner path needs it, and
            it bypasses every RLS policy you just verified.
          </p>
        </div>
      )}

      {failure && (
        <div className="rounded-lg border border-error/40 bg-error/10 p-5 text-sm text-error">
          <p className="mb-2 font-semibold">Connected, but the query failed.</p>
          <pre className="overflow-x-auto whitespace-pre-wrap text-xs text-error/80">
            {failure}
          </pre>
        </div>
      )}

      {counts && (
        <>
          <table className="w-full border-collapse text-sm">
            <tbody>
              {Object.entries(counts).map(([table, n]) => (
                <tr key={table} className="border-t border-edge">
                  <td className="py-2.5 text-dim">{table}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-ink">
                    {String(n)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-6 space-y-3 text-xs leading-relaxed text-dim/70">
            <p>
              Read with the publishable key and <strong>no signed-in user</strong>, so these are
              the counts an anonymous visitor can see.
            </p>
            <p>
              <strong className="text-ink">Non-zero is the correct result now.</strong> These
              six tables are the curriculum spine and the shared artwork index — a table of
              contents, not learner data — and{' '}
              <code>db/migrations/002-add-lesson-visibility.sql</code> granted anonymous reads on
              them so a crawler or a not-yet-signed-up reader can navigate to a lesson at all. A{' '}
              <strong className="text-ink">zero here means something is wrong</strong>: either
              the seed never ran, or that migration did not.
            </p>
            <p>
              One caveat on <span className="text-dim">lessons</span>: it counts only rows that
              are <code>published</code> <em>and</em> <code>public</code>, because that is the whole
              anon policy. A draft, or a published members-only lesson, is invisible from here by
              design and is not missing.
            </p>
            <p>
              What is <em>not</em> listed is the point of the list. The seven learner tables —{' '}
              <code>users</code>, <code>user_progress</code>, <code>lesson_responses</code>,{' '}
              <code>concept_tracker</code>, <code>knowledge_graph</code>, <code>revision_cards</code>,{' '}
              <code>journal</code> — have no anon policy at all, which is M8 R4.2. This page cannot
              prove that; the verification query at the foot of migration 002 can, and it must
              return zero rows.
            </p>
          </div>
        </>
      )}
    </main>
  );
}
