/**
 * Cover art — designed, not diagrammed, and not generated.
 *
 * HOW THIS FILE CAME TO EXIST. Four models were benched on the four covers that
 * turn on a quantity, an absence or a comparison. All four scored 0/4:
 *
 *   SD 1.5      CLIP encoder     a lobby with one chair; a corridor of
 *                                mismatched doors
 *   SDXL        CLIP encoder     "a two-pan balance scale" -> FRYING PANS
 *   PixArt-S    T5 encoder       one good picture, one degenerate, off-brand
 *   Z-Image     LLM encoder      abandoned; needs bf16 and this GPU has none
 *
 * Then SD 1.5 img2img was tried OVER these drawings, to buy the model's register
 * while keeping the drawing's composition. Below strength 0.45 it changed
 * nothing; at 0.65 it added garbled lettering and a drop shadow. Also a dead end.
 * The record is in tools/cover_cases.py.
 *
 * So the covers are drawn. Diffusion is good at texture and surprise; a cover
 * here needs exact counts, exact positions and the same answer every time, and
 * those are the three things a sampler cannot promise.
 *
 * ── THE PALETTE IS SAMPLED, NOT CHOSEN ────────────────────────────────────
 *
 * The first pass took its colours from the site's CSS tokens and came out warm
 * cream and terracotta. The thirty scene backgrounds these sit beside are COOL —
 * quantising twelve of them gives deep navy (#000018-#303048) at ~14% of all
 * pixels, cream #f0f0d8, cool greys, slate #304878, and warm tan #d8c0a8. A warm
 * cover on a shelf of cool scenes reads as a different product.
 *
 * So `ink` here is navy rather than black, `slate` carries the structure, and the
 * one warm note is the terracotta accent — which is both the site's `--accent`
 * and, not coincidentally, the red door in the scene art. Covers now sit with
 * the scenes AND with the interface.
 *
 * ── THE SIX RULES OF THE SET ──────────────────────────────────────────────
 *
 *   1. A TONAL WASH behind the subject, cropped by the frame, so there is a
 *      figure and a field rather than objects floating on paper.
 *   2. DEPTH BY FLAT OFFSET — a darker copy, displaced. Never a blur, never a
 *      gradient.
 *   3. MASS AGAINST LINE. Important things are solid; structure is thin.
 *   4. BLEED. Shapes run off the edge; a fully contained subject reads as
 *      clip-art.
 *   5. ONE ACCENT, ONCE. Find the terracotta and you have found the point.
 *   6. NO TEXT, EVER. The card already carries the title and question in real
 *      HTML.
 *
 * And the rule that outranks all six: THE COMPARISON IS IN THE FRAME. Nearly
 * every lesson here is a mistake about a comparison, so both halves are drawn.
 */

// ── palette, sampled from assets/scenes ─────────────────────────────────────
export const P = {
  ground: '#f4f1e4',
  wash: '#e8e4d2',
  washDeep: '#dbd5c0',
  panel: '#fbf9f0',
  ink: '#1b2338',        // the scenes' dominant navy, not black
  inkSoft: '#414b64',
  slate: '#35507e',
  slateLt: '#93a2c0',
  grey: '#c6c2b5',
  greyDeep: '#98937f',
  tan: '#d8c0a8',
  accent: '#c9552f',
  accentDeep: '#9e3d1d',
  accentPale: '#e9b39c',
};

export const W = 768;
export const H = 432;

// ── primitives ──────────────────────────────────────────────────────────────
const n = (v) => Math.round(v * 100) / 100;

export const g = (ch, t = '') => `<g${t ? ` transform="${t}"` : ''}>${ch}</g>`;
export const r = (x, y, w, h, fill, rx = 0) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${rx}" fill="${fill}"/>`;
export const c = (cx, cy, rad, fill) =>
  `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(rad)}" fill="${fill}"/>`;
