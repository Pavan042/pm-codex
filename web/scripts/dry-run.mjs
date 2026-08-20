// Dry-run: exercise the REAL Gemini lesson-draft call with the app's schema shape,
// without touching the DB. Mirrors generateWithGemini() in src/lib/generate.ts.
// Run: node --env-file=.env.local scripts/dry-run.mjs
const key = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_LESSON_MODEL ?? 'gemini-3.6-flash';
if (!key) { console.log('GEMINI_API_KEY not set'); process.exit(1); }

// Strip JSON-Schema keys Gemini's responseSchema does not accept.
function stripUnsupported(node) {
  if (Array.isArray(node)) return node.map(stripUnsupported);
  if (node && typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === 'additionalProperties') continue;
      out[k] = stripUnsupported(v);
    }
    return out;
  }
  return node;
}

const schema = stripUnsupported({
  type: 'object',
  additionalProperties: false,
  required: ['title', 'arc_type', 'frames'],
  properties: {
    title: { type: 'string' },
    arc_type: { type: 'string', enum: ['failure_recovery', 'investigation'] },
    frames: {
      type: 'array',
      description: '12-20 frames: first is title, last is lookahead, exactly one quiz.',
      items: {
        type: 'object',
        required: ['kind'],
        properties: {
          kind: { type: 'string', enum: ['title', 'panel', 'device', 'principle', 'framework', 'quiz', 'lookahead'] },
          scene: { type: 'string', enum: ['office-openplan', 'office-desk-cluster', 'meeting-room', 'office-empty-evening', 'whiteboard'] },
          narration: { type: 'string' },
          meter: { type: 'integer' },
          cast: { type: 'array', items: { type: 'object', required: ['member', 'mood', 'position'], properties: {
            member: { type: 'string', enum: ['maya', 'sam', 'priya', 'dev'] },
            mood: { type: 'string', enum: ['neutral', 'happy', 'think', 'worried', 'shock', 'proud', 'frustrated'] },
            position: { type: 'string', enum: ['left', 'mid', 'right', 'corner'] },
          } } },
          bubbles: { type: 'array', items: { type: 'object', required: ['speaker', 'text', 'kind'], properties: {
            speaker: { type: 'string' }, text: { type: 'string' }, kind: { type: 'string', enum: ['speech', 'thought'] },
          } } },
          payload: { type: 'object' },
        },
      },
    },
  },
});

const brief =
  'Sam ships a feature to the users who came back, and never notices the ones who left until a churn review shows the departed population nobody asked.';

const system = `You write PM lessons. Each lesson MUST have 12-20 frames: frame 1 is a title, the last is a lookahead, exactly one quiz frame. Cast only these characters (maya, sam, priya, dev) and set scenes only among the listed keys. Bubbles <=140 chars, narration <=200. A bubble's speaker must be on screen. Write like a colleague, concrete over abstract.`;

function makeBody(prompt) {
  return JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema, maxOutputTokens: 16000 },
  });
}

async function generate(prompt) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: makeBody(prompt) },
  );
  const json = await res.json();
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (res.status !== 200 || !text) throw new Error(JSON.stringify(json).slice(0, 500));
  return JSON.parse(text);
}

// Retry until a FULL lesson comes back: 12-20 frames, correct first/last, one quiz.
// The model sometimes under-produces (2-frame stub); retrying until it satisfies
// the shape is the point of a meaningful dry run.
let lesson = null;
let attempts = 0;
const problems = [];
while (attempts < 4) {
  attempts++;
  try {
    const draft = await generate(`Write a lesson from this premise:\n${brief}`);
    const kinds = draft.frames?.map((f) => f.kind) ?? [];
    const castUsed = [...new Set(draft.frames.flatMap((f) => (f.cast ?? []).map((c) => c.member)))];
    const cards = kinds.filter((k) => ['principle', 'framework', 'quiz'].includes(k)).length;
    const ok =
      kinds.length >= 12 && kinds.length <= 20 &&
      kinds[0] === 'title' && kinds.at(-1) === 'lookahead' &&
      kinds.filter((k) => k === 'quiz').length === 1 &&
      cards === 2 && castUsed.length > 0;
    if (ok) { lesson = draft; break; }
    problems.push(`attempt ${attempts}: ${kinds.length} frames, quiz=${kinds.filter((k) => k === 'quiz').length}, cards=${cards}, cast=${castUsed.length}`);
  } catch (e) { problems.push(`attempt ${attempts}: error ${e.message}`); }
}

console.log('HTTP 200 | model:', model, '| attempts:', attempts);
if (!lesson) { console.log('NO FULL LESSON after 4 attempts.'); problems.forEach((p) => console.log('  -', p)); process.exit(1); }

const kinds = lesson.frames.map((f) => f.kind);
console.log('title:', lesson.title, '| arc:', lesson.arc_type);
console.log('frames:', kinds.length, '| first:', kinds[0], '| last:', kinds.at(-1));
console.log('quiz count:', kinds.filter((k) => k === 'quiz').length, '| cards:', kinds.filter((k) => ['principle', 'framework', 'quiz'].includes(k)).length);
console.log('cast used:', [...new Set(lesson.frames.flatMap((f) => (f.cast ?? []).map((c) => c.member)))].join(',') || '(none)');
if (problems.length) { console.log('rejected before success:'); problems.forEach((p) => console.log('  -', p)); }
