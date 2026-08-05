/**
 * Service-role Supabase client — SERVER ONLY.
 *
 * M8 R2.1-R2.2. This key bypasses Row Level Security completely. Every policy
 * verified in the schema is irrelevant to a request made with it, so a leak is
 * total: every learner's journal, every unpublished lesson, every response.
 *
 * Three layers stop that here, in increasing order of how much they actually
 * help:
 *
 *   1. The env var is not prefixed NEXT_PUBLIC_, so Next.js will not inline it
 *      into the browser bundle.
 *   2. `import 'server-only'` makes a client-side import a BUILD error rather
 *      than a runtime surprise. This is the one that matters — it fails on your
 *      machine instead of in production.
 *   3. The runtime guard below, for anywhere the first two are somehow bypassed.
 *
 * Only the CMS and Storage uploads need this. The learner read path uses the
 * anon key and relies on RLS, which is the entire point of the RLS design.
 */
import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { readSecretKey, SUPABASE_URL } from './env';

export function createAdminClient() {
  if (typeof window !== 'undefined') {
    throw new Error(
      'createAdminClient() was called in the browser. The secret / service-role ' +
        'key bypasses RLS; it must never reach client code.',
    );
  }

  const url = SUPABASE_URL;
  const key = readSecretKey();

  if (!url) throw new Error('NEXT_PUBLIC_SUPABASE_URL is not set');
  if (!key) {
    throw new Error(
      'No secret key set (SUPABASE_SECRET_KEY, or legacy SUPABASE_SERVICE_ROLE_KEY). ' +
        'It is only needed for CMS writes and Storage uploads — if you are reading ' +
        'lessons, use the publishable client in server.ts instead.',
    );
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
