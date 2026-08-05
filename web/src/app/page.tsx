import { getCounts } from '@/lib/lessons';
import { isConfigured } from '@/lib/supabase/env';

/**
 * Setup / health page. Not a product screen — it exists so the first thing you
 * do with the app tells you whether the database connection and RLS actually
 * work, before any UI is built on top of that assumption.
 */
export default async function Home() {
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
      <p className="mb-2 text-xs uppercase tracking-[0.14em] text-violet-400">
        The Product Manager&apos;s Codex
      </p>
      <h1 className="mb-8 text-2xl font-semibold text-zinc-100">Setup check</h1>

      {!configured && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-5 text-sm leading-relaxed text-amber-200">
          <p className="mb-3 font-semibold">Your Supabase keys aren&apos;t filled in yet.</p>
          <p className="mb-3">
            Open <code className="rounded bg-black/40 px-1.5 py-0.5">web/.env.local</code> and
            replace two placeholders: <code>NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
            <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>. Both are in the Supabase dashboard
            under <em>Project Settings → API Keys</em> — the URL is on the API page, and the
            publishable key is the one starting <code>sb_publishable_</code>.
          </p>
          <p className="mb-3 text-amber-200/70">
            Then <strong>restart the dev server</strong> — Next.js reads environment variables at
            boot, not per request, so saving alone won&apos;t change this page. Stop it with{' '}
            <code>Ctrl+C</code> and run <code>npm run dev</code> again.
          </p>
          <p className="text-amber-200/70">
            Leave <code>SUPABASE_SECRET_KEY</code> empty. Nothing on the learner path needs it, and
            it bypasses every RLS policy you just verified.
          </p>
        </div>
      )}

      {failure && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-5 text-sm text-red-200">
          <p className="mb-2 font-semibold">Connected, but the query failed.</p>
          <pre className="overflow-x-auto whitespace-pre-wrap text-xs text-red-200/80">
            {failure}
          </pre>
        </div>
      )}

      {counts && (
        <>
          <table className="w-full border-collapse text-sm">
            <tbody>
              {Object.entries(counts).map(([table, n]) => (
                <tr key={table} className="border-t border-zinc-800">
                  <td className="py-2.5 text-zinc-400">{table}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-zinc-100">
                    {String(n)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-6 space-y-3 text-xs leading-relaxed text-zinc-500">
            <p>
              Read with the publishable key and <strong>no signed-in user</strong>, so these are
              the counts an anonymous visitor can see.
            </p>
            <p>
              <strong className="text-zinc-300">All zeros is the correct result.</strong> Every
              select policy in the schema is granted <code>to authenticated</code>, so an
              anonymous session gets no rows from any table — including the shared{' '}
              <span className="text-zinc-400">scenes</span> and{' '}
              <span className="text-zinc-400">cast_members</span>. That is M8 R4.2&apos;s
              anonymous-reads-nothing requirement, and seeing it here means RLS is genuinely
              enforced rather than merely configured.
            </p>
            <p>
              To see real counts the request needs a signed-in user, which is the onboarding flow
              in M3. Until then, verify seed data in the Supabase SQL editor — it runs as{' '}
              <code>postgres</code> and bypasses RLS, which is exactly why it disagrees with this
              page.
            </p>
          </div>
        </>
      )}
    </main>
  );
}
