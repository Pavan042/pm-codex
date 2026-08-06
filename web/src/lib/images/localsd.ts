/**
 * The local SD 1.5 server as a provider — SERVER ONLY.
 *
 * Talks to tools/sd15/server.py over loopback. Free, because it is this
 * machine's own GPU: no key, no quota, no per-image cost, and no provider that
 * can decide tomorrow that image generation needs billing — which is what
 * happened with Gemini and is the reason this exists.
 *
 * The trade is quality and speed. SD 1.5 is a 2022 model with a 77-token prompt
 * ceiling and no reference-image support, generating ~30-60s per image on a
 * GTX 1050 Ti. See prompt-sd15.ts for how the prompt contract differs; it is not
 * the same prompt with fewer words.
 *
 * SSRF (M8 R5.4) is not a concern for the same structural reason as the other
 * two providers: the response carries base64 in the JSON body, the host is a
 * loopback constant, and no URL from a model is ever fetched.
 */
import 'server-only';

const HOST = process.env.SD15_URL ?? 'http://127.0.0.1:7860';

/**
 * Generous, because this is the slow provider by design. A 768x432 image at 28
 * steps is ~40s on a 1050 Ti, and the very first request of a server's life
 * also pays for downloading and loading the weights.
 */
const TIMEOUT_MS = 600_000;
const MAX_BYTES = 10 * 1024 * 1024;

export const SD15_MODEL_LABEL = 'local:stable-diffusion-v1-5';

export type LocalSdResult = {
  bytes: Buffer;
  mimeType: string;
  model: string;
  seedUsed: string;
  seconds: number;
  width: number;
  height: number;
  /** Which LoRA was actually applied — null means base SD 1.5. */
  lora: string | null;
  loraScale: number | null;
  /** Set when a LoRA was requested and could not be applied. */
  warning: string | null;
};

/** Is the local server up? Used to explain a failure before spending 10 minutes on it. */
export async function localSdHealth(): Promise<
  | { up: true; model: string; device: string; gpu: string | null; loras: string[] }
  | { up: false; reason: string }
> {
  try {
    const res = await fetch(`${HOST}/health`, {
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });
    if (!res.ok) return { up: false, reason: `The server answered HTTP ${res.status}.` };
    const body = (await res.json()) as {
      ok?: boolean;
      model?: string;
      device?: string;
      gpu?: string | null;
      loras?: string[];
    };
    if (!body.ok) return { up: false, reason: 'The server is running but the model has not finished loading.' };
    return {
      up: true,
      model: body.model ?? '?',
      device: body.device ?? '?',
      gpu: body.gpu ?? null,
      // Discovered from disk by the server, so the CMS dropdown needs no config.
      loras: body.loras ?? [],
    };
  } catch {
    return {
      up: false,
      reason:
        `Nothing is listening on ${HOST}. Start it with ` +
        '`tools\\sd15\\.venv\\Scripts\\python.exe tools\\sd15\\server.py` and wait for "ready".',
    };
  }
}

export async function generateImageLocalSd(opts: {
  prompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  steps?: number;
  guidance?: number;
  seed?: string;
  lora?: string | null;
  loraScale?: number;
}): Promise<LocalSdResult> {
  const seedNum = opts.seed && /^\d+$/.test(opts.seed) ? Number(opts.seed) % 2 ** 31 : undefined;

  let res: Response;
  try {
    res = await fetch(`${HOST}/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        prompt: opts.prompt,
        negative_prompt: opts.negativePrompt,
        width: opts.width,
        height: opts.height,
        steps: opts.steps ?? 28,
        guidance: opts.guidance ?? 7.5,
        lora: opts.lora ?? null,
        lora_scale: opts.loraScale ?? 0.8,
        ...(seedNum !== undefined ? { seed: seedNum } : {}),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });
  } catch (e) {
    // A connection refused here is by far the most likely failure, and it has
    // a completely different fix from anything the server itself reports.
    const health = await localSdHealth();
    throw new Error(
      `Could not reach the local SD 1.5 server. ${health.up ? '' : 'up' in health ? health.reason : ''} ` +
        `(${e instanceof Error ? e.message : String(e)})`,
    );
  }

  if (!res.ok) {
    let detail = (await res.text()).slice(0, 600);
    try {
      const parsed = JSON.parse(detail) as { error?: string };
      if (parsed.error) detail = parsed.error;
    } catch {
      /* not JSON; the raw text is what we have */
    }
    if (res.status === 507) {
      throw new Error(`The GPU ran out of memory. ${detail}`);
    }
    throw new Error(`Local SD 1.5 generation failed (HTTP ${res.status}). ${detail}`);
  }

  const body = (await res.json()) as {
    image_base64?: string;
    mime_type?: string;
    seed?: number;
    model?: string;
    seconds?: number;
    width?: number;
    height?: number;
    lora?: string | null;
    lora_scale?: number | null;
    warning?: string | null;
  };

  if (!body.image_base64) throw new Error('The local server returned no image data.');
  const bytes = Buffer.from(body.image_base64, 'base64');
  if (bytes.byteLength === 0) throw new Error('The local server returned an empty image.');
  if (bytes.byteLength > MAX_BYTES) {
    throw new Error(`Refusing an image of ${(bytes.byteLength / 1e6).toFixed(1)} MB — the cap is 10 MB.`);
  }

  // The model string records the LoRA too, because "which weights drew this" is
  // the question `asset_revisions.model` exists to answer and base SD 1.5 with a
  // style LoRA is not the same model as base SD 1.5.
  const lora = body.lora ?? null;
  const base = body.model ?? 'stable-diffusion-v1-5';

  return {
    bytes,
    mimeType: body.mime_type ?? 'image/png',
    model: lora ? `local:${base}+${lora.replace(/\.safetensors$/, '')}@${body.lora_scale ?? '?'}` : `local:${base}`,
    seedUsed: String(body.seed ?? ''),
    seconds: body.seconds ?? 0,
    width: body.width ?? opts.width,
    height: body.height ?? opts.height,
    lora,
    loraScale: body.lora_scale ?? null,
    warning: body.warning ?? null,
  };
}
