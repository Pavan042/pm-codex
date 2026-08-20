// One-shot Gemini connectivity probe — verifies the drafting model is callable.
// Run: node --env-file=.env.local scripts/gemini-probe.mjs
// Prints only HTTP status + model reply text. Never prints the key.
const key = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_LESSON_MODEL ?? 'gemini-3.6-flash';

if (!key) {
  console.log('GEMINI_API_KEY not set in process env.');
  process.exit(1);
}

const res = await fetch(
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
  {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: 'Reply with exactly: OK' }] }],
    }),
  },
);

const body = await res.json();
const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
console.log('HTTP', res.status, '| model:', model, '| reply:', text ?? JSON.stringify(body).slice(0, 300));
