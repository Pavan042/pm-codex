/**
 * M2 — premise in, shot list out. The authoring flow's one model call.
 *
 * ARCHITECTURE.md's first flow: this runs rarely, in the CMS, gated by review.
 * Nothing here is ever on a learner's path — a learner opening a lesson touches
 * no model at all.
 *
 * Two things constrain the model, deliberately layered:
 *
 *   1. The JSON schema is built from the LIVE cast and scene tables, so the
 *      allowed character and scene keys are literal enums in the request. The
 *      model cannot name Maya's cousin or set a scene in Lisbon, because those
 *      strings are not in the schema it is decoding against.
 *   2. validateLesson() re-checks everything anyway. The schema is a strong
 *      hint; the validator is the boundary. Never rely on the schema alone —
 *      a provider change, a refusal, or a max_tokens truncation all produce
 *      output that satisfies no schema at all.
 */
import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { createAdminClient } from '@/lib/supabase/admin';
import { ARC_TYPES, FRAME_KINDS, MOODS, POSITIONS } from '@/lib/types';
import { validateLesson, ValidationError, type DraftLesson, type Vocabulary } from '@/lib/validate';
import { BUBBLE_MAX, CARDS_EXACT, FRAMES_MAX, FRAMES_MIN, NARRATION_MAX } from '@/lib/validate';

const MODEL = 'claude-opus-5';

export type Roster = {
  cast: { key: string; name: string; role: string | null; bio: string | null }[];
  scenes: { key: string; title: string; description: string | null; tags: string[] }[];
};

/** The libraries a lesson may draw on. Read fresh — the CMS can add to them. */
export async function loadRoster(): Promise<Roster> {
  const db = createAdminClient();
  const [{ data: cast, error: cErr }, { data: scenes, error: sErr }] = await Promise.all([
    db.from('cast_members').select('key, name, role, bio').order('id'),
    db.from('scenes').select('key, title, description, tags').order('id'),
  ]);
  if (cErr) throw cErr;
  if (sErr) throw sErr;
  return {
    cast: cast ?? [],
    scenes: (scenes ?? []).map((s) => ({ ...s, tags: (s.tags as string[]) ?? [] })),
  };
}

/**
 * The JSON schema, built per-request from the live roster.
 *
 * Structured outputs reject a few JSON Schema features (recursion, minLength,
 * numeric bounds), so length limits and cross-frame rules are NOT expressed
 * here — they live in validateLesson(). What the schema is good at is closed
 * sets, and that is exactly what needs closing.
 */
function buildSchema(roster: Roster) {
  const castKeys = roster.cast.map((c) => c.key);
  const sceneKeys = roster.scenes.map((s) => s.key);

  return {
    type: 'object',
    additionalProperties: false,
    required: ['title', 'premise_situation', 'arc_type', 'frames'],
    properties: {
      title: { type: 'string', description: 'The lesson title. Concrete and specific, not a topic label.' },
      premise_situation: { type: 'string', description: 'One sentence: what happens to the protagonist.' },
      arc_type: { type: 'string', enum: [...ARC_TYPES] },
      frames: {
        type: 'array',
        description: `${FRAMES_MIN}-${FRAMES_MAX} frames, in order.`,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['kind'],
          properties: {
            kind: { type: 'string', enum: [...FRAME_KINDS] },
            scene: {
              type: 'string',
              enum: sceneKeys,
              description: 'Required on every kind except title and lookahead.',
            },
            narration: { type: 'string', description: `<= ${NARRATION_MAX} characters.` },
            meter: { type: 'integer', description: "The protagonist's judgment, -20 to 20." },
            cast: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['member', 'mood', 'position'],
                properties: {
                  member: { type: 'string', enum: castKeys },
                  mood: { type: 'string', enum: [...MOODS] },
                  position: { type: 'string', enum: [...POSITIONS] },
                },
              },
            },
            bubbles: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['speaker', 'text', 'kind'],
                properties: {
                  speaker: { type: 'string', enum: castKeys, description: 'Must be on screen in this frame.' },
                  text: { type: 'string', description: `<= ${BUBBLE_MAX} characters.` },
                  kind: { type: 'string', enum: ['speech', 'thought'] },
                },
              },
            },
            payload: {
              type: 'object',
              description: 'Kind-specific content. See the instructions for the shape each kind needs.',
              additionalProperties: true,
            },
          },
        },
      },
    },
  };
}

/**
 * The stable prefix: voice, rules, and the two libraries.
 *
 * Ordered stable-first on purpose. This block is byte-identical across every
 * generation, so it sits behind a cache breakpoint and the premise — the only
 * varying part — goes in the user turn after it.
 */
