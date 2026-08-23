/**
 * The local SD 1.5 server as a provider — SERVER ONLY.
 *
 * Talks to tools/sd15/server.py over loopback. Free, because it is this
 * machine's own GPU: no key, no quota, no per-image cost, and no provider that
 * can decide tomorrow that image generation needs billing — which is what
 * happened with Gemini and is the reason this exists.
 *
 * The trade is quality and speed. SD 1.5 is a 2022 model with a 77-token prompt
 * ceiling and no reference-image support. A 768x432 image at the 28-step baseline
 * is ~173s on a GTX 1050 Ti — measured, not estimated; an earlier "~40s" figure
 * in this file and in STATE.md was wrong. Pascal has no fp16 tensor cores and
 * `enable_attention_slicing()` trades speed for fitting in 4 GB. The few-step
 * Hyper-SD LoRAs (see `speedLora` below) are the lever on that.
 *
 * See prompt-sd15.ts for how the prompt contract differs; it is not the same
 * prompt with fewer words.
 *
 * SSRF (M8 R5.4) is not a concern for the same structural reason as the other
 * two providers: the response carries base64 in the JSON body, the host is a
 * loopback constant, and no URL from a model is ever fetched.
 */
import 'server-only';

const HOST = process.env.SD15_URL ?? 'http://127.0.0.1:7860';

/**
 * Generous, because this is the slow provider by design. A 768x432 image at 28
 * steps is ~173s on a 1050 Ti, and the very first request of a server's life
 * also pays for downloading and loading the weights.
 */
const TIMEOUT_MS = 600_000;
const MAX_BYTES = 10 * 1024 * 1024;

export const SD15_MODEL_LABEL = 'local:stable-diffusion-v1-5';

/**
 * The project default few-step recipe, preselected in the CMS.
 *
 * `Hyper-SD15-8steps` rather than the 28-step baseline, and it wins on BOTH axes
 * at once, which is not the trade this was expected to be:
 *
 *   speed    ~95s against ~172s
 *   style    flat colour fill, which the baseline does not produce at all
 *
 * The second one is the real reason. Measured at a fixed seed across two scene
 * keys (tools/sd15/bench-out/ and tools/sd15/tune-out/): the 28-step baseline at
 * guidance 9.5 returns DARK PHOTOGRAPHIC ROOMS, and the cast in
 * assets/cutouts-trimmed is light, flat and hard-outlined. High guidance amplifies
 * the text direction as a whole, SD 1.5's prior for "office meeting room" is a
 * photograph, and that overpowers the style LoRA — which only loads its UNet half
 * on this diffusers version anyway. Bring guidance down and the style LoRA wins.
 *
 * IT WOULD COST THE NEGATIVE PROMPT, IF THE APP USED THE DOCUMENTED GUIDANCE.
 * Guidance 0 turns classifier-free guidance off and SD15_NEGATIVE is then
 * discarded entirely. So the app does not use it: `scenes.ts` overrides the
 * recipe with 1.5, the cheapest value that is still CFG-on, which keeps the flat
 * style AND the ~55 tokens of prohibitions. See SD15_FEWSTEP_GUIDANCE in
 * prompt-sd15.ts for the measurement.
 *
 * Which also answers "why not the `-CFG` variant" — those are distilled for
 * guidance 5-8, back in photographic territory, so they would cost the style to
 * buy a negative prompt this path already has.
 */
export const SD15_DEFAULT_SPEED_LORA = 'Hyper-SD15-8steps-lora.safetensors';

/**
 * One row of the server's recipe table: which scheduler, step count and guidance
 * a given speed LoRA requires.
 *
 * NOT DUPLICATED IN TYPESCRIPT ON PURPOSE. The server owns these values and
 * serves them from /health, so the CMS can render a dropdown with real step
 * counts without a second copy that can drift out of agreement with the one that
 * actually runs.
 */
export type SpeedRecipe = {
  file: string;
  scheduler: string;
  steps: number;
  guidance: number;
  /**
   * False when guidance <= 1. That switches classifier-free guidance off, and
   * with CFG off THE NEGATIVE PROMPT DOES NOTHING — every prohibition in
   * SD15_NEGATIVE stops applying. The single most important thing to show a
   * human before they pick a variant.
   */
  keeps_negative: boolean;
  known: boolean;
};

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
  /** Which few-step LoRA was applied — null means the 28-step baseline. */
  speedLora: string | null;
  /** What the server actually ran, which it derives from `speedLora`. */
  scheduler: string;
  steps: number;
  guidance: number;
  /** False when guidance turned CFG off and the negative prompt was discarded. */
  negativePromptApplied: boolean;
  /** Set when a LoRA was requested and could not be applied. */
  warning: string | null;
  /** Every warning, including the inert-negative one. `warning` is the first. */
  warnings: string[];
};

