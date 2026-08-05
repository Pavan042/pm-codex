/**
 * Supabase credentials, resolved once.
 *
 * Supabase replaced its original key pair with a new one, and both still work:
 *
 *   anon          -> publishable   (`sb_publishable_...`)  safe in a browser
 *   service_role  -> secret        (`sb_secret_...`)       bypasses RLS entirely
 *
 * The client libraries do not inspect the format — the key is passed through as
 * a header — so either generation works with the same code. This module prefers
 * the new names and falls back to the legacy ones so a project created before
 * the change keeps working.
 *
 * The security property is unchanged and worth restating: the publishable key
 * is safe *because* RLS is enforced, not instead of it. Supabase's own dashboard
 * says as much — "safe to use in a browser if you have enabled Row Level
 * Security". The zero-row coverage query is what earns that.
 */

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';

/** Browser-safe key. New name first, legacy second. */
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  '';

/** Server-only key. Never expose. Read lazily — see admin.ts. */
export function readSecretKey() {
  return process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
}

/**
 * `.env.local` ships with placeholders, so "set" is not the same as "filled in".
 * Treating a placeholder as configured produces a wall of `fetch failed` errors
 * instead of "add your keys", which is the wrong thing to show someone whose
 * next action is to paste two values.
 */
export function isConfigured() {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return false;
  if (SUPABASE_URL.includes('YOUR-PROJECT')) return false;
  if (/^your-/.test(SUPABASE_PUBLISHABLE_KEY)) return false;
  return true;
}
