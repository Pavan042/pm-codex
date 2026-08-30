/**
 * Curriculum -> Codex. The one place the two data models meet.
 *
 * The lessons in this database predate the design handoff. They use a seven-kind
 * frame vocabulary (`title`/`panel`/`device`/...) and the handoff uses a
 * six-type one (`opening`/`scene`/`evidence`/...). The mapping is close to
 * one-to-one, which is why the player is a conversion rather than a rewrite:
 *
 *     title      -> opening        principle -> principle
 *     panel      -> scene          framework -> framework   (documented extension)
 *     device     -> evidence       lookahead -> complete
 *     quiz       -> decision
 *
 * Everything that has to be INVENTED because the old model does not record it —
 * acts, bubble coordinates, data-card emphasis — is derived by a named function
 * below with its rule written down. Each is a heuristic standing in for
 * authored data, and each is one function to replace when that data arrives.
 *
 * Nothing here fetches. It takes what `@/lib/lessons` already read and reshapes
 * it, so it is pure, synchronous and trivially testable.
 */
import type { Frame, Lesson } from '@/lib/types';
import { applyJudgment, judgmentCeiling } from './judgment';
import { depthFromDifficulty, shapeFromArc } from './taxonomy';
import type {
  Act, Artwork, Bubble, CodexFrame, CodexLesson, DataRow,
} from './types';

const FRAME_TYPE_BY_KIND = {
  title: 'opening',
  panel: 'scene',
  device: 'evidence',
  quiz: 'decision',
  principle: 'principle',
  framework: 'framework',
  lookahead: 'complete',
} as const;

export type AdaptInput = {
  lesson: Lesson;
  /** scene key -> signed URL. A missing key renders on its deterministic gradient. */
  scenes: Record<string, string>;
  /** `member/mood` -> signed URL, for the cutouts on opening and complete frames. */
  cast: Record<string, string>;
  topic: string | null;
  volumeNumber: number | null;
  volumeTitle: string | null;
  difficulty: string | null;
  minutes: number | null;
  next?: { id: number; title: string } | null;
};

/* ------------------------------------------------------------------ acts -- */

/**
 * Which act each frame belongs to. Shown in the control bar's left cell.
 *
 * The old model does not record acts, so they are derived from position around
 * the decision frame, reproducing the handoff's own lesson exactly: one opening,
 * two frames of setup, everything else up to the decision is evidence, the
 * decision, then the consequences, then complete.
 *
 * Change SETUP_FRAMES to move where the setup ends.
 */
const SETUP_FRAMES = 2;

function deriveActs(frames: Frame[]): Act[] {
  const decisionAt = frames.findIndex((f) => f.kind === 'quiz');
  return frames.map((f, i) => {
    if (f.kind === 'title') return 'Opening';
    if (f.kind === 'lookahead') return 'Complete';
    if (f.kind === 'quiz') return 'You make the call';
    if (decisionAt !== -1 && i > decisionAt) return 'What happened';
    return i <= SETUP_FRAMES ? 'The setup' : 'The evidence';
  });
}

/* -------------------------------------------------------------- artwork -- */

const DEFAULT_FOCAL = { x: 0.5, y: 0.45 };

/**
 * A frame's artwork.
 *
 * The handoff wants two authored crops per scene, 16:9 and 9:16. This library
 * has one image per scene, so both crops point at it and the focal point does
 * the work — `object-position` re-frames the same file rather than letterboxing
 * it, which is what the handoff asks for when it says the aspect toggle "swaps
 * the art crop, it does not letterbox". When real 9:16 crops are delivered,
 * this is where they get wired in.
 */