/** Is the local server up? Used to explain a failure before spending 10 minutes on it. */
export async function localSdHealth(): Promise<
  | {
      up: true;
      model: string;
      device: string;
      gpu: string | null;
      loras: string[];
      speedLoras: string[];
      recipes: SpeedRecipe[];
    }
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
      speed_loras?: string[];
      recipes?: SpeedRecipe[];
    };
    if (!body.ok) return { up: false, reason: 'The server is running but the model has not finished loading.' };
    return {
      up: true,
      model: body.model ?? '?',
      device: body.device ?? '?',
      gpu: body.gpu ?? null,
      // Discovered from disk by the server, so the CMS dropdown needs no config.
      loras: body.loras ?? [],
      // Absent on a server predating the few-step work; an empty list degrades to
      // "no speed option offered" rather than a crash.
      speedLoras: body.speed_loras ?? [],
      recipes: body.recipes ?? [],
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
  /**
   * A Hyper-SD few-step LoRA filename from `localSdHealth().speedLoras`, or null
   * for the 28-step baseline. Naming one is enough: the server derives the
   * scheduler, step count and guidance from it.
   */
  speedLora?: string | null;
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
        lora: opts.lora ?? null,
        lora_scale: opts.loraScale ?? 0.8,
        speed_lora: opts.speedLora ?? null,
        // OMITTED WHEN NOT ASKED FOR, which is the whole point. These used to be
        // sent as `opts.steps ?? 28` and `opts.guidance ?? 7.5` on every request,
        // and that would silently override the server's recipe for whichever
        // speed LoRA was named — a 4-step LoRA asked to run 28 steps at guidance
        // 7.5 is slower than the baseline AND worse than it. Sending nothing lets
        // the recipe apply; sending a value is a deliberate override.
        ...(opts.steps !== undefined ? { steps: opts.steps } : {}),
        ...(opts.guidance !== undefined ? { guidance: opts.guidance } : {}),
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
    speed_lora?: string | null;
    scheduler?: string;
    steps?: number;
    guidance?: number;
    negative_prompt_applied?: boolean;
    warning?: string | null;
    warnings?: string[];
  };

  if (!body.image_base64) throw new Error('The local server returned no image data.');
  const bytes = Buffer.from(body.image_base64, 'base64');
  if (bytes.byteLength === 0) throw new Error('The local server returned an empty image.');
  if (bytes.byteLength > MAX_BYTES) {
    throw new Error(`Refusing an image of ${(bytes.byteLength / 1e6).toFixed(1)} MB — the cap is 10 MB.`);
  }

  // The model string records BOTH LoRAs, because "which weights drew this" is the
  // question `asset_revisions.model` exists to answer. Base SD 1.5 with a style
  // LoRA is not the same model as base SD 1.5, and 8-step Hyper-SD is not 28-step
  // SD 1.5 either — a distilled few-step image is a different artefact, and if
  // one turns out to have an artefact class of its own we need to be able to find
  // every image that came from it.
  const lora = body.lora ?? null;
  const speedLora = body.speed_lora ?? null;
  const base = body.model ?? 'stable-diffusion-v1-5';
  const parts = [`local:${base}`];
  if (lora) parts.push(`${lora.replace(/\.safetensors$/, '')}@${body.lora_scale ?? '?'}`);
  if (speedLora) parts.push(speedLora.replace(/(^Hyper-SD15-|-lora)|\.safetensors$/g, ''));

  const warnings = body.warnings ?? (body.warning ? [body.warning] : []);

  return {
    bytes,
    mimeType: body.mime_type ?? 'image/png',
    model: parts.join('+'),
    seedUsed: String(body.seed ?? ''),
    seconds: body.seconds ?? 0,
    width: body.width ?? opts.width,
    height: body.height ?? opts.height,
    lora,
    loraScale: body.lora_scale ?? null,
    speedLora,
    scheduler: body.scheduler ?? 'dpm++2m',
    steps: body.steps ?? 28,
    guidance: body.guidance ?? 9.5,
    // Default true: a server predating this field always applied the negative
    // prompt, so assuming false would raise a false alarm on every request.
    negativePromptApplied: body.negative_prompt_applied ?? true,
    warning: warnings[0] ?? null,
    warnings,
  };
}
