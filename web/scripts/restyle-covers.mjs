/**
 * Redraw the SVG covers in the site's own register, using SD 1.5.
 *
 * THE DIVISION OF LABOUR, which is the whole idea:
 *
 *   the SVG      decides WHAT IS WHERE — three flagged rows above two hundred
 *                grey ones, a balance tipping the wrong way, a line that spikes
 *                and collapses. Exact, every time, because it is arithmetic.
 *   SD 1.5       decides WHAT IT LOOKS LIKE — the flat-illustration LoRA that
 *                already draws all thirty scene backgrounds.
 *
 * Neither half is asked to do the thing it is bad at. Four models were benched
 * on composing these pictures and all four failed (tools/cover_cases.py); SD 1.5
 * was the worst of them at composition and is the best available at this
 * project's look, because its look is what the LoRA was tuned for.
 *
 * STRENGTH IS THE ONLY DIAL THAT MATTERS. It is how far the render may travel
 * from the drawing, and it trades the two halves directly against each other:
 * too low and the diagram survives unchanged, too high and SD invents objects
 * and the counts stop being true. --sweep renders a row of strengths for one
 * cover so the band can be chosen by eye rather than guessed.
 *
 *   node scripts/restyle-covers.mjs --sweep three-angry-emails
 *   node --env-file=.env.local scripts/restyle-covers.mjs --preview ../assets/covers-restyled --no-upload
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

import { svg } from './covers/art.mjs';
import { COVERS } from './covers/covers.mjs';

const argv = process.argv.slice(2);
const value = (f) => {
  const i = argv.indexOf(`--${f}`);
  return i >= 0 ? argv[i + 1] : undefined;
};

const SD_URL = process.env.SD15_URL ?? 'http://127.0.0.1:7860';
const PREVIEW_DIR = value('preview') ?? '../assets/covers-restyled';
const SWEEP = value('sweep');
const STRENGTH = Number(value('strength') ?? 0.5);
const STEPS = Number(value('steps') ?? 20);
const ONLY = value('only')?.split(',').map((s) => s.trim()).filter(Boolean);

/**
 * The style half of the prompt, and nothing about composition.
 *
 * DELIBERATELY SAYS NOTHING ABOUT WHAT IS IN THE PICTURE. The init image already
 * settled that, and naming objects here invites SD to add its own — the exact
 * failure mode that produced a lobby when the prompt asked for rows of chairs.
 * This prompt's only job is register: surface, line, palette, light.
 */
const STYLE_PROMPT =
  'flat vector illustration, clean uniform dark outlines, simple flat colour fill, ' +
  'no gradients, no shading, muted desaturated palette, warm off-white background, ' +
  'soft pale colours, editorial illustration, minimal, uncluttered';

const NEGATIVE =
  'photograph, 3d render, realistic, glossy, reflection, cast shadow, gradient, ' +
  'text, letters, numbers, words, labels, logo, watermark, ' +
  'people, person, figure, face, hands, clutter, busy, saturated colours, neon';

/** The 8-step CFG variant: few-step speed WITHOUT losing the negative prompt. */
const SPEED_LORA = 'Hyper-SD15-8steps-CFG-lora.safetensors';
const STYLE_LORA = 'flat-illustration.safetensors';

async function restyle(pngBase64, strength, steps, seed) {
  const res = await fetch(`${SD_URL}/restyle`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      prompt: STYLE_PROMPT,
      negative_prompt: NEGATIVE,
      init_image_base64: pngBase64,
      strength,
      steps,
      width: 768,
      height: 432,
      seed,
      lora: STYLE_LORA,
      lora_scale: 0.8,
      speed_lora: SPEED_LORA,
    }),
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

/** The drawing, as PNG bytes — what SD receives as its starting point. */
async function drawingPng(slug) {
  return sharp(Buffer.from(svg(COVERS[slug]())), { density: 144 })
    .resize(768, 432, { fit: 'fill' })
    .png()
    .toBuffer();
}

async function main() {
  await mkdir(PREVIEW_DIR, { recursive: true });

  // A strength sweep on ONE cover. Run this first: the right band is a property
  // of these drawings and this LoRA together, and guessing it wastes a full
  // 26-cover pass.
  if (SWEEP) {
    if (!COVERS[SWEEP]) {
      console.error(`No drawing named ${SWEEP}. One of:\n  ${Object.keys(COVERS).join('\n  ')}`);
      process.exitCode = 1;
      return;
    }
    const png = await drawingPng(SWEEP);
    await writeFile(path.join(PREVIEW_DIR, `${SWEEP}--000-drawing.png`), png);
    const b64 = png.toString('base64');
    for (const s of [0.35, 0.45, 0.55, 0.65]) {
      const out = await restyle(b64, s, STEPS, 770815);
      const buf = Buffer.from(out.image_base64, 'base64');
      const webp = await sharp(buf).webp({ quality: 82, effort: 6 }).toBuffer();
      const name = `${SWEEP}--${String(Math.round(s * 100)).padStart(3, '0')}.webp`;
      await writeFile(path.join(PREVIEW_DIR, name), webp);
      console.log(`  strength ${s}: ${out.seconds}s -> ${name}` +
        (out.negative_applied ? '' : '  (negative INERT)'));
      for (const w of out.warnings ?? []) console.log(`    ${w}`);
    }
    console.log(`\nCompare against ${SWEEP}--000-drawing.png. Pick the highest strength`);
    console.log('where the counts are still right, then run without --sweep.');
    return;
  }

  const slugs = Object.keys(COVERS).filter((s) => (ONLY ? ONLY.includes(s) : true));
  let done = 0;
  for (const slug of slugs) {
    const png = await drawingPng(slug);
    try {
      const out = await restyle(png.toString('base64'), STRENGTH, STEPS, 770815);
      const webp = await sharp(Buffer.from(out.image_base64, 'base64'))
        .webp({ quality: 82, effort: 6 })
        .toBuffer();
      await writeFile(path.join(PREVIEW_DIR, `${slug}.webp`), webp);
      console.log(`[${++done}/${slugs.length}] ${slug} — ${out.seconds}s, ${(webp.length / 1024).toFixed(1)} KB`);
    } catch (err) {
      console.log(`[${++done}/${slugs.length}] ${slug} FAILED: ${err.message}`);
    }
  }
  console.log(`\n-> ${PREVIEW_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