export const p = (d, fill = 'none', stroke = 'none', sw = 0) =>
  `<path d="${d}" fill="${fill}"${stroke !== 'none' ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"` : ''}/>`;
export const ln = (x1, y1, x2, y2, stroke, sw = 2) =>
  `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/>`;

export const wash = (cx, cy, rad, fill = P.wash) => c(cx, cy, rad, fill);

/** Rule 6's texture: one halftone field per cover, never two. */
export const halftone = (x, y, w, h, fill = P.grey, step = 12, rad = 2) => {
  const d = [];
  for (let yy = 0; yy < h; yy += step)
    for (let xx = (yy / step) % 2 ? step / 2 : 0; xx < w; xx += step)
      d.push(`<circle cx="${n(x + xx)}" cy="${n(y + yy)}" r="${rad}" fill="${fill}"/>`);
  return g(d.join(''));
};

/** A solid with its offset copy underneath — rule 2. */
export const lift = (x, y, w, h, fill, rx = 6, dx = 6, dy = 8) =>
  r(x + dx, y + dy, w, h, P.washDeep, rx) + r(x, y, w, h, fill, rx);

/** A screen/card panel with lift, contents in its own space. */
export const panel = (x, y, w, h, inner, tint = P.panel) =>
  lift(x, y, w, h, tint, 10) + g(inner, `translate(${x} ${y})`);

export const svgV2 = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
  r(0, 0, W, H, P.ground) + body + `</svg>`;

// ── helpers shared by several covers ────────────────────────────────────────

/** A chair glyph, seen front-on. Solid mass, no outline. */
const chair = (x, y, s, fill) => g(
  r(0, 0, 30, 32, fill, 7) + r(4, 33, 22, 7, fill, 3) +
  r(6, 40, 5, 13, fill, 2) + r(19, 40, 5, 13, fill, 2),
  `translate(${x} ${y}) scale(${s})`);

/** An upright card/tier. */
const tier = (x, y, w, h, fill) => lift(x, y, w, h, fill, 8);

/** A block, the unit of "an account" / "a row of data". */
const block = (x, y, s, fill) => r(x, y, s, s, fill, 3);

export const COVERS_V2 = {
  // ─────────────────────────────────────────────────── Seeing Reality

  // Survivorship. A small tidy chart, and behind it far more empty chairs than
  // it has bars — everyone who could have answered and had already gone. The
  // chairs recede in scale and tone and run off both edges.
  'the-users-who-arent-there': () => {
    const rows = [];
    for (let row = 0; row < 4; row++) {
      const s = 1 - row * 0.13;
      const y = 300 - row * 52;
      const fill = [P.slateLt, P.grey, P.washDeep, P.wash][row];
      for (let i = -1; i < 9; i++) rows.push(chair(30 + i * 88 * s + row * 30, y, s, fill));
    }
    return wash(560, 130, 240) + rows.join('') +
      panel(80, 92, 250, 156,
        [0.5, 0.78, 0.42].map((v, i) =>
          r(34 + i * 62, 116 - v * 84, 42, v * 84, i === 1 ? P.accent : P.slate, 4)).join('') +
        r(28, 120, 194, 4, P.inkSoft, 2));
  },

  // Leading questions. Six identical answers because it was the same question
  // six times. The last one is accented — the one that was finally "heard" is
  // indistinguishable from the five before it.
  'you-asked-until-you-heard-yes': () =>
    wash(384, 216, 250) +
    Array.from({ length: 6 }, (_, i) => {
      const x = 46 + i * 118;
      return tier(x, 150, 92, 132, P.panel) +
        p(`M ${x + 26} 214 l 16 18 l 30 -40`, 'none', i === 5 ? P.accent : P.slateLt, 9);
    }).join('') +
    halftone(30, 320, 708, 90, P.washDeep, 14, 2),

  // Correlation without cause. Two plants, exactly the same height. Only one was
  // watered, and the watering can is the accent because it is the thing wrongly
  // credited for both.
  'the-feature-that-caused-nothing': () => {
    const plant = (x) =>
      r(x - 3, 190, 6, 118, P.inkSoft, 3) +
      p(`M ${x} 236 q -46 -26 -60 -74 q 46 6 60 52 z`, P.slate) +
      p(`M ${x} 218 q 46 -26 60 -74 q -46 6 -60 52 z`, P.slateLt) +
      lift(x - 40, 306, 80, 56, P.tan, 6);
    return wash(384, 200, 230) + r(40, 362, 688, 5, P.inkSoft, 3) +
      plant(268) + plant(536) +
      g(r(0, 0, 62, 40, P.accent, 6) + p('M 62 10 l 34 -20 l 8 12 l -30 18 z', P.accentDeep),
        'translate(96 312)') +
      halftone(600, 60, 150, 120, P.washDeep, 13, 2);
  },

  // Base rates. Three loud complaints; beneath them the hundreds who said
  // nothing, fading and running off the bottom edge because the frame cannot
  // hold them.
  'three-angry-emails': () => {
    const quiet = [];
    for (let i = 0; i < 26; i++)
      quiet.push(`<rect x="30" y="${n(146 + i * 9.6)}" width="${n(440 - i * 1.6)}" height="4" rx="2" fill="${P.grey}" opacity="${n(1 - i / 34)}"/>`);
    return wash(250, 140, 240) + halftone(566, 250, 190, 170, P.washDeep, 13, 2.2) +
      panel(110, 56, 500, 376,
        [0, 1, 2].map((i) =>
          r(30, 32 + i * 42, 440, 28, i === 0 ? P.accent : P.accentDeep, 14) +
          c(54, 46 + i * 42, 7, P.panel)).join('') + quiet.join(''));
  },

  // ──────────────────────────────────────────────── Why Humans Change

  // Switching cost. The old machine is wired into everything; the new one is
  // faster and completely unconnected. BOTH MACHINES NEED TO BE SOLID — the
  // previous version drew the new one near-white on cream and it vanished, which
  // deleted half the comparison. Now it is slate against navy, and the accent is
  // its coiled, never-plugged-in cable.
  'the-faster-tool-nobody-switched-to': () =>
    wash(250, 210, 240) + r(40, 344, 696, 5, P.inkSoft, 3) +
    [0, 1, 2].map((i) =>
      p(`M 118 ${202 + i * 42} q -80 ${18 + i * 20} -138 ${96 - i * 22}`, 'none', P.slate, 9)).join('') +
    lift(118, 172, 186, 172, P.ink, 9) + r(146, 200, 130, 64, P.slateLt, 5) +
    lift(468, 196, 158, 148, P.slate, 9) + r(494, 222, 106, 52, P.wash, 5) +
    p('M 626 300 q 62 8 62 -32 q 0 -32 -34 -32 q -28 0 -28 26', 'none', P.accent, 9) +
    halftone(596, 60, 150, 90, P.washDeep, 13, 2),


  // Retention decay. Nine good days, then the long flat tail that is the actual
  // story. The area under the curve makes the collapse felt as lost volume.
  'everyone-loved-it-for-nine-days': () => {
    const x0 = 70, x1 = 740, base = 350, peakX = 214, peakY = 92;
    const curve = `M ${x0} ${base} C 132 ${base - 8}, 172 ${peakY + 18}, ${peakX} ${peakY} ` +
      `C 252 ${peakY - 4}, 268 248, 322 292 C 384 332, 432 320, 522 318 C 604 317, 682 316, ${x1} 315`;
    return wash(232, 148, 205) +
      [142, 212, 282].map((y) => ln(x0, y, x1, y, P.washDeep, 2)).join('') +
      p(`${curve} L ${x1} ${base} L ${x0} ${base} Z`, P.accentPale) +
      p(curve, 'none', P.accent, 7) +
      ln(peakX, peakY, peakX, base, P.accentDeep, 2) +
      c(peakX, peakY, 12, P.ground) + c(peakX, peakY, 7, P.accentDeep) +
      r(x0, base, x1 - x0, 5, P.ink, 2) +
      halftone(540, 200, 200, 104, P.accentPale, 12, 2);
  },

  // ───────────────────────────────────────────────── Decision Making

  // The default. Three options were offered and the answer nearly everyone gave
  // was none of them.
  //
  // THIRD ATTEMPT, and the first two failed the same way: they drew the OPTIONS
  // well and never drew the ANSWER, so nothing in the frame said "most people
  // chose none of these". A crowd of dots flowing past read as a decorative
  // border. So this drops the objects entirely and states the proportion, using
  // the chart vocabulary that works everywhere else in this set: three small
  // solid bars for the three tiers, and one enormous HOLLOW bar for the choice
  // that was never on offer. Hollow because it is an absence — filling it would
  // make "nothing" look like a fourth product.
  'eighty-nine-percent-chose-nothing': () => {
    const base = 360, x0 = 96;
    const opts = [0.17, 0.28, 0.13];
    return wash(300, 200, 240) +
      opts.map((v, i) => r(x0 + i * 88, base - v * 260, 64, v * 260, P.slate, 5)).join('') +
      // the answer: tall, empty, and the only accented thing in the frame
      r(432, base - 260, 232, 260, P.ground, 6) +
      halftone(444, base - 248, 208, 236, P.accentPale, 15, 3) +
      p(`M 432 ${base - 260} h 232 v 260 h -232 z`, 'none', P.accent, 6) +
      r(60, base, 660, 6, P.ink, 3);
  },


  // Choice overload. Identical, indistinguishable, and more of them than the
  // frame can hold. THE ONLY COVER IN THE SET WITH NO ACCENT — nothing stands
  // out, which is precisely the complaint.
  'seven-ways-to-say-no': () =>
    wash(384, 216, 250) +
    Array.from({ length: 9 }, (_, i) => tier(-46 + i * 100, 132, 78, 176, P.panel)).join('') +
    halftone(30, 340, 708, 70, P.washDeep, 14, 2),

  // ─────────────────────────────────────────────────────────── Trust

  // The promise against the tail. A bar barely started, and behind it the queue
  // that promise has to get through. THE QUEUE IS FLAT, NOT CLIMBING — the
  // previous version stepped the blocks upward and it read as a growth chart,
  // which is the opposite of work piling up. Identical heights, evenly spaced,
  // running off the edge: a line that does not end.
  'it-says-two-minutes': () =>
    wash(240, 170, 225) +
    panel(70, 92, 320, 168,
      r(34, 62, 252, 34, P.wash, 17) + r(34, 62, 40, 34, P.accent, 17) +
      r(34, 120, 150, 8, P.washDeep, 4)) +
    Array.from({ length: 9 }, (_, i) =>
      lift(430 + i * 44, 232, 34, 112, i === 0 ? P.slate : P.slateLt, 5, 4, 6)).join('') +
    r(406, 350, 382, 5, P.inkSoft, 3) +
    halftone(60, 296, 300, 90, P.washDeep, 13, 2),


  // Recurrence. THE CRACK IS NEGATIVE SPACE, not a drawn line — a wall is a solid
  // mass and the crack is the paper showing through where it split. The first two
  // attempts drew it as a stroke, and a jagged stroke on a pale ground is a chart
  // line, which is what everyone read it as. Three patches sit over it and the
  // split runs straight through all of them and out the far side.
  'the-third-apology': () => {
    const crack = 'M -20 300 L 96 262 L 152 292 L 244 236 L 322 272 L 412 208 L 500 246 L 596 192 L 690 226 L 790 176';
    return wash(384, 216, 250) +
      // the wall: a real mass, bleeding off both edges
      r(-20, 96, 808, 250, P.slate) +
      // the split: ground colour, so it reads as the wall coming apart
      p(crack, 'none', P.ground, 13) +
      // three repairs, opaque, each covering a stretch of it
      [120, 330, 540].map((x) => lift(x, 168, 138, 132, P.panel, 8)).join('') +
      // and the split still running, over the repairs
      p(crack, 'none', P.accent, 6) +
      halftone(40, 60, 170, 26, P.washDeep, 13, 2);
  },


  // ──────────────────────────────────────────────── Jobs & Progress

  // Re-cutting the same rows. Twelve blocks in a heap, and the SAME twelve
  // sorted. Same count both sides — that is what makes it a re-cut and not a
  // filter.
  'same-rows-different-question': () => {
    const heap = [[74, 244], [120, 258], [166, 240], [96, 206], [142, 202], [188, 220],
                  [116, 168], [162, 176], [78, 288], [140, 292], [186, 272], [98, 152]];
    const sorted = [];
    for (let col = 0; col < 4; col++) for (let row = 0; row < 3; row++)
      sorted.push([472 + col * 66, 286 - row * 46]);
    return wash(230, 220, 215) +
      heap.map(([x, y]) => block(x, y, 40, P.grey)).join('') +
      ln(372, 108, 372, 336, P.washDeep, 3) +
      sorted.map(([x, y], i) => block(x, y, 40, i < 3 ? P.accent : P.slateLt)).join('') +
      halftone(430, 60, 300, 40, P.washDeep, 13, 2);
  },

  // Non-consumption. The rival is paper, and the software is shut and pushed
  // aside. The ruled page is accented because nobody counted it as a competitor.
  'the-competitor-with-no-website': () =>
    wash(250, 210, 225) + r(40, 350, 688, 5, P.inkSoft, 3) +
    lift(86, 132, 316, 218, P.panel, 8) +
    Array.from({ length: 7 }, (_, i) => r(110, 164 + i * 26, 268, 4, P.washDeep, 2)).join('') +
    ln(244, 148, 244, 336, P.accent, 4) +
    g(r(0, 0, 224, 16, P.ink, 4) + r(16, -108, 192, 108, P.slate, 6), 'translate(470 334)') +
    halftone(560, 60, 180, 90, P.washDeep, 13, 2),

  // ──────────────────────────────────────────────────────── Attention

  // The attention budget. A helpful tip, sitting squarely on the button it was
  // meant to help you find.
  'the-tip-that-worked-and-cost-us': () =>
    wash(384, 200, 240) +
    panel(126, 74, 516, 284,
      r(96, 158, 324, 74, P.slate, 10) +
      r(48, 96, 316, 108, P.accent, 10) +
      p('M 168 204 l 26 30 l 26 -30 z', P.accent) +
      r(76, 128, 216, 10, P.accentPale, 5) +
      r(76, 154, 150, 10, P.accentPale, 5)) +
    halftone(40, 330, 180, 80, P.washDeep, 13, 2),

  // Engagement against value. Same two endpoints. One route is short; the other
  // wanders for far longer and arrives at exactly the same place.
  'forty-percent-more-time': () => {
    const a = 96, b = 672;
    return wash(384, 216, 250) +
      ln(a, 140, b, 140, P.slateLt, 8) +
      p(`M ${a} 296 C 180 190, 214 380, 300 288 S 420 196, 470 300 S 566 210, ${b} 296`,
        'none', P.accent, 8) +
      [[a, 140], [b, 140], [a, 296], [b, 296]].map(([x, y]) =>
        c(x, y, 15, P.ground) + c(x, y, 9, P.ink)).join('') +
      halftone(280, 40, 220, 60, P.washDeep, 13, 2);
  },

  // ───────────────────────────────────────────────────────── Identity

  // The cost is being seen. One switch, on a display the whole room can read,
  // facing a ring of empty desks. Nobody will be the one to touch it.
  'nobody-turns-on-beginner-mode': () =>
    wash(384, 160, 225) +
    panel(236, 52, 300, 176,
      r(76, 58, 148, 68, P.wash, 34) + c(112, 92, 26, P.slateLt)) +
    Array.from({ length: 5 }, (_, i) =>
      lift(48 + i * 142, 320, 116, 26, i === 2 ? P.accent : P.grey, 6, 4, 6)).join('') +
    halftone(40, 60, 150, 110, P.washDeep, 13, 2),

  // Dilution. Two strong things mixed give one weak thing, and the weak one is
  // the tier that would have worked.
  'the-tier-that-would-work': () => {
    const jug = (x, h, fill) =>
      r(x + 6, 306 - h + 8, 104, h, P.washDeep, 6) +
      r(x, 306 - h, 104, h, fill, 6) +
      p(`M ${x} 156 v 150 h 104 v -150`, 'none', P.ink, 5) +
      p(`M ${x + 104} 190 q 30 22 0 50`, 'none', P.ink, 5);
    return wash(384, 210, 240) + r(50, 308, 668, 5, P.inkSoft, 3) +
      jug(94, 132, P.accent) + jug(332, 132, P.wash) + jug(570, 68, P.accentPale) +
      halftone(560, 60, 180, 70, P.washDeep, 13, 2);
  },

  // ──────────────────────────────────────────────────────────── Value

  // The wrong denominator. Three dense accounts outweigh a loose pile of small
  // ones — the picture has to contradict the intuition that many beats few.
  'six-weeks-for-three-accounts': () => {
    // NEGATIVE tilt, and the sign is the whole cover. cos/sin put the LEFT end
    // at cy - dy, so a positive angle raises the left pan — which is where the
    // three heavy accounts sit, and the first render therefore drew the three
    // being OUTWEIGHED by the many. That is the opposite of the lesson.
    const cx = 384, cy = 132, arm = 216, rad = (-13 * Math.PI) / 180;
    const dx = Math.cos(rad) * arm, dy = Math.sin(rad) * arm;
    const [lx, ly] = [cx - dx, cy - dy], [rx, ry] = [cx + dx, cy + dy];
    const pan = (px, py, contents, fill) =>
      ln(px, py, px, py + 32, P.inkSoft, 3) +
      p(`M ${px - 56} ${py + 32} Q ${px} ${py + 78} ${px + 56} ${py + 32} Z`, fill) +
      // +54, not +30: the bowl runs from py+32 to py+78, so cargo anchored at
      // its rim hangs in the air above it. This puts the stack's base on the
      // bowl floor.
      g(contents, `translate(${px} ${py + 54})`);
    return wash(300, 210, 245) +
      r(cx - 66, cy + 222, 132, 20, P.washDeep, 9) + r(cx - 60, cy + 214, 120, 18, P.slate, 9) +
      r(cx - 10, cy, 20, 216, P.inkSoft, 5) +
      ln(lx, ly, rx, ry, P.ink, 8) + c(cx, cy, 16, P.ink) + c(cx, cy, 6, P.ground) +
      // three dense, solid, tight
      pan(lx, ly, [0, 1, 2].map((i) =>
        block(-28 + (i % 2) * 32, -36 - Math.floor(i / 2) * 32, 28, P.accent)).join(''), P.accentPale) +
      // many light, and now in slate so they actually register against the pan
      pan(rx, ry, Array.from({ length: 12 }, (_, i) =>
        block(-44 + (i % 5) * 19, -26 - Math.floor(i / 5) * 19, 16, P.slateLt)).join(''), P.grey) +
      halftone(600, 316, 150, 96, P.washDeep, 13, 2);
  },

  // Reference points. The same price means nothing alone, and something the
  // moment there is anything beside it to judge against.
  'forty-nine-compared-to-what': () => {
    const tag = (x, y, fill) =>
      p(`M ${x} ${y} l 74 0 l 32 42 l -32 42 l -74 0 z`, fill) +
      c(x + 78, y + 42, 7, P.ground);
    return wash(384, 200, 240) + ln(60, 96, 708, 96, P.ink, 5) +
      ln(160, 96, 160, 170, P.slateLt, 3) + tag(126, 170, P.grey) +
      ln(548, 96, 548, 170, P.accentDeep, 3) + tag(514, 170, P.accent) +
      lift(596, 154, 140, 200, P.slate, 8) +
      halftone(60, 300, 200, 100, P.washDeep, 13, 2);
  },

  // ────────────────────────────────────────────────────────── Systems

  // Displacement. The bucket sits under the pipe that stopped leaking; the pipe
  // still leaking has nothing under it. THE WATER NEEDS MASS — a hairline stream
  // and a faint ellipse read as decoration, so the stream is now as heavy as the
  // pipe and the puddle is the widest shape on the floor.
  'the-tickets-that-moved': () =>
    wash(300, 250, 240) +
    r(-20, 56, 808, 34, P.ink, 4) +
    // the dry pipe, and the bucket faithfully waiting under it
    r(196, 90, 20, 40, P.inkSoft, 4) +
    p('M 152 236 l 22 110 h 76 l 22 -110 z', P.slate) +
    // the one actually leaking, and nothing under it
    r(536, 90, 20, 40, P.accentDeep, 4) +
    p('M 536 130 q 10 90 4 186', 'none', P.accent, 16) +
    p('M 400 380 q 148 -44 300 0 q -148 40 -300 0', P.accentPale) +
    r(40, 352, 696, 5, P.inkSoft, 3) +
    halftone(60, 140, 100, 80, P.washDeep, 13, 2),


  // Feedback delay. The correction always lands late, so every attempt to return
  // to the line overshoots it. THE LINE HAS TO BE A MASS — the previous version
  // drew the target as a pale band nobody could see, which left a wave with
  // nothing to be wrong about. Here it is the heaviest thing in the frame, and
  // the tick marks measure how far past it each swing goes.
  'three-ships-behind': () => {
    const mid = 216;
    const overshoots = [[212, 96], [404, 330], [576, 118]];
    return wash(384, 216, 245) +
      p('M 40 216 C 130 60, 190 96, 212 96 C 300 96, 330 330, 404 330 C 490 330, 540 118, 576 118 C 650 118, 700 190, 736 214',
        'none', P.accent, 8) +
      // the target, drawn last and heaviest so it reads as the thing being missed
      r(40, mid - 5, 696, 10, P.ink, 5) +
      overshoots.map(([x, y]) =>
        ln(x, y, x, mid, P.inkSoft, 2) + c(x, y, 12, P.ground) + c(x, y, 7, P.accentDeep)).join('') +
      halftone(60, 330, 180, 70, P.washDeep, 13, 2);
  },


  // Goodhart. The measured number climbs and the thing it was supposed to stand
  // for does not move. THE COMPARISON IS TWO LINES, not a loop — the previous
  // version drew a circular arrow that could have meant anything cyclical. This
  // borrows the chart vocabulary that already works elsewhere in the set: accent
  // climbing, navy flat, same axis, no explanation needed.
  'nobody-cheated': () => {
    const x0 = 70, x1 = 730, base = 340;
    return wash(300, 190, 240) +
      [130, 200, 270].map((y) => ln(x0, y, x1, y, P.washDeep, 2)).join('') +
      // the metric
      p(`M ${x0} ${base - 10} C 190 322, 260 250, 340 210 S 520 150, ${x1} 104`,
        'none', P.accent, 8) +
      c(x1, 104, 12, P.ground) + c(x1, 104, 7, P.accent) +
      // what it was meant to measure
      p(`M ${x0} ${base - 26} C 220 ${base - 30}, 460 ${base - 22}, ${x1} ${base - 28}`,
        'none', P.ink, 8) +
      c(x1, base - 28, 12, P.ground) + c(x1, base - 28, 7, P.ink) +
      r(x0, base, x1 - x0, 5, P.inkSoft, 2) +
      halftone(90, 96, 170, 70, P.washDeep, 13, 2);
  },


  // Conway's law, and the most literal cover in the set: three teams, three date
  // pickers. Three IDENTICAL doors — the point is that only the handles differ.
  'three-date-pickers': () => {
    const door = (x, handle) =>
      lift(x, 96, 168, 258, P.panel, 6) +
      r(x + 16, 112, 136, 226, P.wash, 4) +
      (handle === 'lever' ? r(x + 116, 218, 40, 10, P.accent, 5)
        : handle === 'knob' ? c(x + 136, 223, 12, P.accent)
        : r(x + 132, 190, 10, 66, P.accent, 5));
    return wash(384, 200, 250) + r(40, 354, 688, 5, P.inkSoft, 3) +
      door(66, 'lever') + door(300, 'knob') + door(534, 'bar') +
      halftone(40, 60, 160, 70, P.washDeep, 13, 2);
  },

  // ──────────────────────────────────────────────────────── Synthesis

  // Competing hypotheses. Three explanations meet at one event, and only one is
  // taut. The slack two are still attached — they were never ruled out, just
  // never load-bearing.
  'three-stories-one-month': () =>
    wash(384, 216, 245) +
    p('M 40 82 Q 220 150 368 208', 'none', P.slateLt, 7) +
    p('M 40 360 Q 230 316 368 224', 'none', P.grey, 7) +
    p('M 736 216 L 402 216', 'none', P.accent, 9) +
    c(384, 216, 22, P.ground) + c(384, 216, 13, P.ink) +
    halftone(80, 250, 180, 90, P.washDeep, 13, 2),

  // Cost of delay. The analysis keeps growing and the window keeps closing. The
  // candle is the accent because it is the half that was never on the plan.
  'one-more-cut-of-the-data': () =>
    wash(260, 220, 235) +
    Array.from({ length: 9 }, (_, i) =>
      r(118, 306 - i * 28, 214, 22, i === 8 ? P.slate : P.grey, 4)).join('') +
    r(96, 336, 258, 6, P.inkSoft, 3) +
    lift(524, 236, 68, 100, P.accent, 6) +
    p('M 558 236 q -16 -28 0 -48 q 16 20 0 48', P.accentPale) +
    p('M 496 340 q 62 -20 124 0', 'none', P.inkSoft, 4) +
    halftone(600, 60, 150, 90, P.washDeep, 13, 2),

  // ───────────────────────────────────────────────────────── Capstone

  // Conflicting instruments. Four dials, four directions, and no way to average
  // them into a decision.
  'everything-at-once': () =>
    wash(384, 216, 250) +
    [[216, 148], [432, 148], [216, 300], [432, 300]].map(([cx, cy], i) => {
      const a = [-52, 148, 214, 38][i], rd = (a * Math.PI) / 180;
      return c(cx + 5, cy + 7, 64, P.washDeep) + c(cx, cy, 64, P.panel) +
        ln(cx, cy, cx + Math.cos(rd) * 46, cy + Math.sin(rd) * 46, i === 3 ? P.accent : P.slate, 7) +
        c(cx, cy, 8, P.ink);
    }).join('') +
    halftone(560, 130, 170, 170, P.washDeep, 13, 2),

  // Outcome bias. The dart is dead centre, and the path it took is nothing
  // anyone would repeat. The path is the accent, not the bullseye.
  'right-for-the-wrong-reason': () =>
    wash(560, 200, 235) +
    c(566, 200, 118, P.panel) + c(566, 200, 78, P.wash) + c(566, 200, 38, P.slateLt) +
    p('M 40 372 C 170 106, 250 392, 336 176 S 442 48, 486 262 S 528 152, 560 196',
      'none', P.accent, 8) +
    c(566, 200, 13, P.accentDeep) +
    halftone(50, 60, 170, 90, P.washDeep, 13, 2),
};
