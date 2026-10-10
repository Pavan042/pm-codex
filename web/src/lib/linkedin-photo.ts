/**
 * Getting a face out of a LinkedIn profile URL — honestly.
 *
 * READ THIS BEFORE TRUSTING THE BUTTON. There is no supported way to turn a
 * public LinkedIn profile URL into that person's photo. Three separate things
 * are in the way, and none of them is a bug to route around:
 *
 *   1. LinkedIn serves an authentication wall to logged-out requests. A plain
 *      GET of `linkedin.com/in/<handle>` typically answers 999 (their own
 *      non-standard "go away" status), 403, or a redirect to /authwall whose
 *      HTML contains no `og:image` at all. Occasionally — for some profiles,
 *      from some IPs, for a while — it answers with real Open Graph tags. That
 *      inconsistency is why this is a "try it" button and not a pipeline step.
 *   2. Their Terms of Service prohibit scraping. This module therefore does
 *      exactly one unauthenticated GET of a URL a human pasted, reads the
 *      metadata tags a page publishes for exactly this purpose, and gives up on
 *      the first refusal. It does not retry, spoof a session, follow the wall,
 *      or walk a profile. If that is still more than you want the site doing,
 *      use the upload field and never press the button.
 *   3. Photo URLs on `media.licdn.com` are signed and EXPIRE, usually within
 *      weeks. So even a successful fetch must not be stored as a URL and
 *      hotlinked — the picture would silently become a broken image later.
 *      Everything this returns is BYTES, for the caller to put in our own
 *      bucket.
 *
 * WHAT ACTUALLY WORKS, in the order the CMS offers it:
 *
 *   upload a file        always works, and is what to do.
 *   paste an image URL   works whenever the picture is publicly readable —
 *                        including a `media.licdn.com` URL copied out of a
 *                        browser, because we download it rather than link it.
 *   paste the profile    best effort. Usually fails, says why, and the other
 *                        two paths are right there.
 *
 * The failure messages below are long on purpose. A button that says only
 * "could not fetch" invites a second and third press.
 */
import 'server-only';

/** What every path here produces: bytes we can store, plus what they are. */
export type FetchedImage = {
  bytes: Buffer;
  mimeType: string;
  ext: string;
  /** The URL the bytes actually came from, for the CMS to report. */
  from: string;
};

/**
 * 4 MB. A profile photo is tens of kilobytes; anything past this is either the
 * wrong URL or something that should not be streamed into a Server Action's
 * memory. Enforced twice — on the declared length and again on what arrived —
 * because `Content-Length` is a claim.
 */
const MAX_BYTES = 4 * 1024 * 1024;

/** Ten seconds. A fetch that has not answered by then is a wall, not a slow CDN. */
const TIMEOUT_MS = 10_000;

/**
 * A browser-ish Accept and UA.
 *
 * NOT an attempt to defeat anything: a bare `node-fetch`-style request is
 * refused by a great many CDNs by default, including for images that are
 * genuinely public, and the point is to fetch a picture the pasting human can
 * already see in their own browser. LinkedIn's wall is not affected by this
 * either way — it keys off the absence of a session.
 */
const HEADERS = {
  'user-agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ' +
    'Chrome/124.0 Safari/537.36',
  accept: 'text/html,application/xhtml+xml,image/avif,image/webp,image/png,image/jpeg,*/*',
  'accept-language': 'en-GB,en;q=0.9',
} as const;

export function isLinkedInProfileUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return /(^|\.)linkedin\.com$/i.test(u.hostname) && /\/(in|pub)\//i.test(u.pathname);
  } catch {
    return false;
  }
}

/**
 * Magic-byte sniff, and the reason this module has its own copy.
 *
 * `sniffImage` in lib/images/scenes.ts carries a note saying its input comes
 * from "one pinned provider endpoint" and that a bring-your-own-image path
 * would need revisiting. This IS that path, so the check lives here with the
 * risk it is actually guarding:
 *
 *   SVG IS NOT IN THE LIST, and that is the whole point. An SVG is a document
 *   that can carry script, and it is the one image format that turns "we let
 *   someone upload a picture" into a stored-XSS question. It fails this sniff
 *   because it has no magic bytes at all.
 *
 * The content type a server declares is a claim; these twelve bytes are
 * evidence. What gets stored is our own sniffed type, and /api/art serves it
 * with `X-Content-Type-Options: nosniff`, so a file cannot be re-interpreted
 * as something executable on the way out either.
 */
export function sniffImageBytes(bytes: Buffer): { mimeType: string; ext: string } | null {
  if (bytes.length < 12) return null;
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mimeType: 'image/png', ext: 'png' };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }
  if (
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
    bytes.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }
  return null;
}

