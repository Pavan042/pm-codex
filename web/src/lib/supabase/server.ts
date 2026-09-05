/**
 * Anon-key Supabase client for Server Components and Route Handlers.
 *
 * This is the client the learner-facing read path uses. It carries the user's
 * session from cookies, so RLS is doing the authorization — a draft lesson's
 * frames are invisible because the policy says so, not because a query filtered
 * them out.
 *
 * Session lives in cookies, not localStorage (M8 R2.3) — localStorage is
 * readable by any injected script.
 */
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './env';

const MISSING_ENV =
  'Supabase env vars missing. Fill in web/.env.local — you need the Project URL and ' +
  'the publishable key (or the legacy anon key) from Project Settings -> API.';

/**
 * The same anon key, with no session attached. For build time only.
 *
 * `generateStaticParams` runs during `next build`, where there is no HTTP
 * request — so `cookies()` is not merely empty, it throws, and the build fails
 * with "used cookies() inside generateStaticParams". A client that never asks
 * for cookies is the fix, and it is a faithful one rather than a workaround:
 * what a build needs to know is which lessons are public, and "public" is
 * precisely the question an anonymous session answers.
 *
 * NOT A WIDENING OF ACCESS. Same publishable key, same RLS, same rows an
 * unauthenticated reader would get. The only thing dropped is the session that
 * would have made those rows MORE visible, not less — so a draft cannot reach a
 * statically generated page by this route even if the person running the build
 * is signed in.
 *
 * `persistSession: false` because there is nowhere to persist to and nothing to
 * persist; without it the library reaches for storage that does not exist in
 * this context.
 */
export function createSupabaseBuildClient() {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) throw new Error(MISSING_ENV);
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const url = SUPABASE_URL;
  const key = SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) throw new Error(MISSING_ENV);

  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        // Called from a Server Component during render, where cookies are
        // read-only. Middleware refreshes the session instead; swallowing here
        // is the documented pattern, not a shortcut.
        try {
          toSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          /* no-op: see above */
        }
      },
    },
  });
}
