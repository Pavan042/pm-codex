'use server';

/**
 * Scene image actions — M7 Part 4's loop, as HTTP endpoints.
 *
 * Every one calls assertCmsOpen() first. A Server Action is a public POST
 * endpoint whether or not a button points at it, and these ones spend money.
 */
import { revalidatePath } from 'next/cache';
import { assertCmsOpen } from '@/lib/cms';
import { listImageModels } from '@/lib/images/gemini';
import {
  DAILY_IMAGE_LIMIT,
  approveRevision,
  dailyImageCount,
  generateMissingForLesson,
  generateSceneImage,
  rejectRevision,
  setFrameScene,
} from '@/lib/images/scenes';
import type { Provider, Tier } from '@/lib/images/types';

export type SceneActionState = {
  ok: boolean;
  message: string;
  warnings?: string[];
  revisionId?: string;
};

/**
 * useActionState-shaped rather than a plain void action, unlike the lesson
 * status buttons. Generation takes tens of seconds and returns things worth
 * reading — how many references were in play, whether the seed was honoured —
 * and a form that navigates away loses all of it.
 */
export async function generateScene(_prev: SceneActionState, form: FormData): Promise<SceneActionState> {
  assertCmsOpen();

  const sceneKey = String(form.get('scene_key') ?? '');
  const subject = String(form.get('subject') ?? '');
  const subjectSd15 = String(form.get('subject_sd15') ?? '');
  const tier = (String(form.get('tier') ?? 'draft') as Tier);
  const provider = (String(form.get('provider') ?? 'local') as Provider);
  const seed = String(form.get('seed') ?? '').trim() || undefined;
  const parentId = String(form.get('parent_id') ?? '').trim() || null;
  const lora = String(form.get('lora') ?? '').trim() || null;
  const loraScaleRaw = Number(form.get('lora_scale'));
  const loraScale = Number.isFinite(loraScaleRaw) && loraScaleRaw > 0 ? loraScaleRaw : undefined;
  const speedLora = String(form.get('speed_lora') ?? '').trim() || null;

  try {
    const result = await generateSceneImage({
      sceneKey,
      subject,
      subjectSd15,
      tier,
      provider,
      lora,
      loraScale,
      speedLora,
      seed,
      parentId,
    });
    revalidatePath('/cms/scenes');
    revalidatePath(`/cms/scenes/${sceneKey}`);

    const refs = result.referencesUsed;
    return {
      ok: true,
      revisionId: result.revision.id,
      warnings: result.warnings,
      message:
        `Revision ${result.revision.revision} generated on ${result.revision.model} — ` +
        `${refs} reference${refs === 1 ? '' : 's'} attached, ${result.remainingToday} of ` +
        `${DAILY_IMAGE_LIMIT} generations left today. It is a draft: the live scene has not changed.`,
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Generation failed.' };
  }
}

/** Which image models this key can actually reach. Removes the guesswork on ids. */
export async function checkModels(): Promise<SceneActionState> {
  assertCmsOpen();
  try {
    const models = await listImageModels();
    if (!models.length) {
      return { ok: false, message: 'The key works, but generateContent listed no models at all.' };
    }
    // Full list, unfiltered — likely-image models first, flagged, so a model
    // whose id does not contain "image" (a preview naming that drops the word,
    // a future generation, etc.) is still visible instead of silently dropped.
    const sorted = [...models].sort((a, b) => Number(b.imageCapable) - Number(a.imageCapable));
    return {
      ok: true,
      message: sorted.map((m) => `${m.imageCapable ? '🖼 ' : '   '}${m.id}${m.displayName ? ` — ${m.displayName}` : ''}`).join('\n'),
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Could not reach the provider.' };
  }
}

/** Today's spend against the cap, for the header. */
export async function imageBudget() {
  const used = await dailyImageCount();
  return { used, limit: DAILY_IMAGE_LIMIT };
}

/**
 * Approve and reject stay void-returning plain forms: they are instant, and they
 * throw on failure rather than no-opping. A silent Approve button is the worst
 * outcome on this page — the reviewer believes a scene went live when it did not.
 */
export async function approveAction(form: FormData): Promise<void> {
  assertCmsOpen();
  const id = String(form.get('revision_id') ?? '');
  const key = String(form.get('scene_key') ?? '');
  await approveRevision(id, String(form.get('alt_text') ?? ''));
  revalidatePath('/cms/scenes');
  revalidatePath(`/cms/scenes/${key}`);
  revalidatePath('/');
}

export async function rejectAction(form: FormData): Promise<void> {
  assertCmsOpen();
  const id = String(form.get('revision_id') ?? '');
  const key = String(form.get('scene_key') ?? '');
  await rejectRevision(id, String(form.get('feedback') ?? ''));
  revalidatePath('/cms/scenes');
  revalidatePath(`/cms/scenes/${key}`);
  revalidatePath('/');
}

/**
 * Draw everything one lesson is still missing, in one go.
 *
 * Note what this does NOT do: generate an image per lesson. It generates an
 * image per undrawn KEY, and an approved key is reused by every lesson that
 * sets a frame there, forever. A lesson whose keys are all drawn produces no
 * calls at all — which is the steady state once the library fills in.
 */
export async function generateMissing(_prev: SceneActionState, form: FormData): Promise<SceneActionState> {
  assertCmsOpen();
  const lessonId = Number(form.get('lesson_id'));
  const tier = (String(form.get('tier') ?? 'draft') as Tier);
  const provider = (String(form.get('provider') ?? 'local') as Provider);
  const lora = String(form.get('lora') ?? '').trim() || null;
  const speedLora = String(form.get('speed_lora') ?? '').trim() || null;

  try {
    const results = await generateMissingForLesson(lessonId, tier, provider, lora, speedLora);
    if (!results.length) {
      return {
        ok: true,
        message: 'Nothing to generate — every scene this lesson uses already has an approved image.',
      };
    }
    const made = results.filter((r) => r.outcome === 'generated').length;
    const failed = results.filter((r) => r.outcome === 'failed').length;
    revalidatePath('/cms/scenes');
    revalidatePath(`/cms/lessons/${lessonId}/scenes`);
    return {
      ok: failed === 0,
      message:
        `${made} generated, ${results.filter((r) => r.outcome === 'skipped').length} skipped, ` +
        `${failed} failed. Every new image is a draft awaiting review.`,
      warnings: results.map((r) => `${r.key || '—'}: ${r.outcome} — ${r.detail}`),
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Batch generation failed.' };
  }
}

/**
 * Move one frame to a scene that has already been drawn.
 *
 * The cheapest correction available during review, and free: no model runs.
 */
export async function reassignFrameScene(form: FormData): Promise<void> {
  assertCmsOpen();
  const frameId = String(form.get('frame_id') ?? '');
  const sceneKey = String(form.get('scene_key') ?? '');
  const lessonId = Number(form.get('lesson_id'));
  await setFrameScene(frameId, sceneKey);
  revalidatePath(`/cms/lessons/${lessonId}/scenes`);
  revalidatePath('/cms/scenes');
  revalidatePath('/');
}
