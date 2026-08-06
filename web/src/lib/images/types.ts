/** Shared shapes for the image pipeline. No side effects — safe to import anywhere. */

export type SceneRow = {
  id: number;
  key: string;
  title: string;
  description: string | null;
  tags: string[];
  storagePath: string | null;
  attribution: string | null;
};

export const REVISION_STATUSES = ['draft', 'approved', 'rejected', 'superseded'] as const;
export type RevisionStatus = (typeof REVISION_STATUSES)[number];

export type AssetRevision = {
  id: string;
  sceneId: number | null;
  revision: number;
  parentId: string | null;
  subjectPrompt: string | null;
  fullPrompt: string | null;
  seed: string | null;
  model: string | null;
  referenceIds: string[];
  status: RevisionStatus;
  inReferenceSet: boolean;
  feedback: string | null;
  altText: string | null;
  storagePath: string | null;
  attribution: string | null;
  createdAt: string;
};

/**
 * Two tiers, per M7 R7.1. Drafting is where the volume is, so it runs on the
 * cheap model; anything that will join the reference set is generated on the
 * expensive one, because the reference set is the consistency mechanism and a
 * weak image in it propagates.
 *
 * Only meaningful for the Gemini provider — fal's Z-Image-Turbo is one model at
 * one price, so a tier there would be a control that does nothing.
 */
export const TIERS = ['draft', 'final'] as const;
export type Tier = (typeof TIERS)[number];

/**
 * Which service draws the picture.
 *
 * `fal` is the default because Gemini image generation turned out to need
 * billing on the key's Google Cloud project — every image model answers 429
 * `limit: 0` without it — and the key then hit its rate limit as well.
 *
 * THE THREE ARE NOT INTERCHANGEABLE, and the differences are not just price:
 *
 *   local   SD 1.5 on this machine's GPU. FREE and unmetered — no key, no
 *           quota, nothing a provider can withdraw. 77-token prompt ceiling, no
 *           references, ~40s per image, and 2022-era quality. Its prompt
 *           contract is a different shape: see prompt-sd15.ts.
 *   fal     Z-Image-Turbo, ~$0.003 per image. Modern quality, one call, native
 *           16:9. Text-to-image only on this endpoint, so NO references.
 *   gemini  the only one that accepts reference images, so the only one where
 *           M7 R4.3's reference locking works and consistency compounds as the
 *           library grows. Needs billing enabled.
 *
 * The reference-image column is the one that matters architecturally. Without
 * it, the locked style prefix is the ENTIRE mechanism holding thirty rooms in
 * one visual register — good enough to answer "is a generated scene better than
 * the gradient at all", weaker for building the library.
 *
 * `local` is the default because it is the only one that costs nothing and
 * cannot be taken away.
 */
export const PROVIDERS = ['local', 'fal', 'gemini'] as const;
export type Provider = (typeof PROVIDERS)[number];
