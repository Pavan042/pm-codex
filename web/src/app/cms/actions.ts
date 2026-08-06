'use server';

/**
 * CMS write path. Every action here runs under the secret key and bypasses RLS,
 * so every one of them calls assertCmsOpen() first — there is no auth yet, and
 * a Server Action is a public HTTP endpoint whether or not a button points at it.
 */
import { revalidatePath } from 'next/cache';
import {
  assertCmsOpen, setLessonStatus, setLessonVisibility,
  type LessonStatus, type Visibility,
} from '@/lib/cms';
import { generateLesson, saveDraft } from '@/lib/generate';

export type ActionState = { ok: boolean; message: string; lessonId?: number };

export async function changeStatus(_prev: ActionState, form: FormData): Promise<ActionState> {
  assertCmsOpen();
  const id = Number(form.get('id'));
  const next = String(form.get('status')) as LessonStatus;
  try {
    await setLessonStatus(id, next);
    revalidatePath('/cms');
    revalidatePath(`/cms/lessons/${id}`);
    revalidatePath('/');
    return { ok: true, message: `Moved to ${next.replace('_', ' ')}.` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Could not change status.' };
  }
}

export async function changeVisibility(_prev: ActionState, form: FormData): Promise<ActionState> {
  assertCmsOpen();
  const id = Number(form.get('id'));
  const next = String(form.get('visibility')) as Visibility;
  try {
    await setLessonVisibility(id, next);
    revalidatePath('/cms');
    revalidatePath(`/cms/lessons/${id}`);
    revalidatePath('/');
    return { ok: true, message: next === 'public' ? 'Now public.' : 'Now members-only.' };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Could not change visibility.' };
  }
}

/**
 * The "give it a one-liner and the app does the rest" path.
 *
 * Generates, validates, and stores as a draft — never published. The review gate
 * in ARCHITECTURE.md's authoring flow is a human looking at the frames, and
 * nothing here substitutes for it.
 */
/**
 * Void-returning wrappers, for plain `<form action={...}>` with no client JS.
 *
 * They throw on failure rather than swallowing it: a silent no-op button is the
 * worst outcome here — the reviewer thinks a lesson published when it did not.
 * The thrown message is what the row-level guards say ("Refusing to publish a
 * lesson with no frames"), so the error surface is still the real reason.
 */
export async function statusAction(form: FormData): Promise<void> {
  const r = await changeStatus({ ok: true, message: '' }, form);
  if (!r.ok) throw new Error(r.message);
}

export async function visibilityAction(form: FormData): Promise<void> {
  const r = await changeVisibility({ ok: true, message: '' }, form);
  if (!r.ok) throw new Error(r.message);
}

export async function draftLesson(_prev: ActionState, form: FormData): Promise<ActionState> {
  assertCmsOpen();
  const brief = String(form.get('brief') ?? '').trim();
  const effort = (String(form.get('effort') ?? 'high') as 'low' | 'medium' | 'high');
  const moduleRaw = String(form.get('module_id') ?? '');
  const moduleId = moduleRaw ? Number(moduleRaw) : null;

  if (brief.length < 20) {
    return { ok: false, message: 'Give it a bit more to work with — a sentence at least.' };
  }

  try {
    const { lesson, attempts, usage } = await generateLesson(brief, { effort });
    const id = await saveDraft(lesson, { moduleId });
    revalidatePath('/cms');
    const retried = attempts > 1 ? ' (one retry after validation)' : '';
    const cached = usage.cacheRead > 0 ? `, ${usage.cacheRead.toLocaleString()} cached` : '';
    return {
      ok: true,
      lessonId: id,
      message: `Drafted "${lesson.title}" — ${lesson.frames.length} frames${retried}. ${usage.output.toLocaleString()} output tokens${cached}.`,
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Generation failed.' };
  }
}
