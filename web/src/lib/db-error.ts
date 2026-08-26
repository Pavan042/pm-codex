/**
 * Turn a PostgREST error into something a human can act on.
 *
 * WHY THIS EXISTS. Every Supabase call in this codebase ended with
 * `if (error) throw error`, and a PostgREST error is a plain object rather than
 * an Error. Next.js renders it by stringifying, so a real failure reached the
 * screen as:
 *
 *     {code: ..., details: Null, hint: Null, message: ...}
 *
 * which names neither the code, the table, nor the operation. The actual error
 * behind that box was `PGRST303: JWT issued at future` — a transient clock skew
 * inside Supabase's own gateway, which retries away on its own. Perfectly
 * survivable, and completely unreadable.
 *
 * The failure mode is the interesting part: throwing a non-Error loses the
 * message precisely when you most need it, and it looks like a code fault when
 * it is an upstream blip.
 */

/** The shape PostgREST returns. Not an Error, which is the whole problem. */
type PostgrestErrorLike = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

/**
 * Codes that mean "ask again", not "this request is wrong".
 *
 * PGRST303 is `JWT issued at future`. With the new-style `sb_publishable_` and
 * `sb_secret_` keys the client never sends a JWT at all — Supabase's gateway
 * exchanges the key for one internally — so this is skew between their issuer
 * and their PostgREST, and nothing a caller can fix by changing the request.
 */
const TRANSIENT = new Set(['PGRST303', '08006', '08003', '57014', 'XX000']);

export function isTransientDbError(error: unknown): boolean {
  const e = error as PostgrestErrorLike | null;
  return Boolean(e?.code && TRANSIENT.has(e.code));
}

/**
 * Throw a readable Error for a failed Supabase call.
 *
 * `what` should name the operation the way a person would — "read the lesson
 * list", "publish lesson 33" — because the top of a stack trace in a server
 * component says almost nothing about which query died.
 */
export function throwDbError(error: unknown, what: string): never {
  const e = (error ?? {}) as PostgrestErrorLike;

  // A real Error already carries its message. Do not bury it in another one.
  if (error instanceof Error) throw error;

  const bits = [
    e.message?.trim(),
    e.details?.trim(),
    e.hint?.trim() ? `Hint: ${e.hint.trim()}` : null,
  ].filter(Boolean);

  const code = e.code ? ` [${e.code}]` : '';
  const transient = isTransientDbError(error)
    ? ' This one is transient — it is a clock or connection blip inside Supabase rather than a fault in this request, and it usually succeeds on a retry.'
    : '';

  const err = new Error(
    `Could not ${what}${code}. ${bits.join(' — ') || 'The database returned an error with no message.'}${transient}`,
  );
  // Kept so callers can branch without re-parsing the sentence above.
  (err as Error & { dbCode?: string }).dbCode = e.code ?? undefined;
  throw err;
}