function artworkFor(frame: Frame, input: AdaptInput): Artwork {
  const alt = frame.narration ?? `${input.lesson.title} — frame ${frame.ordinal}`;

  // Opening and complete frames compose a character over their own floor band,
  // so they want the cutout rather than the scene.
  if (frame.kind === 'title' || frame.kind === 'lookahead') {
    const lead = frame.cast?.[0];
    const url = lead ? input.cast[`${lead.member}/${lead.mood}`] : undefined;
    if (url) {
      return { src16x9: url, src9x16: url, cutout: true, focal: DEFAULT_FOCAL, alt, fallbackKey: null };
    }
  }

  const url = frame.scene ? input.scenes[frame.scene] : undefined;
  return {
    src16x9: url ?? null,
    src9x16: url ?? null,
    cutout: false,
    focal: DEFAULT_FOCAL,
    alt,
    fallbackKey: frame.scene ?? null,
  };
}

/* -------------------------------------------------------------- bubbles -- */

/**
 * Where each bubble sits on the frame.
 *
 * The handoff authors these coordinates per frame, against the illustration:
 * "Bubbles are positioned per frame, never auto-stacked." This library has no
 * such coordinates, so they are derived from something it DOES record — which
 * side of the frame the speaker is standing on — and laid out to a fixed set of
 * slots that cannot collide:
 *
 *   narration          always top-left, wide (420px)
 *   dialogue, speaker on the right   top-right, tail pointing down-left
 *   dialogue, speaker on the left    top-left, tail pointing down-right
 *
 * Bubbles start below the narration when there is one, and each additional
 * bubble on the SAME side drops by one step. Opposite sides may share a row —
 * two 300px bubbles fit side by side on a 1070px stage with room to spare.
 *
 * This is the function to delete when authored coordinates exist.
 */
const NARRATION_SLOT = { x: 0.04, y: 0.06, anchor: 'top-left', tail: 'none' } as const;
const DIALOGUE_STEP = 0.26;

function deriveBubbles(frame: Frame): Bubble[] {
  const out: Bubble[] = [];

  if (frame.narration) {
    out.push({
      kind: 'narration',
      text: frame.narration,
      at: { ...NARRATION_SLOT },
      maxWidth: 420,
    });
  }

  const sideOf = (speaker: string): 'left' | 'right' => {
    const cast = frame.cast?.find((c) => c.member === speaker);
    return cast?.position === 'right' || cast?.position === 'corner' ? 'right' : 'left';
  };

  const baseY = frame.narration ? 0.34 : 0.12;
  const used = { left: 0, right: 0 };

  for (const b of frame.bubbles ?? []) {
    const side = sideOf(b.speaker);
    const y = baseY + used[side] * DIALOGUE_STEP;
    used[side] += 1;
    out.push({
      kind: 'dialogue',
      text: b.text,
      at:
        side === 'right'
          ? { x: 0.72, y, anchor: 'top-right', tail: 'bottom-left' }
          : { x: 0.04, y, anchor: 'top-left', tail: 'bottom-right' },
      maxWidth: 300,
    });
  }

  // The handoff caps a scene at three bubbles. More than that is an authoring
  // problem, but the player must not stack six boxes over the artwork.
  return out.slice(0, 3);
}

/* ------------------------------------------------------------ data card -- */

/**
 * Which row of an evidence card is the one that matters, and how it reads.
 *
 * The handoff marks one row `emphasis` and tones its value good or bad. The old
 * model records neither, but it does record the frame's STORY meter — how the
 * protagonist is doing — and an evidence frame that drops the story meter is by
 * definition showing bad news. So: the last row is the point the card builds to,
 * and the story meter's direction colours it.
 *
 * Replace this the moment evidence rows carry authored tone.
 */
function deriveRows(frame: Frame, storyMeterDelta: number): DataRow[] {
  const raw = frame.payload?.rows ?? [];
  return raw.map(([label, value], i) => {
    const last = i === raw.length - 1;
    if (!last) return { label, value };
    return {
      label,
      value,
      emphasis: true,
      tone: storyMeterDelta < 0 ? 'bad' : storyMeterDelta > 0 ? 'good' : 'neutral',
    };
  });
}

/* --------------------------------------------------------------- frames -- */

