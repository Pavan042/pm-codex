/**
 * Lesson cover art, drawn rather than generated.
 *
 * WHY THIS IS NOT A MODEL. Four were tried on the four hardest covers, and the
 * results are recorded in tools/cover_cases.py:
 *
 *   SD 1.5      CLIP encoder        0/4
 *   SDXL        CLIP encoder        0/4   ("two-pan balance scale" -> frying pans)
 *   PixArt-S    T5 encoder          1 clean, 2 partial, 1 fail — off-brand register
 *   Z-Image     LLM encoder         abandoned: needs bf16, and this GPU (Pascal,
 *                                   2016) has none, so PyTorch emulates it in
 *                                   software at >9 min/image
 *
 * Every cover in this set is a DIAGRAM: a line that spikes and collapses, three
 * doors with different handles, a balance tipping the wrong way. Diffusion models
 * are good at texture and surprise, and a diagram wants neither — it wants exact
 * quantities, exact positions, and the same answer every time. Those are the
 * three things a sampler cannot promise and a drawing gets for free.
 *
 * WHAT THIS BUYS, against the best model result:
 *
 *   correctness   the picture shows what it is supposed to show, every time,
 *                 because the counts are written down rather than sampled
 *   speed         all 26 render in seconds on the CPU, against 2-4 hours on the
 *                 GPU for one pass of one seed each
 *   size          ~2 KB of SVG against ~40 KB of WebP
 *   editing       "make the third bar taller" is a number here, and a re-roll
 *                 with a different seed and a prayer on any model
 *   on-brand      the palette below IS the site's palette, imported from the
 *                 same values, not approximated by a prompt
 *
 * WHAT IT COSTS. These are diagrams, not illustrations — flatter and more
 * graphic than the 30 SD 1.5 scene backgrounds, which is a deliberate and
 * visible difference. It reads as a distinct asset class rather than a
 * mismatched one, which is the same call M7 already makes for `device` frames.
 *
 * THE RULES EVERY COVER FOLLOWS, and they are what makes the set cohere:
 *
 *   1. NO TEXT ANYWHERE. Not a stylistic choice — the card already carries the
 *      title and the question in real HTML, so lettering here would duplicate it
 *      badly at 380px wide.
 *   2. ONE ACCENT, USED ONCE. `--accent` marks the thing the lesson is about and
 *      nothing else. If everything is emphasised the diagram says nothing.
 *   3. THE COMPARISON IS IN THE FRAME. Almost every lesson is a mistake about a
 *      comparison, so both halves are drawn — the three complaints AND the
 *      hundreds that did not complain. One half alone is decoration.
 *   4. READ AT CARD SIZE FIRST. Shapes are large and few. A detail that only
 *      resolves at full size is a detail that is not doing any work.
 */

/**
 * The site's own tokens, from web/src/app/globals.css.
 *
 * Copied as literals rather than parsed out of the CSS at build time: these are
 * baked into a raster file that then lives in Storage for a year under an
 * immutable cache header, so a cover cannot follow a token that changes later
 * anyway. Copying makes that honest and keeps the drawing readable.
 */
export const C = {
  ground: '#fbf7f0',   // --stage, the paper the site is printed on
  panel: '#ffffff',    // --chrome
  edge: '#e2dbcd',     // --edge, hairlines
  ink: '#14110f',      // --text
  dim: '#5d564e',      // --dim, secondary ink
  accent: '#c9552f',   // --accent, and the ONLY saturated colour permitted
  accentDeep: '#a8431f',
  warm: '#f5d76e',     // --narration
};

export const W = 768;
export const H = 432;

/** Ink weights. Two only — a third would read as three levels of importance. */
const S = 3;      // primary outline
const S2 = 2;     // secondary / receding

// ---------------------------------------------------------------- primitives

/** A muted fill that is not the accent. Everything non-focal uses these. */
const GREY = '#ded6c8';
const GREY_D = '#c9c0af';

export const g = (children, transform) =>
  `<g${transform ? ` transform="${transform}"` : ''}>${children}</g>`;