function systemPrompt(roster: Roster): string {
  const castLines = roster.cast
    .map((c) => `- ${c.key}: ${c.name}${c.role ? `, ${c.role}` : ''}${c.bio ? `. ${c.bio}` : ''}`)
    .join('\n');
  const sceneLines = roster.scenes
    .map((s) => `- ${s.key} [${s.tags.join('·')}]: ${s.title}${s.description ? ` — ${s.description}` : ''}`)
    .join('\n');

  return `You write lessons for The Product Manager's Codex: short illustrated stories that teach product judgment.

A lesson is an ordered array of FRAMES. One frame is one screen. A learner clicks through them in four to six minutes.

# The rule that matters most
You may only cast characters and set scenes that already exist. The rosters below are the complete set. There is no other character and no other place. If a premise seems to want a location that is not listed, set it in the closest one that is.

# The cast
${castLines}

# The scenes
${sceneLines}

# Frame kinds
- title: opens the lesson. payload: { kicker, title, duration }. No scene. Protagonist only.
- panel: the core storytelling frame. Scene + cast + bubbles and/or narration.
- device: a character reacting to a screen. payload: { title, rows: [[label, value], ...] }. The app draws the screen contents from rows — never describe text inside the picture.
- principle: full-screen card. payload: { title, body: [paragraph, ...], citation? }. No cast.
- framework: full-screen card, stepped one row at a time. payload: { name, version, rungs: [{ label, detail }, ...] }. No cast.
- quiz: full-screen card, must be answered to advance. payload: { question, options: [{ key, label, correct, feedback }, ...] }. Exactly one option is correct. Every option needs feedback — the wrong answers are where the teaching happens. No cast.
- lookahead: closes the lesson. payload: { text }. No scene.

# Shape of a lesson
- ${FRAMES_MIN}-${FRAMES_MAX} frames. Around 16 is typical.
- Frame 1 is the title. The last frame is the lookahead.
- Exactly ${CARDS_EXACT} card frames (principle, framework, or quiz) — and one of them must be the quiz.
- Speech bubbles: ${BUBBLE_MAX} characters maximum. Narration: ${NARRATION_MAX} maximum. These are hard limits; the renderer clips.
- A bubble's speaker must be on screen in that same frame.
- Two characters cannot share a position. Use left, mid, right, corner.

# The Judgment meter
Every story frame carries a meter value from -20 to 20. It tracks the PROTAGONIST'S judgment inside the story — not the learner's score, and never a running total of anything the learner did. It should move as the story turns: rising as they see clearly, falling as the cost of the mistake becomes visible, recovering at the end. A flat meter means the story has no turn in it.

# Voice
Write like a colleague telling you what happened, not like a textbook. Concrete over abstract: a number, a name, a specific request. The protagonist is competent and still gets it wrong — that is the whole point. Never have a character explain the lesson out loud; let the story do it and put the naming in the principle card.

Do not write text into any picture. Signs, labels, dashboards and whiteboards are drawn blank, and the app renders any words on top.`;
}

function userPrompt(brief: string, extra?: string): string {
  return `Write a lesson from this premise.

<premise>
${brief}
</premise>
${extra ? `\n${extra}\n` : ''}
Cast the protagonist from the roster. Choose the arc type that fits the premise rather than defaulting to failure_recovery.`;
}

export type GenerateResult = {
  lesson: DraftLesson;
  attempts: number;
  usage: { input: number; output: number; cacheRead: number };
};

/**
 * Draft a lesson from a one-liner or a longer brief.
 *
 * Retries once, and only on a validation failure — the retry carries the exact
 * problems back so the model fixes all of them in one pass rather than
 * discovering them one at a time. Anything else (refusal, transport error) is
 * raised: a silent second attempt at a refused request just burns money.
 */
