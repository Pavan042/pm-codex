'use client';

/**
 * The Speed dropdown, shared by the single-scene form and the batch form.
 *
 * One component rather than the same `<select>` twice, because the two lists have
 * to agree. A batch run that silently uses the 28-step baseline while the single
 * form defaults to 8-step is the kind of divergence nobody notices until they
 * wonder why the batch took forty minutes.
 */
import type { SpeedRecipe } from '@/lib/images/localsd';

/**
 * Measured on this machine's GTX 1050 Ti at 768x432 — see
 * tools/sd15/bench-out/results.md. Hardcoded rather than served, because the
 * server knows its recipes but not how long they take on this hardware, and a
 * number the reviewer can see beats a spinner they cannot predict.
 *
 * These will be wrong on other hardware. Acceptable for a single-machine CMS —
 * the label is a hint, not a contract — and `?? '?'` handles a recipe added to
 * the server without a timing here.
 */
const SPEED_SECONDS: Record<string, number> = {
  'Hyper-SD15-1step-lora.safetensors': 37,
  'Hyper-SD15-2steps-lora.safetensors': 45,
  'Hyper-SD15-4steps-lora.safetensors': 61,
  'Hyper-SD15-8steps-lora.safetensors': 94,
  'Hyper-SD15-8steps-CFG-lora.safetensors': 96,
  'Hyper-SD15-12steps-CFG-lora.safetensors': 130,
};

const SELECT_CLASS =
  'mt-1.5 block rounded-md border border-edge bg-stage/60 px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none';

export function speedLabel(r: SpeedRecipe): string {
  const secs = SPEED_SECONDS[r.file];
  return (
    `${r.steps} step${r.steps === 1 ? '' : 's'} — ${secs ?? '?'}s` +
    // Worth saying on the option itself. With CFG off the negative prompt is
    // discarded entirely, and that is not a subtle quality difference — it is
    // ~55 tokens of prohibitions silently ceasing to apply.
    `${r.keeps_negative ? '' : ', no negative prompt'}`
  );
}

export function SpeedField({
  id,
  recipes,
  defaultValue,
}: {
  /** Distinct per form, since both can be on one page in principle. */
  id: string;
  recipes: SpeedRecipe[];
  defaultValue: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="eyebrow">
        Speed <span className="normal-case tracking-normal opacity-60">(local only)</span>
      </label>
      <select id={id} name="speed_lora" defaultValue={defaultValue} className={SELECT_CLASS}>
        <option value="">28 steps — 172s, baseline</option>
        {recipes.map((r) => (
          <option key={r.file} value={r.file}>
            {speedLabel(r)}
          </option>
        ))}
      </select>
    </div>
  );
}
