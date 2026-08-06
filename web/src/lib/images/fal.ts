/**
 * fal.ai as a second image provider — SERVER ONLY.
 *
 * Added after the Gemini API turned out to have no free-tier image quota at
 * all (see gemini.ts and STATE.md: every image model answers 429 `limit: 0`
 * without billing enabled) and then, separately, the key's rate limit was hit
 * on top of that. fal is a different account, a different failure mode, and
 * one call instead of a config ladder — Z-Image-Turbo takes `image_size` as a
 * named enum that already includes `landscape_16_9`, so there is no aspect
 * ratio to negotiate down from the way there is with Gemini's `imageConfig`.
 *
 * `sync_mode: true` is the reason this file has no SSRF surface either. Left
 * at its default, fal's response carries a hosted URL to the result and
 * fetching it would need the same hostname-allowlist treatment M8 R5.4 asks
 * for. With sync_mode on, the same field is a data: URI — the bytes are
 * already in the JSON body, so there is no second request and nothing to
 * allowlist. Same shape as Gemini's inline base64, same reason it was chosen
 * there.
 */
import 'server-only';

const ENDPOINT = 'https://fal.run/fal-ai/z-image/turbo';
const TIMEOUT_MS = 120_000;
const MAX_BYTES = 10 * 1024 * 1024; // matches gemini.ts's cap

export const FAL_MODEL = 'fal-ai/z-image/turbo';

/** $0.005/megapixel at last check (per the fal docs) — verify at fal.ai before real spend. */
export const FAL_COST_NOTE = '~$0.005/megapixel';

function apiKey(): string {
  const key = process.env.FAL_KEY;
  if (!key) {
    throw new Error(
      'FAL_KEY is not set. Add it to web/.env.local (fal.ai → Keys) and restart the dev server.',
    );
  }
  return key;
}

type FalImage = { content_type?: string; width?: number; height?: number; url?: string };
type FalResponse = { images?: FalImage[]; seed?: number; has_nsfw_concepts?: boolean[] };

export type FalResult = {
  bytes: Buffer;
  mimeType: string;
  model: string;
  seedUsed: string | null;
  /** True when fal's own safety checker flagged the result. Reported, not hidden. */
  flagged: boolean;
};

/**
 * Generate one image on Z-Image-Turbo.
 *
 * `seed` is passed through as-is when it parses as an integer; fal ignores an
 * unparseable one rather than erroring, so an unrecognised seed is silently
 * unseeded — the caller (scenes.ts) is the one that knows whether that matters
 * enough to warn about.
 */
export async function generateImageFal(opts: { prompt: string; seed?: string }): Promise<FalResult> {
  const key = apiKey();
  const seedNum = opts.seed && /^-?\d+$/.test(opts.seed) ? Number(opts.seed) : undefined;

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Key ${key}` },
    body: JSON.stringify({
      prompt: opts.prompt,
      image_size: 'landscape_16_9', // exactly the geometry M7 R1.3 asks scenes for
      num_inference_steps: 8, // the model's max — cost is per megapixel, not per step
      num_images: 1,
      sync_mode: true, // inline data URI; see the file header on why this matters
      output_format: 'png',
      enable_safety_checker: true,
      ...(seedNum !== undefined ? { seed: seedNum } : {}),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store',
  });

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 600);
    if (res.status === 401 || res.status === 403) {
      throw new Error(`fal rejected the API key (HTTP ${res.status}). Check FAL_KEY. ${detail}`);
    }
    if (res.status === 422) {
      throw new Error(`fal rejected the request as invalid (HTTP 422). ${detail}`);
    }
    if (res.status === 429) {
      throw new Error(
        `fal rate-limited or out of credit (HTTP 429) — this account is unaffected by Gemini's ` +
          `quota, so check fal.ai's own usage page rather than assuming it is the same limit. ${detail}`,
      );
    }
    throw new Error(`fal generation failed (HTTP ${res.status}). ${detail}`);
  }

  const body = (await res.json()) as FalResponse;
  const image = body.images?.[0];
  if (!image?.url) {
    throw new Error('fal returned no image. This usually means the prompt was blocked — check for a message in the response.');
  }

  // [\s\S] rather than the `s` flag: tsconfig targets ES2017 here, where
  // dotAll is not available.
  const match = /^data:([^;]+);base64,([\s\S]+)$/.exec(image.url);
  if (!match) {
    // sync_mode should make this unreachable, but if fal ever defaults it off
    // this is exactly where "why is the image a URL now" would show up.
    throw new Error(
      'fal returned a hosted URL instead of an inline data URI even with sync_mode set. The ' +
        'response shape changed — this needs a fetch-with-allowlist path added, not a retry.',
    );
  }
  const [, mimeType, base64] = match;
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.byteLength === 0) throw new Error('fal returned an empty image.');
  if (bytes.byteLength > MAX_BYTES) {
    throw new Error(`Refusing an image of ${(bytes.byteLength / 1e6).toFixed(1)} MB — the cap is 10 MB.`);
  }

  return {
    bytes,
    mimeType,
    model: FAL_MODEL,
    seedUsed: body.seed !== undefined ? String(body.seed) : null,
    flagged: Boolean(body.has_nsfw_concepts?.some(Boolean)),
  };
}