export async function generateLesson(brief: string, opts?: { effort?: 'low' | 'medium' | 'high' }): Promise<GenerateResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      'ANTHROPIC_API_KEY is not set. Generation is the one part of this site that calls a model — ' +
        'add the key to web/.env.local and restart the dev server (Next.js reads env at boot).',
    );
  }

  const client = new Anthropic({ apiKey });
  const roster = await loadRoster();
  if (!roster.cast.length) throw new Error('No cast members in the database — nothing to cast a lesson with.');
  if (!roster.scenes.length) throw new Error('No scenes in the database — nothing to set a lesson in.');

  const vocab: Vocabulary = {
    castKeys: new Set(roster.cast.map((c) => c.key)),
    sceneKeys: new Set(roster.scenes.map((s) => s.key)),
  };

  const schema = buildSchema(roster);
  const system = systemPrompt(roster);
  const usage = { input: 0, output: 0, cacheRead: 0 };
  let carryOver: string | undefined;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 16000,
      output_config: {
        effort: opts?.effort ?? 'high',
        format: { type: 'json_schema', schema },
      },
      // The roster and the rules never vary, so they cache. Only the premise
      // below the breakpoint changes between lessons.
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: userPrompt(brief, carryOver) }],
    });

    usage.input += response.usage.input_tokens ?? 0;
    usage.output += response.usage.output_tokens ?? 0;
    usage.cacheRead += response.usage.cache_read_input_tokens ?? 0;

    // Check before reading content — a refusal returns 200 with no usable body,
    // and indexing content[0] on one throws something unhelpful.
    if (response.stop_reason === 'refusal') {
      throw new Error(
        'The model declined this premise. Rephrase it, or pick a different subject. ' +
          (response.stop_details?.explanation ?? ''),
      );
    }
    if (response.stop_reason === 'max_tokens') {
      throw new Error('The response was cut off before it finished. Try a shorter, more focused premise.');
    }

    const text = response.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') throw new Error('The model returned no text to parse.');

    let parsed: unknown;
    try {
      parsed = JSON.parse(text.text);
    } catch {
      throw new Error('The model returned something that is not valid JSON.');
    }

    try {
      return { lesson: validateLesson(parsed, vocab), attempts: attempt, usage };
    } catch (err) {
      if (!(err instanceof ValidationError) || attempt === 2) throw err;
      carryOver =
        `A previous attempt was rejected by the validator. Fix ALL of these and return the whole lesson again:\n` +
        err.problems.map((p) => `- ${p}`).join('\n');
    }
  }

  throw new Error('unreachable');
}

/**
 * Store a validated draft. Mirrors tools/lesson_to_sql.py, including the rule
 * that frames are replaced wholesale and publish state is never touched here.
 */
export async function saveDraft(lesson: DraftLesson, opts: { moduleId?: number | null; protagonist?: string }) {
  const db = createAdminClient();

  const protagonistKey = opts.protagonist ?? lesson.frames.find((f) => f.cast?.length)?.cast?.[0]?.member;
  let protagonistId: number | null = null;
  if (protagonistKey) {
    const { data } = await db.from('cast_members').select('id').eq('key', protagonistKey).maybeSingle();
    protagonistId = data?.id ?? null;
  }

  const { data: inserted, error: lErr } = await db
    .from('lessons')
    .insert({
      module_id: opts.moduleId ?? null,
      title: lesson.title,
      premise_situation: lesson.premiseSituation ?? null,
      arc_type: lesson.arcType,
      premise_protagonist: protagonistId,
      status: 'draft',
      // visibility deliberately left to its 'members' default — exposure is
      // opt-in, and a generated draft has been reviewed by nobody.
    })
    .select('id')
    .single();
  if (lErr) throw lErr;
  const lessonId = inserted.id as number;

  // Resolve keys to ids in two lookups rather than one per frame.
  const [{ data: sceneRows }, { data: castRows }] = await Promise.all([
    db.from('scenes').select('id, key'),
    db.from('cast_members').select('id, key'),
  ]);
  const sceneId = new Map((sceneRows ?? []).map((s) => [s.key as string, s.id as number]));
  const castId = new Map((castRows ?? []).map((c) => [c.key as string, c.id as number]));

  const { data: frameRows, error: fErr } = await db
    .from('lesson_frames')
    .insert(
      lesson.frames.map((f) => ({
        lesson_id: lessonId,
        ordinal: f.ordinal,
        kind: f.kind,
        scene_id: f.scene ? sceneId.get(f.scene) ?? null : null,
        narration: f.narration ?? null,
        bubbles: f.bubbles ?? [],
        payload: f.payload ?? {},
        meter: f.meter ?? null,
      })),
    )
    .select('id, ordinal');
  if (fErr) throw fErr;

  const byOrdinal = new Map((frameRows ?? []).map((r) => [r.ordinal as number, r.id as string]));
  const castLinks = lesson.frames.flatMap((f) =>
    (f.cast ?? []).map((c) => ({
      frame_id: byOrdinal.get(f.ordinal)!,
      cast_member_id: castId.get(c.member)!,
      mood: c.mood,
      position: c.position,
    })),
  );
  if (castLinks.length) {
    const { error } = await db.from('frame_cast').insert(castLinks);
    if (error) throw error;
  }

  return lessonId;
}