async function get(url: string): Promise<Response> {
  return fetch(url, {
    headers: HEADERS,
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store',
  });
}

/**
 * Download one image URL into memory, refusing anything that is not an image.
 *
 * Public because pasting a direct image URL is the second-best path and does
 * not go anywhere near LinkedIn's HTML.
 */
export async function downloadImage(url: string): Promise<FetchedImage> {
  let res: Response;
  try {
    res = await get(url);
  } catch (e) {
    const why = e instanceof Error && e.name === 'TimeoutError' ? 'timed out' : 'could not be reached';
    throw new Error(`That image URL ${why}. Check the address, or upload the file instead.`);
  }

  if (!res.ok) {
    throw new Error(
      `That URL answered ${res.status}. If it is a LinkedIn photo link, it has probably ` +
        'expired — those URLs are signed and short-lived. Open the profile, right-click ' +
        'the photo, copy the image address again, and paste the fresh one.',
    );
  }

  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > MAX_BYTES) {
    throw new Error(`That file is ${(declared / 1e6).toFixed(1)} MB. The limit is 4 MB.`);
  }

  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.byteLength > MAX_BYTES) {
    throw new Error(`That file is ${(bytes.byteLength / 1e6).toFixed(1)} MB. The limit is 4 MB.`);
  }

  const sniffed = sniffImageBytes(bytes);
  if (!sniffed) {
    throw new Error(
      'Those bytes are not a PNG, JPEG or WebP — nothing was stored. If the URL opens a ' +
        'web page rather than the picture itself, this is the page. Right-click the photo ' +
        'and copy the image address.',
    );
  }

  return { ...sniffed, bytes, from: res.url || url };
}

/**
 * Pull `og:image` (or `twitter:image`) out of a page's head.
 *
 * A regex rather than a parser because the target is two fixed meta tags in the
 * first few kilobytes of a document, and adding an HTML parser to the
 * dependency tree to read them would be the larger mistake. Both attribute
 * orders are accepted, since pages emit them either way round.
 */
function metaImage(html: string): string | null {
  const patterns = [
    /<meta[^>]+property=["'](?:og:image(?::secure_url)?)["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["'](?:og:image(?::secure_url)?)["']/i,
    /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
  ];
  for (const p of patterns) {
    const m = p.exec(html);
    if (m?.[1]) return m[1].replace(/&amp;/g, '&');
  }
  return null;
}

/** The message the wall earns. Written once; it is the likely outcome. */
const WALLED =
  'LinkedIn refused the request, which is the normal answer for a logged-out visitor — ' +
  'profiles are behind an auth wall and there is no public API for a profile photo. ' +
  'Two things that do work: open the profile in your browser, right-click the photo, ' +
  '"Copy image address", and paste that here — or just save the photo and upload it. ' +
  'Either way the picture ends up in our own bucket, which is what you want anyway: ' +
  'LinkedIn photo URLs are signed and expire, so linking to one would break later.';

/**
 * Best effort: profile URL in, photo bytes out.
 *
 * Every failure path ends in a message that names the next thing to do, because
 * the expected outcome of this function is failure.
 */
export async function fetchLinkedInPhoto(profileUrl: string): Promise<FetchedImage> {
  if (!isLinkedInProfileUrl(profileUrl)) {
    throw new Error(
      'That does not look like a LinkedIn profile URL. It should read ' +
        'https://www.linkedin.com/in/their-handle.',
    );
  }

  let res: Response;
  try {
    res = await get(profileUrl);
  } catch (e) {
    const why = e instanceof Error && e.name === 'TimeoutError' ? 'timed out' : 'could not be reached';
    throw new Error(`The request to LinkedIn ${why}. ${WALLED}`);
  }

  // 999 is LinkedIn's own invented status for exactly this.
  if (!res.ok) throw new Error(`LinkedIn answered ${res.status}. ${WALLED}`);

  const html = (await res.text()).slice(0, 512 * 1024);
  const found = metaImage(html);
  if (!found) throw new Error(`The page LinkedIn returned carries no photo metadata. ${WALLED}`);

  // The auth wall's own og:image is LinkedIn's logo, not a person. Storing it
  // would be worse than failing: a wrong face is silent, and a failure is not.
  if (/static\.licdn\.com|linkedin-bug|logo/i.test(found)) {
    throw new Error(
      `LinkedIn returned its sign-in page, whose preview image is the LinkedIn logo ` +
        `rather than a photo. ${WALLED}`,
    );
  }

  return downloadImage(found);
}
