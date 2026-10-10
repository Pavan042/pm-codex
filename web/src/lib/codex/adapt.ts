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
import { DECISION_BONUS, meterRange } from './judgment';
import { depthFromDifficulty, lessonMinutes, shapeFromArc } from './taxonomy';
import type {
  Act, Artwork, Bubble, CastFigure, CodexFrame, CodexLesson, DataRow,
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
      // The full-screen player stands the character in a room. Title frames
      // carry no scene of their own, so they borrow the nearest one in the
      // lesson: the opening takes the first room, the closing frame the last.
      const scenes = input.lesson.frames.map((f) => f.scene).filter(Boolean) as string[];
      const key = frame.scene ?? (frame.kind === 'title' ? scenes[0] : scenes[scenes.length - 1]) ?? null;
      return {
        src16x9: url, src9x16: url, cutout: true, focal: DEFAULT_FOCAL, alt, fallbackKey: null,
        backdrop: key ? { src: input.scenes[key] ?? null, key } : undefined,
      };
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
 * The narration bubble, and only the narration bubble.
 *
 * The handoff authors bubble coordinates per frame against a finished
 * illustration. Dialogue here does NOT use that mechanism, because the artwork
 * is composited rather than finished: see `deriveCast`, where a line is pinned
 * to the character who says it. Narration belongs to the frame rather than to
 * anyone in it, so it keeps the handoff's fixed top-left slot.
 */
const NARRATION_SLOT = { x: 0.04, y: 0.06, anchor: 'top-left', tail: 'none' } as const;

function deriveBubbles(frame: Frame): Bubble[] {
  if (!frame.narration) return [];
  return [{
    kind: 'narration',
    text: frame.narration,
    at: { ...NARRATION_SLOT },
    maxWidth: 420,
  }];
}

/* ----------------------------------------------------------------- cast -- */

/**
 * The characters standing in a frame, each carrying their own lines.
 *
 * The handoff assumes one illustration per frame with the characters already in
 * it, and authors speech bubbles at fixed coordinates against that picture.
 * This curriculum works the other way round: the scene is an empty room and the
 * cast are separate cutouts placed at left/mid/right. So dialogue is attached
 * to its SPEAKER rather than to a coordinate — which is also what the previous
 * reader did, and it is strictly better here, because a bubble pinned to a
 * coordinate has no idea whether a face is underneath it.
 */
function deriveCast(frame: Frame, input: AdaptInput): CastFigure[] {
  return (frame.cast ?? []).map((c) => ({
    member: c.member,
    mood: c.mood,
    position: c.position,
    url: input.cast[`${c.member}/${c.mood}`] ?? null,
    says: (frame.bubbles ?? [])
      .map((b, order) => ({ ...b, order }))
      .filter((b) => b.speaker === c.member)
      .map((b) => ({ kind: b.kind, text: b.text, order: b.order })),
  }));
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
  storyMeter: number,
  storyMeterDelta: number,
): CodexFrame {
  const artwork = artworkFor(frame, input);
  const base = { ordinal: frame.ordinal, act, storyMeter };
  const p = frame.payload ?? {};

  switch (FRAME_TYPE_BY_KIND[frame.kind]) {
    case 'opening':
      return {
        ...base,
        type: 'opening',
        eyebrow: p.kicker,
        title: p.title ?? input.lesson.title,
        // The authored hook, never the premise: `premise_situation` states the
        // story's twist (it is a reviewer's line), and a cover that gives away
        // the turn removes the prediction the decision depends on. The premise
        // stays the fallback for a lesson nobody has written a hook for yet.
        standfirst: p.standfirst ?? input.lesson.premiseSituation ?? undefined,
        cta: 'Begin',
        artwork,
      };

    case 'scene':
      return {
        ...base,
        type: 'scene',
        artwork,
        bubbles: deriveBubbles(frame),
        cast: deriveCast(frame, input),
      };

    case 'evidence':
      return {
        ...base,
        type: 'evidence',
        artwork,
        // An evidence frame's narration becomes its single permitted bubble; the
        // data card carries the rest of the load.
        bubbles: deriveBubbles(frame),
        cast: deriveCast(frame, input),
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
        // The reader's bonus, applied to every frame from here on once locked.
        judgmentDelta: {
          value: DECISION_BONUS.correct,
          reason: 'you read the evidence, not the label',
          awardedOn: 'choice',
        },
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
        cast: deriveCast(frame, input),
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
        cast: deriveCast(frame, input),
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

/**
 * Lend the protagonist to the frames that reflect on the story.
 *
 * `principle` and `framework` frames record a scene but no cast — the previous
 * reader covered the whole stage with a card, so nobody ever saw the room. The
 * handoff's principle frame does the opposite: it shows the artwork at full
 * brightness beside the prose, and an empty office there reads as a missing
 * character rather than as a deliberately quiet shot.
 *
 * So a principle, framework or decision frame with no cast of its own borrows the LEAD figure
 * from the last frame that had one, with no dialogue. It is the same person the
 * reader has been following, standing in the same room, one beat later.
 *
 * They arrive THINKING, not with the face they last wore: a lead carried in
 * from a shocked beat would otherwise stand through the principle with her
 * hands on her cheeks. `REFLECTIVE` is tried in order against the poses this
 * character actually has; none available keeps the last pose.
 *
 * This is the only place the adapter invents a character's presence. To turn it
 * off, return `frames` unchanged.
 */
const REFLECTIVE: Record<'principle' | 'framework' | 'decision', string[]> = {
  principle: ['think', 'neutral'],
  framework: ['determined', 'think', 'neutral'],
  decision: ['skeptical', 'think', 'neutral'],
};

function carryCast(frames: CodexFrame[], poses: Record<string, string>): CodexFrame[] {
  let lead: CastFigure | null = null;

  return frames.map((f) => {
    if ('cast' in f && f.cast && f.cast.length > 0) {
      lead = f.cast[0];
      return f;
    }
    if ((f.type === 'principle' || f.type === 'framework' || f.type === 'decision') && lead) {
      const who: CastFigure = lead;
      const mood = REFLECTIVE[f.type].find((m) => poses[`${who.member}/${m}`]);
      const pose = mood ? { mood, url: poses[`${who.member}/${mood}`] } : {};
      return { ...f, cast: [{ ...who, ...pose, says: [] }] };
    }
    return f;
  });
}

/* --------------------------------------------------------------- lesson -- */

export function adaptLesson(input: AdaptInput): CodexLesson {
  const { lesson } = input;
  const acts = deriveActs(lesson.frames);

  /*
   * The story meter, carried forward.
   *
   * Title frames and a few others leave `meter` null, which means "unchanged"
   * rather than "zero" — reading a null as 0 would drop the rail to the middle
   * every time the author simply had nothing new to say.
   */
  let running = 0;
  const frames = lesson.frames.map((f, i) => {
    const previous = running;
    /*
     * THE STORY PAUSES AT THE DECISION.
     *
     * A quiz frame carries its own authored meter like any other, but applying
     * it means the rail moves at the exact moment the reader is being asked to
     * decide — for something they did not do — and then the commit blends the
     * two. In one lesson that showed a "-2" while the question was open and a
     * "+6" after a call worth +8: neither number meant anything.
     *
     * Holding the previous value makes the decision frame's ONLY movement the
     * reader's own, which is what the whole mechanic rests on. The authored
     * value is not lost; the next frame picks the arc back up.
     */
    if (f.meter != null && f.kind !== 'quiz') running = f.meter;
    return adaptFrame(f, acts[i], input, running, running - previous);
  });

  const scored = carryCast(frames, input.cast);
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
    minutes: input.minutes ?? lessonMinutes(lesson.frames.length),
    meterRange: meterRange(scored),
    frames: scored,
  };
}
