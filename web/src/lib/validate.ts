/**
 * The code-side validator — ARCHITECTURE.md's free step between the model and
 * Postgres, and M8 R3.2's typed-rendering control.
 *
 * This is the security boundary for generated content, not a quality filter. A
 * model that invents a frame kind, casts a character that does not exist, or
 * sets a lesson somewhere with no artwork produces output the renderer cannot
 * draw — and a renderer that quietly handles anything is a renderer that will
 * draw whatever a poisoned row contains. So an unknown value is a hard failure
 * here, never a fallback later.
 *
 * It deliberately mirrors tools/validate_lesson.py. The Python version gates
 * hand-authored JSON on the way in; this one gates model output on the way in.
 * Same rules, two doors. If you change a rule, change both — and the canonical
 * numbers live in spec/ARCHITECTURE.md, not in either copy.
 */
import {
  ARC_TYPES, FRAME_KINDS, MOODS, POSITIONS,
  type ArcType, type Bubble, type CastOnFrame, type Frame, type FrameKind,
} from '@/lib/types';

// ARCHITECTURE.md canonical figures. Do not drift these.
export const BUBBLE_MAX = 140;
export const NARRATION_MAX = 200;
export const FRAMES_MIN = 12;
export const FRAMES_MAX = 20;
export const CARDS_EXACT = 2;

/** Only these two may omit a scene — everything else is set somewhere. */
const NO_SCENE_NEEDED: ReadonlySet<string> = new Set(['title', 'lookahead']);
const CARD_KINDS: ReadonlySet<string> = new Set(['principle', 'framework', 'quiz']);

export type Vocabulary = {
  castKeys: ReadonlySet<string>;
  sceneKeys: ReadonlySet<string>;
};

export type DraftLesson = {
  title: string;
  premiseSituation?: string;
  arcType: ArcType;
  frames: Frame[];
};

