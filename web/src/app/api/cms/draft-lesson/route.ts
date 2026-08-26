/**
 * Draft ONE lesson from a brief and save it, over HTTP.
 *
 * WHY A ROUTE AND NOT A SCRIPT. `generateLesson` reads its cast and scene
 * vocabulary out of the live database and builds the JSON-schema enum from it,
 * so the model structurally cannot name a character or a room that does not
 * exist (M8 R3.2). Re-implementing that in a standalone .mjs would mean a second
 * copy of the prompt, the schema and the validator — and the moment they drift,
 * a batch run produces lessons the CMS would have rejected. One implementation,
 * reached over HTTP.
 *
 * ONE LESSON PER REQUEST, deliberately. Drafting takes tens of seconds; twenty
 * in a single request is a guaranteed timeout and an all-or-nothing failure.
 * The driver in scripts/batch-lessons.mjs loops, so a lesson that fails costs
 * that lesson and nothing else.
 *
 * Guarded by assertCmsOpen(), same as every other authoring surface — this
 * spends money against GEMINI_API_KEY and writes lessons, so it must never be
 * reachable on a deployed site. There is still no auth (M3); this route is one
 * more reason `CMS_ENABLED` stays unset in production.
 */
import { NextResponse } from 'next/server';
import { assertCmsOpen } from '@/lib/cms';
import { generateLesson, saveDraft } from '@/lib/generate';

export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    assertCmsOpen();
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 403 });
  }

  let body: { brief?: string; moduleId?: number | null; effort?: 'low' | 'medium' | 'high' };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Body must be JSON.' }, { status: 400 });
  }

  const brief = (body.brief ?? '').trim();
  if (!brief) return NextResponse.json({ ok: false, error: 'A brief is required.' }, { status: 400 });

  try {
    const { lesson, attempts, usage } = await generateLesson(brief, { effort: body.effort ?? 'high' });
    const lessonId = await saveDraft(lesson, { moduleId: body.moduleId ?? null });
    return NextResponse.json({
      ok: true,
      lessonId,
      attempts,
      usage,
      title: lesson.title,
      arcType: lesson.arcType,
      frames: lesson.frames.length,
      // NOTE: DraftLesson carries no concepts or difficulty. tools/lesson_to_sql.py
      // writes both and the homepage's depth filter and concept search read them,
      // so lessons drafted through THIS path land with those columns null and are
      // invisible to both. Tracked as a real gap, not a detail — see STATE.md.
      scenes: [...new Set(lesson.frames.map((f) => f.scene).filter(Boolean))],
    });
  } catch (err) {
    // The validator's problems are the useful part of a failure — they say what
    // the model got wrong, which is what a brief needs rewritten to avoid.
    const e = err as Error & { problems?: string[] };
    return NextResponse.json(
      { ok: false, error: e.message, problems: e.problems ?? null },
      { status: 422 },
    );
  }
}
