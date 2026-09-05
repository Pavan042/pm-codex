/**
 * Where "back" goes when you leave a lesson.
 *
 * A lesson can be arrived at from the homepage, from the catalogue, or cold
 * from a search result, and the back control used to say "All lessons" and go
 * to /lessons in all three cases — so a reader who opened a lesson from the
 * homepage was silently moved somewhere they had never been.
 *
 * The lesson page itself cannot answer this. It is prerendered and cached for
 * everyone (`generateStaticParams` + `revalidate`), so it must not read a query
 * string, and `document.referrer` does not update across Next's client-side
 * navigations. So the listing page records itself as it is visited, and the
 * player reads that back after mount. Nothing here runs during render.
 */

const KEY = 'cx:return';

export type ReturnTo = { href: string; label: string };

/**
 * The only pages a lesson returns to, and what the back control calls each one.
 *
 * An allow-list rather than "whatever page came before": returning to another
 * lesson, or to a CMS screen, is not what the control promises. Anything not
 * listed here leaves the player on its own default.
 */
const LISTINGS: Record<string, string> = {
  '/': 'Home',
  '/lessons': 'All lessons',
};

/** Record a listing page as the place a lesson opened from it should return to. */
export function rememberListing(pathname: string, search = ''): void {
  const label = LISTINGS[pathname];
  if (!label || typeof window === 'undefined') return;
  try {
    // The search string comes along so the catalogue's volume/arc filters
    // survive the round trip — coming back to an unfiltered list after
    // filtering is its own small version of this same bug.
    const value: ReturnTo = { href: pathname + search, label };
    window.sessionStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // Private-mode Safari and blocked storage: the default back target is
    // still correct, just less specific. Never worth throwing over.
  }
}

/**
 * The remembered listing page, or null if there is none to trust.
 *
 * The parsed value is cached against the raw string because this is a
 * `useSyncExternalStore` snapshot: returning a freshly built object on every
 * call would tell React the store changed on every render, and it would loop.
 */
let cachedRaw: string | null = null;
let cachedValue: ReturnTo | null = null;

export function readReturn(): ReturnTo | null {
  if (typeof window === 'undefined') return null;

  let raw: string | null;
  try {
    raw = window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (raw === cachedRaw) return cachedValue;

  cachedRaw = raw;
  cachedValue = parse(raw);
  return cachedValue;
}

function parse(raw: string | null): ReturnTo | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ReturnTo>;
    if (typeof parsed?.href !== 'string') return null;
    // Re-derive the label from the path rather than trusting what was stored,
    // and drop anything that is not a same-origin listing route.
    const path = parsed.href.split('?')[0];
    const label = LISTINGS[path];
    if (!label || !parsed.href.startsWith('/') || parsed.href.startsWith('//')) return null;
    return { href: parsed.href, label };
  } catch {
    return null;
  }
}

/**
 * `useSyncExternalStore`'s subscribe half.
 *
 * `storage` fires only for OTHER tabs, which is exactly the honest answer here:
 * within one tab the value is written on a listing page and read on a lesson
 * page, and the navigation between them remounts the reader either way.
 */
export function subscribeReturn(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
}

/** The server's snapshot: it cannot see sessionStorage, so there is nothing. */
export function serverReturn(): ReturnTo | null {
  return null;
}