export class ValidationError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Lesson failed validation:\n  - ${problems.join('\n  - ')}`);
    this.name = 'ValidationError';
    this.problems = problems;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Validate an untrusted lesson object against the closed vocabulary.
 *
 * Returns a typed DraftLesson or throws with every problem found — all of them,
 * not just the first. The model gets the whole list back on a retry, so one
 * round trip fixes everything rather than surfacing faults one at a time.
 */
export function validateLesson(raw: unknown, vocab: Vocabulary): DraftLesson {
  const problems: string[] = [];
  const E = (m: string) => problems.push(m);

  if (!isRecord(raw)) throw new ValidationError(['output was not an object']);

  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) E('lesson.title is missing or empty');

  const arcType = raw.arc_type;
  if (typeof arcType !== 'string' || !(ARC_TYPES as readonly string[]).includes(arcType)) {
    E(`lesson.arc_type ${JSON.stringify(arcType)} is not one of ${ARC_TYPES.join(', ')}`);
  }

  const frames = Array.isArray(raw.frames) ? raw.frames : [];
  if (frames.length < FRAMES_MIN || frames.length > FRAMES_MAX) {
    E(`a lesson is ${FRAMES_MIN}-${FRAMES_MAX} frames; got ${frames.length}`);
  }

  const kinds: string[] = [];
  const clean: Frame[] = [];

  frames.forEach((f, idx) => {
    const ord = idx + 1;
    if (!isRecord(f)) { E(`frame ${ord}: not an object`); return; }

    // --- kind: the closed set. An unknown kind is the failure this file exists for.
    const kind = f.kind;
    if (typeof kind !== 'string' || !(FRAME_KINDS as readonly string[]).includes(kind)) {
      E(`frame ${ord}: kind ${JSON.stringify(kind)} is not in the vocabulary (${FRAME_KINDS.join(', ')})`);
      return;
    }
    kinds.push(kind);

    // --- scene: must exist in the seeded index. This is what stops the model
    //     setting a lesson somewhere no photograph or illustration exists.
    const scene = f.scene;
    if (!NO_SCENE_NEEDED.has(kind)) {
      if (typeof scene !== 'string' || !scene) {
        E(`frame ${ord} (${kind}): no scene — only ${[...NO_SCENE_NEEDED].join('/')} may omit one`);
      } else if (!vocab.sceneKeys.has(scene)) {
        E(`frame ${ord}: scene ${JSON.stringify(scene)} is not in the seeded index`);
      }
    } else if (scene !== undefined && scene !== null) {
      E(`frame ${ord} (${kind}): must not carry a scene`);
    }

    // --- narration
    const narration = f.narration;
    if (narration !== undefined && narration !== null) {
      if (typeof narration !== 'string') E(`frame ${ord}: narration is not text`);
      else if (narration.length > NARRATION_MAX) {
        E(`frame ${ord}: narration is ${narration.length} chars, limit ${NARRATION_MAX}`);
      }
    }

    // --- meter
    const meter = f.meter;
    if (meter !== undefined && meter !== null) {
      if (typeof meter !== 'number' || !Number.isInteger(meter) || meter < -20 || meter > 20) {
        E(`frame ${ord}: meter must be a whole number between -20 and 20`);
      }
    }

    // --- cast: every member must exist, with a real mood and position
    const castRaw = Array.isArray(f.cast) ? f.cast : [];
    const cast: CastOnFrame[] = [];
    const present = new Set<string>();
    const seenPositions = new Set<string>();

    castRaw.forEach((c) => {
      if (!isRecord(c)) { E(`frame ${ord}: a cast entry is not an object`); return; }
      const member = c.member, mood = c.mood, position = c.position;
      let ok = true;

      if (typeof member !== 'string' || !vocab.castKeys.has(member)) {
        E(`frame ${ord}: cast member ${JSON.stringify(member)} is not in the roster`); ok = false;
      }
      if (typeof mood !== 'string' || !(MOODS as readonly string[]).includes(mood)) {
        E(`frame ${ord}: mood ${JSON.stringify(mood)} is not one of ${MOODS.join(', ')}`); ok = false;
      }
      if (typeof position !== 'string' || !(POSITIONS as readonly string[]).includes(position)) {
        E(`frame ${ord}: position ${JSON.stringify(position)} is not one of ${POSITIONS.join(', ')}`); ok = false;
      }
      // Two figures on one mark would render exactly on top of each other.
      if (typeof position === 'string' && seenPositions.has(position)) {
        E(`frame ${ord}: two cast members both at ${position}`); ok = false;
      }
      if (ok) {
        seenPositions.add(position as string);
        present.add(member as string);
        cast.push({ member: member as string, mood: mood as CastOnFrame['mood'], position: position as CastOnFrame['position'] });
      }
    });

    // --- bubbles: a speaker who is not on screen has nothing to speak from
    const bubblesRaw = Array.isArray(f.bubbles) ? f.bubbles : [];
    const bubbles: Bubble[] = [];
    bubblesRaw.forEach((b) => {
      if (!isRecord(b)) { E(`frame ${ord}: a bubble is not an object`); return; }
      const { speaker, text, kind: bKind } = b;
      let ok = true;
      if (typeof speaker !== 'string' || !present.has(speaker)) {
        E(`frame ${ord}: bubble speaker ${JSON.stringify(speaker)} is not on screen in this frame`); ok = false;
      }
      if (typeof text !== 'string' || !text.trim()) {
        E(`frame ${ord}: bubble has no text`); ok = false;
      } else if (text.length > BUBBLE_MAX) {
        E(`frame ${ord}: bubble is ${text.length} chars, limit ${BUBBLE_MAX}`); ok = false;
      }
      if (bKind !== 'speech' && bKind !== 'thought') {
        E(`frame ${ord}: bubble kind must be "speech" or "thought"`); ok = false;
      }
      if (ok) bubbles.push({ speaker: speaker as string, text: text as string, kind: bKind as Bubble['kind'] });
    });

    if (bubbles.length && !cast.length) E(`frame ${ord}: bubbles but nobody on screen`);

    // --- payload: per-kind shape. Checked because a card renders from payload
    //     alone — a framework missing its rungs is a blank screen, not an error.
    const payload = isRecord(f.payload) ? f.payload : {};
    const need = (field: string) => {
      const v = payload[field];
      if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) {
        E(`frame ${ord} (${kind}): payload.${field} is required`);
      }
    };
    if (kind === 'title') { need('kicker'); need('title'); }
    if (kind === 'principle') {
      need('title');
      if (!Array.isArray(payload.body) || payload.body.length === 0) {
        E(`frame ${ord} (principle): payload.body must be a non-empty array of paragraphs`);
      }
    }
    if (kind === 'framework') {
      need('name');
      const rungs = payload.rungs;
      if (!Array.isArray(rungs) || rungs.length < 2) {
        E(`frame ${ord} (framework): payload.rungs needs at least 2 rows`);
      } else if (!rungs.every((r) => isRecord(r) && typeof r.label === 'string' && typeof r.detail === 'string')) {
        E(`frame ${ord} (framework): every rung needs a label and a detail`);
      }
    }
    if (kind === 'quiz') {
      need('question');
      const options = payload.options;
      if (!Array.isArray(options) || options.length < 2) {
        E(`frame ${ord} (quiz): needs at least 2 options`);
      } else {
        const correct = options.filter((o) => isRecord(o) && o.correct === true);
        if (correct.length !== 1) {
          E(`frame ${ord} (quiz): exactly one option must be correct, found ${correct.length}`);
        }
        // Feedback per option is the whole point of a quiz frame — without it a
        // wrong answer teaches nothing, which is worse than not asking.
        if (!options.every((o) => isRecord(o) && typeof o.feedback === 'string' && o.feedback.trim())) {
          E(`frame ${ord} (quiz): every option needs feedback`);
        }
      }
    }
    if (kind === 'lookahead') need('text');
    if (kind === 'device') {
      need('title');
      if (!Array.isArray(payload.rows) || payload.rows.length === 0) {
        E(`frame ${ord} (device): payload.rows must be a non-empty array of [label, value] pairs`);
      }
    }

    clean.push({
      ordinal: ord,
      kind: kind as FrameKind,
      scene: typeof scene === 'string' ? scene : undefined,
      narration: typeof narration === 'string' ? narration : undefined,
      meter: typeof meter === 'number' ? meter : undefined,
      cast,
      bubbles,
      payload: payload as Frame['payload'],
    });
  });

  // --- shape of the whole lesson -----------------------------------------
  if (kinds.length) {
    if (kinds[0] !== 'title') E('frame 1 must be the title frame');
    if (kinds[kinds.length - 1] !== 'lookahead') E('the last frame must be a lookahead');
    if (kinds.filter((k) => k === 'title').length !== 1) E('exactly one title frame');
    if (kinds.filter((k) => k === 'lookahead').length !== 1) E('exactly one lookahead frame');

    const cards = kinds.filter((k) => CARD_KINDS.has(k)).length;
    if (cards !== CARDS_EXACT) {
      E(`a lesson carries exactly ${CARDS_EXACT} card frames (principle/framework/quiz); got ${cards}`);
    }
    if (!kinds.includes('quiz')) {
      E('every lesson needs a quiz frame — M3 makes the lesson a conversation, not a page');
    }
  }

  if (problems.length) throw new ValidationError(problems);

  return {
    title,
    premiseSituation: typeof raw.premise_situation === 'string' ? raw.premise_situation : undefined,
    arcType: arcType as ArcType,
    frames: clean,
  };
}
