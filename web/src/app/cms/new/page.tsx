import { assertCmsOpen } from '@/lib/cms';
import { createAdminClient } from '@/lib/supabase/admin';
import { NewLessonForm } from './new-lesson-form';

/**
 * `/cms/new` — the brief → draft form (M2). The last 404 in the app.
 *
 * A lesson is drafted, never published: the generated frames land as a draft
 * and the review gate is a human looking at them on `/cms/lessons/{id}`.
 */
export const metadata = { title: 'New lesson — Codex CMS' };

// Nothing in the CMS may be statically cached — see cms/layout.tsx.
export const dynamic = 'force-dynamic';

export default async function NewLessonPage() {
  assertCmsOpen();

  const db = createAdminClient();
  const { data: modules, error } = await db
    .from('modules')
    .select('id, number, title, volumes ( number, title )')
    .order('number');

  if (error) throw error;

  // `volumes` is a to-ONE embed, so PostgREST returns an object here, not an
  // array — the same shape lib/lessons.ts and lib/cms.ts already read. An
  // earlier version indexed it as `vols[0]`, which is always undefined, so the
  // "Vol N ·" prefix silently never rendered and every module in the dropdown
  // looked unplaced.
  const moduleOptions = (modules ?? []).map((m) => {
    const v = m.volumes as unknown as { number: number | null; title: string | null } | null;
    const prefix = v?.number != null ? `Vol ${v.number} · ` : '';
    return { id: m.id as number, label: `${prefix}${m.title as string}` };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="display text-2xl">New lesson</h1>
        <p className="text-sm text-dim mt-1">
          Give it a one-liner — the app drafts the whole lesson. You review the frames before anything
          is published.
        </p>
      </div>
      <NewLessonForm modules={moduleOptions} />
    </div>
  );
}
