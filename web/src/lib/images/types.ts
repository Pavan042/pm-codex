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
 */
export const TIERS = ['draft', 'final'] as const;
export type Tier = (typeof TIERS)[number];
