'use client';

/**
 * The generate form. A client component for one reason: this call takes tens of
 * seconds, and a plain form that sits there with no pending state for a minute
 * and a half is indistinguishable from a broken one. Everything else in the CMS
 * stays as plain forms.
 *
 * The subject textarea is the whole point of R3.1's split — the reviewer edits
 * the subject, and only the subject. The locked prefix and constraints are shown
 * below it read-only, because knowing what is actually being sent is the
 * difference between editing a prompt and guessing at one.
 */
import { useActionState } from 'react';
import { generateScene, type SceneActionState } from '../actions';
import { SpeedField } from '../speed-field';
import type { SpeedRecipe } from '@/lib/images/localsd';

const EMPTY: SceneActionState = { ok: true, message: '' };

export function GenerateForm({
  sceneKey,
  initialSubject,
  authored,
  initialSubjectSd15,
  authoredSd15,
  sd15Negative,
  sd15Prefix,
  loras,
  recipes,
  defaultSpeedLora,
  parentId,
  stylePrefix,
  constraints,
  disabledReason,
}: {
  sceneKey: string;
  initialSubject: string;
  authored: boolean;
  initialSubjectSd15: string;
  authoredSd15: boolean;
  sd15Negative: string;
  sd15Prefix: string;
  /** Discovered from the local server. Empty when it is not running. */
  loras: string[];
  /**
   * The few-step recipe table, served by the SD server so this dropdown does not
   * keep a second copy of the step counts that can drift from the ones that run.
   */
  recipes: SpeedRecipe[];
  /** Which speed option is preselected. The project default, not necessarily none. */
  defaultSpeedLora: string;
  parentId: string | null;
  stylePrefix: string;
  constraints: string;
  /** Non-null greys out the button and says why. Daily cap, or a missing migration. */
  disabledReason: string | null;
}) {
  const [state, action, pending] = useActionState(generateScene, EMPTY);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="scene_key" value={sceneKey} />
      <input type="hidden" name="parent_id" value={parentId ?? ''} />

      <div>
        <div className="flex items-baseline justify-between gap-4">
          <label htmlFor="subject_sd15" className="eyebrow">
            SD 1.5 subject — used by the local provider
          </label>
          <span className="text-[11px] text-dim/70">
            {authoredSd15 ? 'authored for this key' : 'auto-condensed — edit before generating'}
          </span>
        </div>
        <textarea
          id="subject_sd15"
          name="subject_sd15"
          defaultValue={initialSubjectSd15}
          rows={5}
          spellCheck
          className="mt-2 w-full rounded-lg border border-edge bg-stage/60 px-3 py-2 font-mono text-[12px] leading-relaxed text-ink focus:border-accent focus:outline-none"
        />
        <p className="mt-1.5 text-[11px] text-dim/70">
          Keep this to roughly 40 words of concrete nouns. SD 1.5 reads only 77 tokens and matches
          keywords rather than following instructions — geometry described in prose is wasted budget,
          and anything past the limit is chunked with steeply falling adherence.
        </p>
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-4">
          <label htmlFor="subject" className="eyebrow">
            Long subject — used by fal and Gemini
          </label>
          <span className="text-[11px] text-dim/70">
            {authored ? 'authored for this key' : 'derived from the seed row — edit before generating'}
          </span>
        </div>
        <textarea
          id="subject"
          name="subject"
          defaultValue={initialSubject}
          rows={14}
          spellCheck
          className="mt-2 w-full rounded-lg border border-edge bg-stage/60 px-3 py-2 font-mono text-[12px] leading-relaxed text-ink focus:border-accent focus:outline-none"
        />
      </div>

      {/*
        FOUR CONTROLS WERE REMOVED HERE, and they are hidden inputs now rather
        than deletions — the server action's signature is unchanged and every
        provider code path still exists for the day one of them is worth using.
        What went is the *choosing*, because none of these offered a working
        alternative and a dropdown whose other options fail is worse than no
        dropdown: it reads as a decision the reviewer is expected to make.

          * Provider — Gemini answers 429 `limit: 0` on every image model
            (verified, twice), which means "not on your tier" and needs billing
            on the key's Cloud project. fal needs a funded prepaid balance, and
            paid providers are deferred by a locked decision until there is
            traction. Local SD 1.5 is the only one that generates anything.
          * Model tier — Gemini-only, so it died with the provider select.
          * Style LoRA — every one of the 35 generations to date used
            flat-illustration, and STATE.md records that base SD 1.5 simply
            cannot reach this project's register. "None" is a documented failure.
          * LoRA strength — every generation used 1.0.

        Restoring any of them is re-adding a <select> around the same `name`.
        Changing the fixed values is `prompt-sd15.ts` / `localsd.ts`, which is
        where the measurements behind them already live.
      */}
      <input type="hidden" name="provider" value="local" />
      <input type="hidden" name="tier" value="draft" />
      <input type="hidden" name="lora" value={loras[0] ?? ''} />
      <input type="hidden" name="lora_scale" value="1.0" />

      {/* The removed dropdowns still carried information even when nobody
          changed them: what is about to run. That is worth keeping — it is the
          first thing you want when an image comes back wrong. */}
      <p className="text-[11px] text-dim/70">
        Runs on <span className="text-dim">local SD 1.5</span>, free, on this machine&apos;s GPU
        {loras[0] ? (
          <>
            {' '}
            with the <span className="text-dim">{loras[0].replace(/\.safetensors$/, '')}</span> style
            LoRA at strength 1.0
          </>
        ) : null}
        . No key, no quota, nothing to enable.
      </p>

      <div className="flex flex-wrap items-end gap-4">
        <SpeedField id="speed_lora" recipes={recipes} defaultValue={defaultSpeedLora} />
        <div>
          <label htmlFor="seed" className="eyebrow">
            Seed (optional)
          </label>
          <input
            id="seed"
            name="seed"
            inputMode="numeric"
            placeholder="random"
            className="mt-1.5 block w-32 rounded-md border border-edge bg-stage/60 px-3 py-1.5 font-mono text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={pending || Boolean(disabledReason)}
          className="cms-primary rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-deep transition-colors disabled:opacity-50"
        >
          {pending ? 'Generating — this takes a while…' : 'Generate'}
        </button>
        {disabledReason && <span className="text-xs text-warn">{disabledReason}</span>}
      </div>

      {pending && (
        <p className="text-xs text-dim">
          Image generation runs tens of seconds. Leaving this page cancels nothing — the revision still
          lands — but you will not see the result until you come back.
        </p>
      )}

      {state.message && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            state.ok ? 'border-success/30 bg-success/10 text-success' : 'border-warn/30 bg-warn/10 text-warn'
          }`}
        >
          <p>{state.message}</p>
          {state.warnings?.length ? (
            <ul className="mt-2 space-y-1 text-xs text-dim">
              {state.warnings.map((w) => (
                <li key={w}>— {w}</li>
              ))}
            </ul>
          ) : null}
          {state.ok && <p className="mt-2 text-xs text-dim">Reload to see it below.</p>}
        </div>
      )}

      <details className="rounded-lg border border-edge bg-chrome/20 px-4 py-3">
        <summary className="cursor-pointer text-xs text-dim">
          What gets sent around this — locked, not editable
        </summary>
        <div className="mt-3 space-y-3">
          <div>
            <div className="eyebrow">SD 1.5 · style prefix, then your subject</div>
            <pre className="mt-1 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-dim/80">
              {sd15Prefix}
            </pre>
          </div>
          <div>
            <div className="eyebrow">SD 1.5 · negative prompt</div>
            <pre className="mt-1 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-dim/80">
              {sd15Negative}
            </pre>
            <p className="mt-1 text-[11px] text-dim/70">
              The prohibitions, inverted. This is the upside of SD 1.5 — a negative prompt gets its own
              encoder pass and genuinely suppresses, where Gemini can only be asked nicely in prose.
            </p>
          </div>
          <div>
            <div className="eyebrow">Style prefix — sent before the subject</div>
            <pre className="mt-1 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-dim/80">
              {stylePrefix}
            </pre>
          </div>
          <div>
            <div className="eyebrow">Constraints — sent after the subject</div>
            <pre className="mt-1 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-dim/80">
              {constraints}
            </pre>
          </div>
          <p className="text-[11px] text-dim/70">
            These two are code constants (M7 R3.1). They are what makes thirty rooms look like one world,
            so nothing — not a reviewer, not a model — rewrites them per scene.
          </p>
        </div>
      </details>
    </form>
  );
}
