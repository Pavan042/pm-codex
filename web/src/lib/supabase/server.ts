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
import { cookies } from 'next/headers';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './env';

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const url = SUPABASE_URL;
  const key = SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      'Supabase env vars missing. Fill in web/.env.local — you need the Project URL and ' +
        'the publishable key (or the legacy anon key) from Project Settings -> API.',
    );
  }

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
