import { getCounts } from '@/lib/lessons';

/**
 * Setup / health page. Not a product screen — it exists so the first thing you
 * do with the app tells you whether the database connection and RLS actually
 * work, before any UI is built on top of that assumption.
 */
export default async function Home() {
  // "Set" is not the same as "filled in". .env.local ships with placeholders, so
  // checking only for presence turns a clear "add your keys" message into six
  // cryptic `fetch failed` rows — which is exactly the wrong thing to show
  // someone whose next action is to paste two values.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
  const placeholder = url.includes('YOUR-PROJECT') || anon.startsWith('your-');
  const configured = !!url && !!anon && !placeholder;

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
            replace the two placeholder values with your Project URL and anon key. Both are in the
            Supabase dashboard under <em>Project Settings → API</em>. Save the file — the dev
            server picks it up on its own.
          </p>
          <p className="text-amber-200/70">
            Leave <code>SUPABASE_SERVICE_ROLE_KEY</code> empty. Nothing on the learner path needs
            it, and it bypasses every RLS policy you just verified.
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
          <p className="mt-6 text-xs leading-relaxed text-zinc-500">
            Read with the anon key through RLS, so these are the counts an ordinary visitor can
            see. <span className="text-zinc-400">lessons</span> reading 0 while{' '}
            <span className="text-zinc-400">scenes</span> and{' '}
            <span className="text-zinc-400">cast_members</span> return rows is the correct result
            right now — nothing is published yet, and the frame policy hides unpublished lessons.
          </p>
        </>
      )}
    </main>
  );
}
