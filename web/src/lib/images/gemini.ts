/**
 * The image provider. One endpoint, called with fetch — SERVER ONLY.
 *
 * No SDK on purpose: this is a single POST, and a dependency that wraps one
 * request is a dependency to keep current for no benefit.
 *
 * SSRF (M8 R5.4) is worth being precise about. That requirement exists because
 * "fetch the generated image and persist it" normally means following a URL the
 * provider hands back. This API does not work that way — `generateContent`
 * returns the image inline as base64 in the JSON response, so the only URL this
 * module ever fetches is the constant below. There is no model-supplied URL
 * anywhere in the pipeline, which removes the surface rather than mitigating it.
 * The host is still pinned to a constant so that stays true if this file changes.
 */
import 'server-only';

const API_HOST = 'generativelanguage.googleapis.com';
const API_BASE = `https://${API_HOST}/v1beta`;

/** M8 R5.4 — response size cap. A scene is ~1–3 MB; 10 MB is a runaway guard. */
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Image generation is slow — tens of seconds is normal, and this is not the
 * 5s cap R5.4 puts on fetching an arbitrary URL. It is one known endpoint doing
 * expensive work, and a timeout that fires before it finishes just burns the
 * spend without keeping the image.
 */
const TIMEOUT_MS = 180_000;

/**
 * MODEL IDS ARE CONFIGURABLE BECAUSE THEY MOVE.
 *
 * M7 R7.1 names the two tiers by their nicknames — "Nano Banana 2" for drafting
 * on the free tier, "Nano Banana Pro" for finals with the 14-reference style
 * lock. The API ids behind those names change as previews graduate, and a wrong
 * id is a 404 at the worst moment.
 *
 * So: defaults below, overridable by env, and `listImageModels()` reports what
 * this key can actually reach. If a generation 404s, run the check on the CMS
 * scenes page and set the env var to whatever it lists. Do not guess.
 *
 * The defaults are the GA ids this project's key returned on 2026-08-06, out of
 * gemini-2.5-flash-image · gemini-3-pro-image-preview · gemini-3-pro-image ·
 * gemini-3.1-flash-image-preview · gemini-3.1-flash-image ·
 * gemini-3.1-flash-lite-image. Preview ids are avoided deliberately: they are
 * the ones that get withdrawn. Costs must be verified against Google's pricing
 * page before any real spend — M7 R7.2's figures are third-party.
 */
export const DRAFT_MODEL = process.env.GEMINI_IMAGE_MODEL_DRAFT ?? 'gemini-3.1-flash-image';
export const FINAL_MODEL = process.env.GEMINI_IMAGE_MODEL_FINAL ?? 'gemini-3-pro-image';

/** M7 R4.3 — Nano Banana Pro's ceiling. */
export const MAX_REFERENCES = 14;

export type ReferenceImage = { mimeType: string; data: string; label: string };

export type GeneratedImage = {
  bytes: Buffer;
  mimeType: string;
  model: string;
  /** True when the provider rejected `imageConfig` and 16:9 was NOT requested. */
  aspectRatioDropped: boolean;
  /** True when the provider rejected the seed, so this generation is not reproducible. */
  seedDropped: boolean;
  /** Any text the model returned alongside the image — usually a refusal or a caveat. */
  text: string | null;
};

function apiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error(
      'GEMINI_API_KEY is not set. Image generation is the only part of this site that calls ' +
        'Google — add the key to web/.env.local and restart the dev server (Next.js reads env at boot).',
    );
  }
  return key;
}

/**
 * The config ladder.
 *
 * Every field here is optional in the API's eyes and each has been renamed or
 * moved at least once across model generations. Rather than pin one shape and
 * fail the whole call on a rejected field, try the best shape first and step
 * down — recording what was lost, because losing the aspect ratio matters. A
 * square scene on a 16:9 stage is cropped silently by `background-size: cover`,
 * which is invisible until something important is missing from the frame.
 */
function configLadder(seed?: string) {
  const aspect = { aspectRatio: '16:9' };
  const seedNum = seed && /^\d+$/.test(seed) ? Number(seed) : undefined;

  const rungs: { config: Record<string, unknown>; aspectRatioDropped: boolean; seedDropped: boolean }[] = [];
  if (seedNum !== undefined) {
    rungs.push({
      config: { responseModalities: ['IMAGE'], imageConfig: aspect, seed: seedNum },
      aspectRatioDropped: false,
      seedDropped: false,
    });
  }
  rungs.push(
    { config: { responseModalities: ['IMAGE'], imageConfig: aspect }, aspectRatioDropped: false, seedDropped: true },
    {
      config: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: aspect },
      aspectRatioDropped: false,
      seedDropped: true,
    },
    { config: { responseModalities: ['TEXT', 'IMAGE'] }, aspectRatioDropped: true, seedDropped: true },
  );
  return rungs;
}