export const rect = (x, y, w, h, fill = GREY, stroke = C.ink, sw = S, rx = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;

export const line = (x1, y1, x2, y2, stroke = C.ink, sw = S) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/>`;

export const circle = (cx, cy, r, fill = GREY, stroke = C.ink, sw = S) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;

export const path = (d, fill = 'none', stroke = C.ink, sw = S) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;

export const poly = (pts, fill = 'none', stroke = C.ink, sw = S) =>
  `<polyline points="${pts.map(([x, y]) => `${x},${y}`).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;

/**
 * A screen on a stand. The single most reused object in the set, because half
 * these lessons are about something a team was looking at on a dashboard.
 *
 * `inner` is drawn in the screen's own coordinate space, so a chart does not
 * have to know where the monitor was placed.
 */
export const screen = (x, y, w, h, inner) => g(
  rect(x, y, w, h, C.panel, C.ink, S, 6) +
  g(inner, `translate(${x + 10} ${y + 10})`) +
  rect(x + w / 2 - 26, y + h, 52, 14, GREY, C.ink, S2) +
  rect(x + w / 2 - 52, y + h + 14, 104, 9, GREY_D, C.ink, S2, 3),
);

/** A bar chart. Heights are fractions of `h`, so the data is legible in source. */
export const bars = (w, h, values, accentIndex = -1) => {
  const bw = w / (values.length * 2 - 1);
  return values.map((v, i) => {
    const bh = Math.max(4, v * h);
    return rect(i * bw * 2, h - bh, bw, bh, i === accentIndex ? C.accent : GREY_D, C.ink, S2);
  }).join('');
};

/** A line chart from fractional points, y measured DOWN from the top. */
export const chart = (w, h, points, stroke = C.ink) =>
  poly(points.map(([px, py]) => [px * w, py * h]), 'none', stroke, S);

/** A chair, seen from the front. Deliberately a glyph, not a drawing. */
export const chair = (x, y, s = 1, fill = GREY) => g(
  rect(0, 0, 26, 30, fill, C.ink, S2, 4) +
  rect(2, 30, 22, 8, GREY_D, C.ink, S2, 2) +
  line(6, 38, 6, 48, C.ink, S2) +
  line(20, 38, 20, 48, C.ink, S2),
  `translate(${x} ${y}) scale(${s})`,
);

/** An upright card — pricing tiers, options, choices. */
export const cardShape = (x, y, w, h, fill = GREY) => rect(x, y, w, h, fill, C.ink, S, 5);

/** A two-pan balance. `tilt` is degrees, positive dips the LEFT pan. */
export const balance = (cx, cy, tilt, leftContents, rightContents) => {
  const arm = 150;
  const rad = (tilt * Math.PI) / 180;
  const dx = Math.cos(rad) * arm;
  const dy = Math.sin(rad) * arm;
  const [lx, ly] = [cx - dx, cy - dy];
  const [rx, ry] = [cx + dx, cy + dy];
  const pan = (px, py, contents) =>
    line(px, py, px, py + 26, C.ink, S2) +
    path(`M ${px - 34} ${py + 26} Q ${px} ${py + 52} ${px + 34} ${py + 26}`, GREY, C.ink, S) +
    g(contents, `translate(${px} ${py + 24})`);
  return g(
    line(cx, cy, cx, cy + 96) +
    rect(cx - 34, cy + 96, 68, 12, GREY_D, C.ink, S2, 3) +
    line(lx, ly, rx, ry) +
    circle(cx, cy, 8, GREY_D) +
    pan(lx, ly, leftContents) +
    pan(rx, ry, rightContents),
  );
};

/** A door with one of three handle styles — the lesson about three teams. */
export const door = (x, y, w, h, handle) => {
  const hy = y + h * 0.55;
  const hx = x + w - 14;
  const handles = {
    lever: line(hx, hy, hx - 20, hy, C.ink, S),
    knob: circle(hx - 6, hy, 6, GREY_D),
    bar: line(hx - 6, hy - 18, hx - 6, hy + 18, C.ink, S),
  };
  return g(rect(x, y, w, h, GREY, C.ink, S, 3) + rect(x + 7, y + 7, w - 14, h - 14, C.ground, C.edge, S2, 2) + handles[handle]);
};

/** The page wrapper. Every cover is this plus a body. */
export const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
  `<rect width="${W}" height="${H}" fill="${C.ground}"/>` +
  body +
  `</svg>`;

export { GREY, GREY_D, S, S2 };