function adaptFrame(
  frame: Frame,
  act: Act,
  input: AdaptInput,
  storyMeterDelta: number,
): CodexFrame {
  const artwork = artworkFor(frame, input);
  const base = { ordinal: frame.ordinal, act };
  const p = frame.payload ?? {};

  switch (FRAME_TYPE_BY_KIND[frame.kind]) {
    case 'opening':
      return {
        ...base,
        type: 'opening',
        eyebrow: p.kicker,
        title: p.title ?? input.lesson.title,
        standfirst: input.lesson.premiseSituation ?? undefined,
        cta: 'Begin',
        artwork,
      };

    case 'scene':
      return { ...base, type: 'scene', artwork, bubbles: deriveBubbles(frame) };

    case 'evidence':
      return {
        ...base,
        type: 'evidence',
        artwork,
        // An evidence frame's narration becomes its single permitted bubble; the
        // card carries the rest, so dialogue is dropped rather than crowding it.
        bubbles: deriveBubbles(frame).filter((b) => b.kind === 'narration').slice(0, 1),
        dataCard: {
          title: p.title ?? p.screen ?? 'Evidence',
          meta: p.screen && p.title ? p.screen : undefined,
          rows: deriveRows(frame, storyMeterDelta),
        },
      };

    case 'decision':
      return {
        ...base,
        type: 'decision',
        act: 'You make the call',
        eyebrow: 'Your call',
        question: p.question ?? '',
        hint: 'The story does not tell you first.',
        commitLabel: 'Lock it in',
        artwork,
        // Replaced by applyJudgment; a decision frame must always carry one.
        judgmentDelta: { value: 0, reason: '', awardedOn: 'choice' },
        options: (p.options ?? []).map((o) => ({
          id: o.key,
          text: o.label,
          readsEvidence: o.correct,
          followUp: o.feedback,
        })),
      };

    case 'principle':
      return {
        ...base,
        type: 'principle',
        // The concept name reads as an eyebrow; it is a label, not a sentence.
        eyebrow: p.citation ?? 'Codex principle',
        heading: p.title ?? '',
        body: p.body ?? [],
        artwork,
      };

    case 'framework':
      return {
        ...base,
        type: 'framework',
        eyebrow: 'Codex framework',
        name: p.name ?? 'Framework',
        version: p.version,
        rungs: p.rungs ?? [],
        artwork,
      };

    case 'complete':
      return {
        ...base,
        type: 'complete',
        act: 'Complete',
        eyebrow: 'Lesson complete',
        title: input.lesson.title,
        closing: p.text,
        nextLesson: input.next ?? null,
        artwork,
      };
  }
}

/* --------------------------------------------------------------- lesson -- */

export function adaptLesson(input: AdaptInput): CodexLesson {
  const { lesson } = input;
  const acts = deriveActs(lesson.frames);

  const frames = lesson.frames.map((f, i) => {
    const prev = lesson.frames[i - 1]?.meter ?? 0;
    return adaptFrame(f, acts[i], input, (f.meter ?? 0) - prev);
  });

  const scored = applyJudgment(frames);
  const decision = scored.find((f) => f.type === 'decision');

  return {
    id: lesson.id,
    number: lesson.number,
    volume: input.volumeNumber ?? 1,
    volumeTitle: input.volumeTitle,
    topic: input.topic ?? 'Value',
    title: lesson.title,
    standfirst: lesson.premiseSituation,
    // The shelf card wants the lesson's dilemma in one line. The decision frame
    // already states it better than anything else in the record.
    question: decision?.type === 'decision' ? decision.question : lesson.premiseSituation,
    shape: shapeFromArc(lesson.arcType),
    depth: depthFromDifficulty(input.difficulty),
    minutes: input.minutes ?? Math.max(5, Math.round(lesson.frames.length / 2)),
    judgmentCeiling: judgmentCeiling(scored),
    frames: scored,
  };
}