type Part = { text?: string; inlineData?: { mimeType?: string; data?: string } };

/**
 * Generate one image.
 *
 * Errors are deliberately verbose about *which* thing failed — a missing key, a
 * bad model id, a safety block and a quota exhaustion all present as "it didn't
 * work" otherwise, and they have four different fixes.
 */
export async function generateImage(opts: {
  prompt: string;
  model: string;
  references?: ReferenceImage[];
  seed?: string;
}): Promise<GeneratedImage> {
  const key = apiKey();
  const refs = (opts.references ?? []).slice(0, MAX_REFERENCES);

  const parts: Part[] = [
    { text: opts.prompt },
    ...refs.map((r) => ({ inlineData: { mimeType: r.mimeType, data: r.data } })),
  ];

  let lastInvalidArgument = '';

  for (const rung of configLadder(opts.seed)) {
    const res = await fetch(`${API_BASE}/models/${encodeURIComponent(opts.model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: rung.config,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });

    if (!res.ok) {
      const detail = (await res.text()).slice(0, 600);

      // 400 INVALID_ARGUMENT is how a rejected config field arrives. Step down.
      if (res.status === 400) {
        lastInvalidArgument = detail;
        continue;
      }
      if (res.status === 404) {
        throw new Error(
          `The model id "${opts.model}" does not exist for this API key. Run the model check on ` +
            `the scenes page and set GEMINI_IMAGE_MODEL_DRAFT / GEMINI_IMAGE_MODEL_FINAL to an ` +
            `id it lists, then restart the dev server. Provider said: ${detail}`,
        );
      }
      if (res.status === 401 || res.status === 403) {
        throw new Error(
          `Google rejected the API key (HTTP ${res.status}). Check GEMINI_API_KEY, and that the ` +
            `Generative Language API is enabled for that key's project.`,
        );
      }
      if (res.status === 429) {
        throw new Error(
          'Rate-limited or out of quota at Google (HTTP 429). The free tier resets daily; ' +
            'a paid project needs billing enabled.',
        );
      }
      throw new Error(`Image generation failed (HTTP ${res.status}). Provider said: ${detail}`);
    }

    const body = (await res.json()) as {
      candidates?: { content?: { parts?: Part[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
    };

    if (body.promptFeedback?.blockReason) {
      throw new Error(
        `The prompt was blocked by the provider's safety filter (${body.promptFeedback.blockReason}). ` +
          'Edit the subject and try again.',
      );
    }

    const candidate = body.candidates?.[0];
    const returned = candidate?.content?.parts ?? [];
    const image = returned.find((p) => p.inlineData?.data);
    const text = returned.map((p) => p.text).filter(Boolean).join('\n').trim() || null;

    if (!image?.inlineData?.data) {
      const why = candidate?.finishReason ? ` (finishReason: ${candidate.finishReason})` : '';
      throw new Error(
        `The model returned no image${why}.` + (text ? ` It said: ${text.slice(0, 300)}` : ''),
      );
    }

    const bytes = Buffer.from(image.inlineData.data, 'base64');
    if (bytes.byteLength === 0) throw new Error('The model returned an empty image.');
    if (bytes.byteLength > MAX_BYTES) {
      throw new Error(`Refusing an image of ${(bytes.byteLength / 1e6).toFixed(1)} MB — the cap is 10 MB.`);
    }

    return {
      bytes,
      mimeType: image.inlineData.mimeType ?? 'image/png',
      model: opts.model,
      aspectRatioDropped: rung.aspectRatioDropped,
      seedDropped: rung.seedDropped,
      text,
    };
  }

  throw new Error(
    'Every request shape was rejected as invalid by the provider, which usually means the ' +
      'generationConfig fields have been renamed for this model. Last response: ' +
      lastInvalidArgument.slice(0, 400),
  );
}

/**
 * What can this key actually generate?
 *
 * Exists so nobody has to guess a model id — including whoever wrote the
 * defaults above. Surfaced on the CMS scenes page.
 */
export async function listImageModels(): Promise<{ id: string; displayName: string }[]> {
  const key = apiKey();
  const res = await fetch(`${API_BASE}/models?pageSize=200`, {
    headers: { 'x-goog-api-key': key },
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Could not list models (HTTP ${res.status}). ${(await res.text()).slice(0, 300)}`);
  }
  const body = (await res.json()) as {
    models?: { name?: string; displayName?: string; supportedGenerationMethods?: string[] }[];
  };

  return (body.models ?? [])
    .map((m) => ({
      id: (m.name ?? '').replace(/^models\//, ''),
      displayName: m.displayName ?? '',
      methods: m.supportedGenerationMethods ?? [],
    }))
    // No capability flag distinguishes an image model, so match on the id. Crude,
    // and still better than reading the docs wrong.
    .filter((m) => m.id.includes('image') && m.methods.includes('generateContent'))
    .map(({ id, displayName }) => ({ id, displayName }));
}
