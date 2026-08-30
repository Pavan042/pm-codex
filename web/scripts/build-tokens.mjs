/**
 * tokens.json  ->  src/app/tokens.css
 *
 * The design handoff ships tokens as JSON, and the README is explicit that the
 * HTML mocks are references rather than code: "treat the styling as tokens to
 * extract". This script is that extraction, done once and committed, so there is
 * exactly ONE place a colour or a size is written down.
 *
 * To change the design: edit src/design/tokens.json, then run
 *
 *     npm run tokens
 *
 * Nothing else in the codebase may hardcode a hex value. If you find one, it is
 * a bug — the token it should have used is in here.
 *
 * The generated file is committed rather than built at runtime because CSS
 * custom properties must exist before first paint, and a build step that can
 * fail is a build step that can ship a colourless page.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, '../src/design/tokens.json');
const OUT = resolve(here, '../src/app/tokens.css');

/**
 * `coralDeep` -> `coral-deep`. Splits on case boundaries ONLY.
 *
 * Digits stay attached, which matters more than it looks: `stageHeight16x9` has
 * to become `stage-height16x9` and `h1` has to stay `h1`. An earlier version
 * split before digits too, which silently produced `--player-stage-height-16x-9`
 * — a name nothing referenced, so the stage got an invalid height and collapsed
 * to nothing. Generated names are load-bearing; keep this boring.
 */
const kebab = (s) => s.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();

/**
 * As `kebab`, but a trailing number is its own segment: `ink60` -> `ink-60`.
 *
 * Colours only. The handoff writes these as `--ink-40`, `--ink-20` and so on,
 * and those names appear throughout its prose, so they are the ones to match.
 */
const kebabColor = (s) => kebab(s).replace(/([a-z])(\d+)$/, '$1-$2');

const t = JSON.parse(await readFile(SRC, 'utf8'));

const lines = [];
const push = (s = '') => lines.push(s);
const section = (title) => {
  push();
  push(`  /* ---------- ${title} ---------- */`);
};

push('/*');
push(' * GENERATED FILE — do not edit by hand.');
push(' *');
push(' * Source: src/design/tokens.json');
push(' * Regenerate: npm run tokens');
push(' *');
push(' * Every colour, radius, shadow and player metric in the Codex design lives');
push(' * here as a custom property. Components reference these names and never a');
push(' * literal value, so a redesign is a change to tokens.json and one command.');
push(' */');
push(':root {');

section('colour');
for (const [k, v] of Object.entries(t.color)) push(`  --${kebabColor(k)}: ${v};`);

section('topic tints — shelf-card pill background / text pairs');
for (const [topic, [bg, ink]] of Object.entries(t.topicTint)) {
  const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  push(`  --topic-${slug}-bg: ${bg};`);
  push(`  --topic-${slug}-ink: ${ink};`);
}

section('type families');
for (const [k, v] of Object.entries(t.font)) push(`  --font-${kebab(k)}: ${v};`);

section('type scale — size / line-height / weight / tracking per role');
const emitType = (prefix, scale) => {
  for (const [role, spec] of Object.entries(scale)) {
    const n = `${prefix}${kebab(role)}`;
    if (spec.size != null) push(`  --${n}-size: ${spec.size}px;`);
    if (spec.line != null) push(`  --${n}-line: ${spec.line};`);
    if (spec.weight != null) push(`  --${n}-weight: ${spec.weight};`);
    if (spec.tracking != null) push(`  --${n}-tracking: ${spec.tracking};`);
  }
};
emitType('type-', t.type);

section('type scale — mobile overrides');
emitType('type-m-', t.typeMobile);
for (const k of ['minTapTarget', 'primaryTapTarget', 'optionTapTarget']) {
  if (t.typeMobile[k] != null) push(`  --${kebab(k)}: ${t.typeMobile[k]}px;`);
}

section('spacing scale');
t.space.forEach((v) => push(`  --space-${v}: ${v}px;`));
push(`  --page-gutter: ${t.pageGutter}px;`);

section('radius');
for (const [k, v] of Object.entries(t.radius)) push(`  --radius-${kebab(k)}: ${v}px;`);

section('shadow — hard offsets, no blur, except the one ambient');
for (const [k, v] of Object.entries(t.shadow)) push(`  --shadow-${kebab(k)}: ${v};`);

section('player metrics');
for (const [k, v] of Object.entries(t.player)) {
  if (k === 'meterScale' || k === 'breakpoints') continue;
  push(`  --player-${kebab(k)}: ${typeof v === 'number' ? `${v}px` : v};`);
}

section('motion — the handoff allows exactly these curves');
for (const [k, spec] of Object.entries(t.motion)) {
  if (spec.duration != null) push(`  --motion-${kebab(k)}-duration: ${spec.duration}ms;`);
  if (spec.delay != null) push(`  --motion-${kebab(k)}-delay: ${spec.delay}ms;`);
  if (spec.easing != null) push(`  --motion-${kebab(k)}-easing: ${spec.easing};`);
}

section('patterns — placeholder hatches and gradient fills');
for (const [k, v] of Object.entries(t.pattern)) push(`  --pattern-${kebab(k)}: ${v};`);

push('}');
push('');

// Breakpoints cannot be custom properties — @media does not read var() — so they
// are emitted as a comment for the one place that needs them by hand.
push('/*');
push(' * Breakpoints (media queries cannot read custom properties, so these are');
push(' * written literally in player.css and home.css — change both if you change');
push(' * tokens.json):');
for (const [k, v] of Object.entries(t.player.breakpoints)) push(` *   ${k}: ${v}px`);
push(' */');
push('');

await writeFile(OUT, lines.join('\n'), 'utf8');
console.log(`tokens.css written — ${lines.length} lines from ${Object.keys(t.color).length} colours.`);
