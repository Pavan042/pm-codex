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
import { SD15_FEWSTEP_GUIDANCE } from '@/lib/images/prompt-sd15';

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

/**
 * THIS LABEL USED TO CLAIM ", no negative prompt" ON FOUR OF THE SIX RECIPES,
 * AND THAT WAS WRONG ABOUT THIS APP.
 *
 * `r.keeps_negative` is honest metadata about ByteDance's published recipe: those
 * variants are specified at guidance 0, and with CFG off diffusers never runs the
 * unconditional pass a negative prompt steers away from, so it would indeed be
 * inert. But `scenes.ts` does not send the published guidance. It sends
 * `SD15_FEWSTEP_GUIDANCE` — 1.5, chosen as the cheapest value that still clears
 * the server's `guidance > 1.0` test — for EVERY speed LoRA, precisely so the
 * prohibitions keep applying. Confirmed in the server log: `guidance=1.5`.
 *
 * So the suffix was telling a reviewer to avoid the fast recipes to keep the
 * per-key prohibitions in `SD15_NEGATIVE_EXTRA`, when those recipes never lost
 * them. Exactly backwards, on the control most likely to be changed.
 *
 * The label now states the effective guidance instead of a claim about the
 * negative prompt. `keeps_negative` stays on the type — it is still true about
 * the recipe, and it is what `SD15_FEWSTEP_GUIDANCE` exists to override.
 */
export function speedLabel(r: SpeedRecipe): string {
  const secs = SPEED_SECONDS[r.file];
  const guidance = r.file ? SD15_FEWSTEP_GUIDANCE : r.guidance;
  return `${r.steps} step${r.steps === 1 ? '' : 's'} — ${secs ?? '?'}s, guidance ${guidance}`;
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
