/* =====================================================================
   THE CODEX CAST, v3. A parametric vector character system.
   Codex.person(name, mood) -> SVG. Light comes from the top left.
   ===================================================================== */
(function (global) {
  let uid = 0;
  const INK = "#2a1d1a";
  const LINE = "rgba(40,24,20,.5)";
  const OUT = `stroke="${LINE}" stroke-width="2.4" stroke-linejoin="round"`;

  const CAST = {
    maya: {
      role: "Product manager", line: "Earnest, curious, makes the call.",
      skin: "#c98a63", shade: "#ad6f4c", blush: "#e47a62", eye: "#4a2c1d", hair: "#2b1b16", hairHi: "#4a3129", brow: "#2b1b16",
      top: "#ef6b4d", topShade: "#d1563b", topDeep: "#b9472f", legs: "#2d3553", legsShade: "#232a44", shoe: "#f6f3ec", sole: "#d9d4c8",
      scale: .95, lashes: true, glasses: true, eyeHi: "#8a5a3c", lip: "#b5584a", build: { sh: 48, wa: 58, hip: 56 }, sig: ["eureka", "determined", "skeptical"],
    },
    priya: {
      role: "Design lead", line: "Composed. Asks why before what.",
      skin: "#8e5a40", shade: "#764833", blush: "#c0614c", eye: "#2c1a12", hair: "#dcd8e0", hairHi: "#f4f2f6", hairShade: "#a9a3b3", brow: "#77707e",
      top: "#5e3d93", topShade: "#4b2f7a", topDeep: "#3d2566", inner: "#f3e7d3", legs: "#22202a", legsShade: "#18171e", shoe: "#2b2832", sole: "#141318",
      scale: 1.0, lashes: true, eyeHi: "#6b4330", lip: "#7e3a35", build: { sh: 47, wa: 52, hip: 54 }, sig: ["unimpressed", "approving", "listening"],
    },
    sam: {
      role: "Commercial lead", line: "Always sure. Sometimes right.",
      skin: "#f2c6a4", shade: "#dca784", blush: "#ef9479", eye: "#3d6a9c", hair: "#e6b65d", hairHi: "#f6d38f", hairShade: "#c48f37", brow: "#b8873a",
      top: "#93bdf3", topShade: "#7aa5e0", topDeep: "#6590cc", legs: "#c8a674", legsShade: "#ad8b5c", shoe: "#6e4528", sole: "#4a2d19",
      scale: 1.06, rolled: true, eyeHi: "#7fb0e6", build: { sh: 60, wa: 64, hip: 60 }, sig: ["pitch", "shrug", "sheepish"],
    },
    dev: {
      role: "Engineer", line: "Dry. Asks the awkward question.",
      skin: "#7b4a33", shade: "#643b28", blush: "#a8573f", eye: "#24140d", hair: "#1d1511", hairHi: "#3b2c24", brow: "#1d1511",
      top: "#3f9070", topShade: "#327a5e", topDeep: "#27654d", legs: "#36507f", legsShade: "#2a4068", shoe: "#f6f3ec", sole: "#d9d4c8",
      scale: 1.03, eyeHi: "#5a3a28", build: { sh: 46, wa: 54, hip: 52 }, sig: ["deadpan", "facepalm", "actually"],
    },
  };

  /* ------------------------------------------------------------------ poses
     Joints in a 300x640 box. l = the arm on the viewer's left. Hands:
     open, fist, point, pointup, thumb, palm, hidden. */
  const POSES = {
    neutral:     { l: [[100, 256], [88, 338], [94, 414], "open"], r: [[200, 256], [212, 338], [206, 414], "open"] },
    happy:       { l: [[100, 256], [88, 338], [94, 414], "open"], r: [[200, 256], [252, 210], [262, 132], "wave"], stance: "relaxed" },
    think:       { l: [[100, 256], [124, 324], [146, 214], "fist"], r: [[200, 256], [208, 334], [142, 338], "fist"], tilt: 4 },
    shock:       { l: [[100, 256], [56, 280], [100, 172], "open"], r: [[200, 256], [244, 280], [200, 172], "open"] },
    worried:     { l: [[100, 256], [90, 340], [142, 300], "fist"], r: [[200, 256], [210, 340], [158, 300], "fist"], tilt: -3, lean: 1.5 },
    frustrated:  { l: [[100, 256], [88, 338], [96, 414], "fist"], r: [[200, 256], [246, 196], [180, 108], "open"], lean: -2 },
    proud:       { l: [[100, 256], [50, 330], [92, 394], "fist"], r: [[200, 256], [250, 330], [208, 394], "fist"], stance: "relaxed" },
    eureka:      { l: [[100, 256], [88, 338], [94, 414], "open"], r: [[200, 256], [240, 240], [238, 156], "pointup"], lean: -2 },
    determined:  { l: [[100, 256], [92, 340], [128, 296], "fist"], r: [[200, 256], [208, 340], [172, 296], "fist"] },
    skeptical:   { l: [[100, 256], [124, 324], [148, 216], "fist"], r: [[200, 256], [250, 330], [208, 394], "fist"], tilt: -5, stance: "relaxed" },
    unimpressed: { l: [[100, 256], [100, 340], [190, 318], "hidden"], r: [[200, 256], [200, 340], [110, 322], "fist"], cross: true, stance: "relaxed" },
    approving:   { l: [[100, 256], [88, 338], [94, 414], "open"], r: [[200, 256], [236, 330], [238, 262], "thumb"] },
    listening:   { l: [[100, 256], [96, 340], [140, 388], "open"], r: [[200, 256], [204, 340], [160, 388], "open"], tilt: -6 },
    pitch:       { l: [[100, 256], [50, 300], [22, 244], "point"], r: [[200, 256], [250, 300], [278, 244], "point"], stance: "relaxed", lean: 3 },
    shrug:       { l: [[100, 256], [56, 330], [42, 266], "palm"], r: [[200, 256], [244, 330], [258, 266], "palm"], tilt: 3, stance: "relaxed" },
    sheepish:    { l: [[100, 256], [88, 338], [94, 414], "open"], r: [[200, 256], [246, 186], [208, 96], "hidden"], behind: "r" },
    deadpan:     { l: [[100, 256], [88, 338], [94, 414], "open"], r: [[200, 256], [212, 338], [206, 414], "open"] },
    facepalm:    { l: [[100, 256], [90, 340], [140, 360], "fist"], r: [[200, 256], [226, 300], [166, 136], "facepalm"], tilt: 6 },
    actually:    { l: [[100, 256], [88, 338], [94, 414], "open"], r: [[200, 256], [236, 312], [226, 204], "pointup"], tilt: -3, stance: "relaxed" },
  };

  /* ------------------------------------------------------------------ faces */
  const FACES = {
    neutral:     { eyes: { o: 1 }, brows: { dy: 0, a: 0 }, mouth: "smile-s" },
    happy:       { eyes: { closed: "smile" }, brows: { dy: -6, a: -2 }, mouth: "grin", blush: 1 },
    think:       { eyes: { o: 1, look: [.8, -.9], lid: .12 }, brows: { l: [-7, 2], r: [2, -3] }, mouth: "side", extras: ["dots"] },
    shock:       { eyes: { o: 1.3, small: true }, brows: { dy: -13, a: -3 }, mouth: "o", extras: ["lines"] },
    worried:     { eyes: { o: 1, look: [-.4, .4] }, brows: { dy: -4, a: -7 }, mouth: "wobble", extras: ["sweat"] },
    frustrated:  { eyes: { o: .7, lid: .45, look: [0, .4] }, brows: { dy: 4, a: 7 }, mouth: "grit", extras: ["vein"] },
    proud:       { eyes: { closed: "smile" }, brows: { dy: -5, a: -1 }, mouth: "smile", blush: 1, extras: ["sparkle"] },
    eureka:      { eyes: { o: 1.2, look: [.4, -.9] }, brows: { dy: -12, a: -2 }, mouth: "grin", extras: ["sparkle", "sparkle2"] },
    determined:  { eyes: { o: .95, lid: .18 }, brows: { dy: 2, a: 5 }, mouth: "set" },
    skeptical:   { eyes: { o: .9, lid: .32, look: [.7, 0] }, brows: { l: [5, 4], r: [-11, -2] }, mouth: "smirk" },
    unimpressed: { eyes: { o: .9, lid: .48, look: [-.5, 0] }, brows: { l: [1, 2], r: [-10, -2] }, mouth: "flat" },
    approving:   { eyes: { closed: "smile" }, brows: { dy: -4, a: -1 }, mouth: "smile", blush: .6 },
    listening:   { eyes: { o: 1, look: [.35, 0], lid: .1 }, brows: { dy: -3, a: -1 }, mouth: "smile-s" },
    pitch:       { eyes: { l: { closed: "smile" }, r: { o: 1.05 } }, brows: { l: [-2, 2], r: [-8, -1] }, mouth: "grin", extras: ["sparkle"] },
    shrug:       { eyes: { o: 1, look: [0, -.2] }, brows: { dy: -11, a: -4 }, mouth: "eh" },
    sheepish:    { eyes: { closed: "smile" }, brows: { dy: -4, a: -6 }, mouth: "awkward", blush: 1, extras: ["sweat"] },
    deadpan:     { eyes: { o: .9, lid: .55 }, brows: { dy: 2, a: 0 }, mouth: "flat" },
    facepalm:    { eyes: { closed: "line" }, brows: { dy: 3, a: 4 }, mouth: "frown" },
    actually:    { eyes: { closed: "line" }, brows: { l: [2, 1], r: [-10, -2] }, mouth: "smirk", extras: ["sparkle"] },
  };
  /* each person's resting face carries their personality */
  const RESTING = {
    maya:  { eyes: { o: 1.05, look: [0, -.1] }, brows: { dy: -2, a: -1 }, mouth: "smile-s" },
    priya: { eyes: { o: .95, lid: .2 }, brows: { l: [0, 1], r: [-3, 0] }, mouth: "smirk" },
    sam:   { eyes: { o: 1 }, brows: { dy: -5, a: -1 }, mouth: "smile", blush: .4 },
    dev:   { eyes: { o: .95, lid: .38 }, brows: { dy: 1, a: 0 }, mouth: "flat" },
  };

  /* -------------------------------------------------------------- geometry */
  const P = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  function quad(a, b, w1, w2) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    return `M${P([a[0] + nx * w1 / 2, a[1] + ny * w1 / 2])} L${P([b[0] + nx * w2 / 2, b[1] + ny * w2 / 2])} L${P([b[0] - nx * w2 / 2, b[1] - ny * w2 / 2])} L${P([a[0] - nx * w1 / 2, a[1] - ny * w1 / 2])} Z`;
  }
  const toward = (a, b, d) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [b[0] - dx / L * d, b[1] - dy / L * d]; };

  function hand(c, at, from, type, flip) {
    if (type === "hidden") return "";
    let ang = Math.atan2(at[1] - from[1], at[0] - from[0]) * 180 / Math.PI;
    if (type === "pointup") ang = -90;
    if (type === "palm") ang = -90;
    if (type === "thumb") ang = 180;
    if (type === "wave") ang = -80;
    const s = c.skin, sh = c.shade;
    const shapes = {
      open: `<path d="M-6 -11 Q8 -15 20 -10 Q30 -3 28 4 Q26 12 14 13 Q2 14 -6 11 Z" fill="${s}" ${OUT}/><path d="M10 -3 L24 -2 M10 4 L23 6" stroke="${sh}" stroke-width="2" stroke-linecap="round"/><ellipse cx="4" cy="-13" rx="9" ry="5" transform="rotate(-30 4 -13)" fill="${s}" ${OUT}/>`,
      wave: `<path d="M-6 -12 Q10 -15 18 -12 L30 -16 Q35 -14 32 -10 L22 -5 L33 -4 Q37 0 33 3 L22 3 L31 8 Q34 12 29 13 L18 9 Q10 15 -6 12 Z" fill="${s}" ${OUT}/><ellipse cx="4" cy="-14" rx="9" ry="5" transform="rotate(-40 4 -14)" fill="${s}" ${OUT}/>`,
      fist: `<circle cx="6" cy="0" r="14" fill="${s}" ${OUT}/><path d="M12 -8 Q16 -2 12 4 M15 -3 Q18 2 15 7" stroke="${sh}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M-2 -10 Q8 -14 12 -8" stroke="${sh}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
      point: `<circle cx="4" cy="2" r="13" fill="${s}" ${OUT}/><rect x="8" y="-8" width="26" height="9.5" rx="4.75" fill="${s}" ${OUT}/><path d="M8 4 Q14 8 10 12" stroke="${sh}" stroke-width="2" fill="none" stroke-linecap="round"/><ellipse cx="2" cy="-10" rx="8" ry="4.5" transform="rotate(-20 2 -10)" fill="${s}" ${OUT}/>`,
      pointup: `<circle cx="4" cy="2" r="13" fill="${s}" ${OUT}/><rect x="8" y="-6" width="28" height="9.5" rx="4.75" fill="${s}" ${OUT}/><path d="M14 6 Q18 10 12 13" stroke="${sh}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
      thumb: `<rect x="-10" y="-12" width="26" height="24" rx="10" fill="${s}" ${OUT}/><rect x="-4" y="-34" width="10" height="26" rx="5" fill="${s}" ${OUT}/><path d="M-6 -2 L12 -2 M-6 5 L12 5" stroke="${sh}" stroke-width="2" stroke-linecap="round"/>`,
      palm: `<path d="M-6 -12 Q10 -15 20 -10 Q30 -3 28 4 Q26 12 14 13 Q2 14 -6 12 Z" fill="${s}" ${OUT}/><path d="M4 -2 Q12 2 20 -2" stroke="${sh}" stroke-width="2" fill="none" stroke-linecap="round"/><ellipse cx="2" cy="-14" rx="9" ry="5" transform="rotate(-40 2 -14)" fill="${s}" ${OUT}/>`,
      facepalm: `<path d="M-8 -16 Q14 -22 30 -14 Q42 -4 38 8 Q32 20 12 20 Q-6 20 -10 10 Z" fill="${s}" ${OUT}/><path d="M14 -10 L34 -8 M14 -1 L36 1 M14 8 L32 11" stroke="${sh}" stroke-width="2.4" stroke-linecap="round"/>`,
    };
    const f = flip && !["thumb", "pointup", "palm", "wave"].includes(type) ? -1 : 1;
    const mirrorX = (type === "thumb" && !flip) || (type === "palm" && !flip) ? -1 : 1;
    return `<g transform="translate(${P(at)}) rotate(${ang.toFixed(1)}) scale(${mirrorX} ${f})">${shapes[type] || shapes.open}</g>`;
  }

  /* A limb as one smooth tapered shape that passes through the joint,
     instead of two tubes meeting at a circle. */
  function limb(a, b, h, w1, w2, w3) {
    const nrm = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1; return [-dy / L, dx / L]; };
    const n1 = nrm(a, b), n3 = nrm(b, h);
    let n2 = [n1[0] + n3[0], n1[1] + n3[1]]; const L2 = Math.hypot(n2[0], n2[1]);
    n2 = L2 < .2 ? n1 : [n2[0] / L2, n2[1] / L2];
    const off = (p, n, w, k) => [p[0] + n[0] * w / 2 * k, p[1] + n[1] * w / 2 * k];
    const ctl = (p, e, q) => { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; return [e[0] + (e[0] - m[0]) * .75, e[1] + (e[1] - m[1]) * .75]; };
    const aL = off(a, n1, w1, 1), bL = off(b, n2, w2, 1), hL = off(h, n3, w3, 1);
    const aR = off(a, n1, w1, -1), bR = off(b, n2, w2, -1), hR = off(h, n3, w3, -1);
    const fill = `M${P(aL)} Q${P(ctl(aL, bL, hL))} ${P(hL)} L${P(hR)} Q${P(ctl(hR, bR, aR))} ${P(aR)} Z`;
    const edge = `M${P(aL)} Q${P(ctl(aL, bL, hL))} ${P(hL)} M${P(hR)} Q${P(ctl(hR, bR, aR))} ${P(aR)}`;
    return { fill, edge };
  }

  function arm(c, spec, side) {
    let [s, e, h, type] = spec;
    const flip = side === "r", k = side === "l" ? -1 : 1, dx = (c.build.sh - 50) * k;
    s = [s[0] + dx, s[1]]; e = [e[0] + dx, e[1]]; h = [h[0] + (h[1] < 240 ? dx * .3 : dx), h[1]];
    let g = "";
    const whole = limb(s, e, h, 33, 27, 21);
    if (c.rolled) {
      g += `<path d="${whole.fill}" fill="${c.skin}"/><path d="${whole.edge}" fill="none" ${OUT}/>`;
      const up = limb(s, [(s[0] + e[0]) / 2, (s[1] + e[1]) / 2], toward(s, e, -9), 34, 32, 30);
      g += `<path d="${up.fill}" fill="${c.top}"/><path d="${up.edge}" fill="none" ${OUT}/>`;
      g += `<path d="${quad(toward(s, e, 10), toward(s, e, -9), 32, 32)}" fill="${c.topDeep}"/>`;
      if (side === "r" && type !== "hidden") { const w = toward(e, h, 13); g += `<circle cx="${w[0]}" cy="${w[1]}" r="9.5" fill="#2b2f38"/><circle cx="${w[0]}" cy="${w[1]}" r="5" fill="#e9e4d8"/>`; }
    } else {
      g += `<path d="${whole.fill}" fill="${c.top}"/><path d="${whole.edge}" fill="none" ${OUT}/>`;
      g += `<path d="${quad(toward(e, h, 15), toward(e, h, 3), 25, 25)}" fill="${c.topDeep}"/>`;
      /* a fold at the elbow */
      g += `<path d="M${P(toward(s, e, 8))} q${(e[0] - s[0]) > 0 ? 6 : -6} 4 ${(e[0] - s[0]) > 0 ? 10 : -10} 2" stroke="${c.topShade}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    }
    g += `<circle cx="${s[0]}" cy="${s[1]}" r="15" fill="${c.rolled ? c.top : c.top}"/>`;
    g += hand(c, h, e, type, flip);
    return g;
  }

  /* ----------------------------------------------------------------- face */
  function eyePart(c, cx, cy, e, female) {
    const id = "e" + (++uid);
    if (e.closed === "smile") return `<path d="M${cx - 13} ${cy + 3} Q${cx} ${cy - 10} ${cx + 13} ${cy + 3}" stroke="${INK}" stroke-width="4.2" fill="none" stroke-linecap="round"/>` +
      (female ? `<path d="M${cx + (cx < 150 ? -13 : 13)} ${cy + 3} l${cx < 150 ? -5 : 5} -3" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>` : "");
    if (e.closed === "line") return `<path d="M${cx - 12} ${cy + 1} Q${cx} ${cy + 5} ${cx + 12} ${cy + 1}" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    const o = e.o || 1, rx = 13.5, ry = 11 * o, lk = e.look || [0, 0], lid = e.lid || 0;
    const ir = e.small ? 5.6 : 7.6, ix = cx + lk[0] * 4.5, iy = cy + lk[1] * 3.5 + 1;
    let g = `<clipPath id="${id}"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/></clipPath><radialGradient id="${id}g" cx=".45" cy=".3" r=".75"><stop offset="0" stop-color="${c.eyeHi}"/><stop offset="1" stop-color="${c.eye}"/></radialGradient>`;
    if (!lid || lid < .3) g += `<path d="M${cx - 10} ${cy - ry - 7} Q${cx} ${cy - ry - 11} ${cx + 10} ${cy - ry - 7}" stroke="${c.shade}" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".8"/>`;
    g += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#fffdf8"/>`;
    g += `<g clip-path="url(#${id})"><circle cx="${ix}" cy="${iy}" r="${ir}" fill="url(#${id}g)"/><circle cx="${ix}" cy="${iy}" r="${ir * .52}" fill="#120c0a"/>
      <circle cx="${ix + 2.6}" cy="${iy - 3}" r="2.3" fill="#fff"/><circle cx="${ix - 2.4}" cy="${iy + 2.6}" r="1" fill="#fff" opacity=".8"/>
      ${lid > 0 ? `<rect x="${cx - rx - 2}" y="${cy - ry - 2}" width="${rx * 2 + 4}" height="${(ry * 2 + 2) * lid + 2}" fill="${c.skin}"/>` : ""}
      <ellipse cx="${cx}" cy="${cy - ry}" rx="${rx}" ry="3" fill="${c.shade}" opacity=".35"/></g>`;
    const ly = cy - ry + (ry * 2) * lid;
    g += `<path d="M${cx - rx - 1} ${cy + (lid ? ly - cy : 0) * .2} Q${cx} ${ly - (lid ? 2 : 4)} ${cx + rx + 1} ${cy + (lid ? ly - cy : 0) * .2}" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    if (female) g += `<path d="M${cx + (cx < 150 ? -rx : rx)} ${cy - 2} l${cx < 150 ? -6 : 6} -4" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
    g += `<path d="M${cx - 8} ${cy + ry + 3} Q${cx} ${cy + ry + 5} ${cx + 8} ${cy + ry + 3}" stroke="${c.shade}" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/>`;
    return g;
  }

  function brow(c, inner, outer, y, spec) {
    const [dy, a] = spec, iy = y + dy + a, oy = y + dy - a * .4;
    return `<path d="M${inner} ${iy} Q${(inner + outer) / 2} ${Math.min(iy, oy) - 5} ${outer} ${oy}" stroke="${c.brow}" stroke-width="7" fill="none" stroke-linecap="round"/>`;
  }

  const MOUTHS = {
    "smile-s": (c) => `<path d="M139 175 Q150 182 161 175" stroke="${INK}" stroke-width="3.6" fill="none" stroke-linecap="round"/>`,
    smile: (c) => `<path d="M134 171 Q150 187 166 171" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M132 169 l-3 -2 M168 169 l3 -2" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
    grin: (c) => `<path d="M128 166 Q150 200 172 166 Q150 172 128 166 Z" fill="#6b2321"/><path d="M131 167 Q150 172 169 167 L167 173 Q150 177 133 173 Z" fill="#fff"/><path d="M140 186 Q150 180 160 186 Q150 192 140 186 Z" fill="#e3727a"/>`,
    side: (c) => `<path d="M140 178 Q152 177 162 170" stroke="${INK}" stroke-width="3.8" fill="none" stroke-linecap="round"/>`,
    o: (c) => `<ellipse cx="150" cy="178" rx="9" ry="12" fill="#6b2321"/><ellipse cx="150" cy="184" rx="6" ry="4" fill="#e3727a"/>`,
    wobble: (c) => `<path d="M136 179 Q143 173 150 179 Q157 185 164 179" stroke="${INK}" stroke-width="3.6" fill="none" stroke-linecap="round"/>`,
    frown: (c) => `<path d="M137 182 Q150 171 163 182" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    grit: (c) => `<rect x="134" y="171" width="32" height="13" rx="6" fill="#fff" stroke="${INK}" stroke-width="3"/><path d="M142 172 L142 183 M150 172 L150 183 M158 172 L158 183" stroke="${INK}" stroke-width="2"/>`,
    set: (c) => `<path d="M137 177 Q150 181 163 174" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    smirk: (c) => `<path d="M139 178 Q152 180 164 170" stroke="${INK}" stroke-width="3.8" fill="none" stroke-linecap="round"/><path d="M164 170 l3 -1" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
    flat: (c) => `<path d="M139 177 L161 177" stroke="${INK}" stroke-width="3.8" stroke-linecap="round"/>`,
    eh: (c) => `<path d="M136 178 Q144 174 150 177 Q156 180 164 175" stroke="${INK}" stroke-width="3.8" fill="none" stroke-linecap="round"/>`,
    awkward: (c) => `<path d="M131 170 Q150 184 169 170 L167 178 Q150 188 133 178 Z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M134 175 L166 175" stroke="${INK}" stroke-width="2"/>`,
  };

  function extras(list) {
    return (list || []).map((x) => ({
      sweat: `<path d="M212 88 Q202 106 211 114 Q221 106 212 88 Z" fill="#9edcff" stroke="#fff" stroke-width="2"/>`,
      vein: `<g stroke="#e0453a" stroke-width="3.5" fill="none" stroke-linecap="round"><path d="M186 70 q6 4 12 0"/><path d="M186 80 q6 -4 12 0"/><path d="M188 68 q-4 6 0 12"/><path d="M196 68 q4 6 0 12"/></g>`,
      sparkle: `<path d="M228 66 L232 78 L244 82 L232 86 L228 98 L224 86 L212 82 L224 78 Z" fill="#ffd43b"/>`,
      sparkle2: `<path d="M74 58 L77 66 L85 69 L77 72 L74 80 L71 72 L63 69 L71 66 Z" fill="#ffd43b"/>`,
      lines: `<g stroke="${INK}" stroke-width="4" stroke-linecap="round"><path d="M150 26 L150 10"/><path d="M106 40 L96 26"/><path d="M194 40 L204 26"/></g>`,
      dots: `<g fill="#fff" stroke="${INK}" stroke-width="2.5"><circle cx="222" cy="92" r="5"/><circle cx="236" cy="72" r="7.5"/><circle cx="252" cy="46" r="11"/></g>`,
    }[x] || "")).join("");
  }

  function face(name, c, mood) {
    let f = mood === "neutral" ? RESTING[name] : FACES[mood] || FACES.neutral;
    const female = !!c.lashes;
    const eL = f.eyes.l || f.eyes, eR = f.eyes.r || f.eyes;
    const bl = f.brows.l || [f.brows.dy || 0, f.brows.a || 0], br = f.brows.r || [f.brows.dy || 0, f.brows.a || 0];
    let g = "";
    if (f.blush) g += `<ellipse cx="114" cy="158" rx="12" ry="7" fill="${c.blush}" opacity="${.42 * f.blush}"/><ellipse cx="186" cy="158" rx="12" ry="7" fill="${c.blush}" opacity="${.42 * f.blush}"/>`;
    g += `<g class="cx-eyes">${eyePart(c, 124, 132, eL, female)}${eyePart(c, 176, 132, eR, female)}</g>`;
    g += brow(c, 138, 110, 106, bl) + brow(c, 162, 190, 106, br);
    g += `<path d="M153 136 Q145 152 148 158 Q153 162 160 157" stroke="${c.shade}" stroke-width="3.4" fill="none" stroke-linecap="round"/><ellipse cx="156.5" cy="157.5" rx="2.6" ry="1.8" fill="${c.shade}"/><circle cx="147" cy="146" r="2.4" fill="#fff" opacity=".28"/>`;
    if (c.lip && ["smile-s", "smile", "smirk", "flat", "set", "side"].includes(f.mouth)) g += `<path d="M142 181 Q150 186 158 181" stroke="${c.lip}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".55"/>`;
    g += (MOUTHS[f.mouth] || MOUTHS["smile-s"])(c);
    return { g, extras: extras(f.extras) };
  }

  /* ----------------------------------------------------------------- hair */
  const HAIR = {
    maya: (c) => ({
      back: `<circle cx="150" cy="44" r="29" fill="${c.hair}" ${OUT}/><path d="M134 34 Q150 22 166 34" stroke="${c.hairHi}" stroke-width="4" fill="none" stroke-linecap="round"/>
        <rect x="132" y="66" width="36" height="10" rx="5" fill="${c.top}"/>
        <path d="M86 132 C82 70 112 52 150 52 C190 52 218 70 214 132 L206 136 C206 100 196 84 180 78 L120 78 C104 84 94 100 94 136 Z" fill="${c.hair}" ${OUT}/>`,
      front: `<path d="M90 128 C88 80 116 58 152 58 C188 58 212 80 210 124 C202 102 186 88 166 82 C148 96 118 106 90 128 Z" fill="${c.hair}" ${OUT}/>
        <path d="M122 72 Q148 64 172 72" stroke="${c.hairHi}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".9"/>
        <path d="M96 118 C90 140 92 160 100 176" stroke="${c.hair}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
      top: `<g fill="none" stroke="#2a1f1c" stroke-width="3.6"><circle cx="124" cy="132" r="18" fill="rgba(255,255,255,.1)"/><circle cx="176" cy="132" r="18" fill="rgba(255,255,255,.1)"/><path d="M142 130 Q150 125 158 130"/><path d="M106 128 L92 124"/><path d="M194 128 L208 124"/></g>
        <path d="M114 124 L120 118 M166 124 L172 118" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>`,
    }),
    priya: (c) => ({
      back: `<path d="M80 134 C74 66 110 42 152 42 C196 42 226 66 220 136 L222 196 C222 210 206 214 196 204 L196 156 L104 156 L104 204 C94 214 78 210 78 196 Z" fill="${c.hairShade}"/>
        <path d="M84 134 C80 72 112 48 152 48 C192 48 220 72 216 136 L216 192 C214 202 204 204 200 198 L200 150 L100 150 L100 198 C96 204 86 202 84 192 Z" fill="${c.hair}" ${OUT}/>`,
      front: `<path d="M90 130 C86 80 118 54 156 56 C194 58 214 86 210 130 C198 104 176 88 148 82 C130 98 110 114 90 130 Z" fill="${c.hair}" ${OUT}/>
        <path d="M90 102 C84 142 86 178 98 200 L108 200 C100 172 100 140 106 112 Z" fill="${c.hair}" ${OUT}/>
        <path d="M120 66 Q150 56 186 70 M104 92 Q120 76 140 70 M196 96 Q204 120 204 150" stroke="${c.hairHi}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path d="M150 84 Q132 100 116 110" stroke="${c.hairShade}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
      top: `<circle cx="210" cy="156" r="5" fill="none" stroke="#e8b84a" stroke-width="3"/>`,
    }),
    sam: (c) => ({
      back: `<path d="M90 126 C88 80 114 56 150 56 C190 56 212 80 210 126 L204 126 C202 100 194 90 180 86 L120 86 C106 90 98 100 96 126 Z" fill="${c.hairShade}"/>`,
      front: `<path d="M94 112 C92 70 118 44 156 40 C190 38 214 60 208 108 C200 88 186 78 168 76 C158 64 138 62 120 72 C108 80 98 94 94 112 Z" fill="${c.hair}" ${OUT}/>
        <path d="M112 66 C130 34 176 28 200 56 C182 48 154 46 132 62 Z" fill="${c.hairHi}"/>
        <path d="M128 76 Q150 62 176 70 M120 86 Q132 74 150 72" stroke="${c.hairShade}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
      top: "",
    }),
    dev: (c) => {
      const curls = [[104, 90, 17], [116, 70, 19], [138, 58, 20], [162, 56, 20], [184, 66, 19], [198, 86, 16], [128, 82, 15], [172, 80, 15], [150, 74, 16], [94, 108, 11], [206, 106, 11]];
      return {
        back: `<path d="M88 132 C86 92 104 72 150 70 C196 72 214 92 212 132 L206 132 C204 106 196 94 186 88 L114 88 C104 94 96 106 94 132 Z" fill="${c.hair}" opacity=".7"/>`,
        front: `<g fill="${c.hair}" stroke="${c.hairHi}" stroke-width="1.6">${curls.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("")}</g>
          <g fill="none" stroke="${c.hairHi}" stroke-width="2.6" stroke-linecap="round">${curls.slice(0, 9).map(([x, y, r]) => `<path d="M${x - r * .5} ${y - r * .25} q${r * .4} -${r * .45} ${r * .8} 0"/>`).join("")}</g>
          <path d="M100 156 C104 190 128 204 150 204 C172 204 196 190 200 156 C194 182 174 194 150 194 C126 194 106 182 100 156 Z" fill="${c.hair}" opacity=".32"/>`,
        top: "",
      };
    },
  };

  /* ---------------------------------------------------------------- torso */
  function torso(name, c) {
    const { sh, wa } = c.build, L = 150 - sh, R = 150 + sh, O = sh + 18;
    const base = `M${L} 234 Q150 222 ${R} 234 Q${150 + O} 240 ${150 + O} 262 L${150 + wa} 404 Q150 414 ${150 - wa} 404 L${150 - O} 262 Q${150 - O} 240 ${L} 234 Z`;
    let g = "";
    if (name === "dev") g += `<path d="M104 236 C104 204 196 204 196 236 Q150 254 104 236 Z" fill="${c.topDeep}"/>`;
    g += `<path d="${base}" fill="${c.top}" ${OUT}/>`;
    g += `<path d="M${R - 2} 238 Q${150 + O - 2} 244 ${150 + O - 2} 264 L${150 + wa - 1} 402 Q${150 + wa - 18} 407 ${150 + wa - 34} 408 Q${R - 6} 330 ${R - 2} 238 Z" fill="${c.topShade}"/>`;
    if (name === "maya") g += `<path d="M126 232 Q150 250 174 232" stroke="${c.topDeep}" stroke-width="9" fill="none" stroke-linecap="round"/>
      <path d="M${150 - wa + 2} 390 Q150 402 ${150 + wa - 2} 390 L${150 + wa} 404 Q150 414 ${150 - wa} 404 Z" fill="${c.topDeep}"/>
      <path d="M134 238 L146 300 M166 238 L154 300" stroke="#2f5bd8" stroke-width="3.5"/>
      <rect x="138" y="298" width="24" height="32" rx="4" fill="#fbfaf6"/><rect x="142" y="304" width="16" height="5" rx="2" fill="${c.top}"/><rect x="142" y="313" width="11" height="3" rx="1.5" fill="#c9c3b6"/>`;
    if (name === "priya") g += `<path d="M126 230 L150 300 L174 230 Z" fill="${c.inner}"/>
      <path d="M124 232 L150 318 L138 320 L110 250 Q114 238 124 232 Z" fill="${c.topDeep}"/><path d="M176 232 L150 318 L162 320 L190 250 Q186 238 176 232 Z" fill="${c.topDeep}"/>
      <circle cx="150" cy="346" r="4" fill="${c.topDeep}"/><circle cx="150" cy="372" r="4" fill="${c.topDeep}"/><path d="M168 300 L192 298" stroke="${c.topDeep}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="124" cy="270" r="6" fill="#e8b84a"/><circle cx="124" cy="270" r="2.5" fill="#fff3c4"/>`;
    if (name === "sam") g += `<path d="M150 252 L150 392" stroke="${c.topDeep}" stroke-width="2.5"/><g fill="#f4f7fc">${[270, 300, 330, 360].map((y) => `<circle cx="154" cy="${y}" r="2.6"/>`).join("")}</g>
      <path d="M128 228 L150 254 L138 268 L122 238 Z M172 228 L150 254 L162 268 L178 238 Z" fill="#f4f7fc"/><path d="M134 232 Q150 244 166 232" stroke="${c.shade}" stroke-width="5" fill="none"/>
      <path d="M${150 - wa - 2} 392 L${150 + wa + 2} 392 L${150 + wa + 2} 408 Q150 416 ${150 - wa - 2} 408 Z" fill="#5a3a22"/><rect x="140" y="392" width="20" height="15" rx="3" fill="none" stroke="#d7b46a" stroke-width="3"/>`;
    if (name === "dev") g += `<path d="M116 330 L184 330 L194 386 L106 386 Z" fill="${c.topShade}"/><path d="M116 330 L184 330" stroke="${c.topDeep}" stroke-width="3"/>
      <path d="M138 238 L136 290 M162 238 L164 290" stroke="#f4f1ea" stroke-width="3.5" stroke-linecap="round"/><circle cx="136" cy="292" r="3.5" fill="#f4f1ea"/><circle cx="164" cy="292" r="3.5" fill="#f4f1ea"/>
      <circle cx="186" cy="272" r="9" fill="#fff3c4"/><path d="M182 272 l3 3 l5 -6" stroke="${c.topDeep}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <path d="M90 392 Q150 404 210 392 L212 404 Q150 414 88 404 Z" fill="${c.topDeep}"/>`;
    return g;
  }

  function legs(name, c, stance) {
    const wide = name === "priya" ? 9 : 0, hp = c.build.hip, rx = stance === "relaxed" ? 22 : 0;
    const lO = 150 - hp, rO = 150 + hp;
    let g = `<path d="M${lO} 396 L${rO} 396 L${rO - 2} 440 L${lO + 2} 440 Z" fill="${c.legs}"/>
      <path d="M${lO + 2} 400 L150 400 L148 598 L${110 - wide} 598 Z" fill="${c.legs}" ${OUT}/>
      <path d="M150 400 L${rO - 2} 400 Q${rO + rx * .4} 500 ${192 + wide + rx} 598 L${154 + rx} 598 Q${152 + rx * .3} 500 150 420 Z" fill="${c.legs}" ${OUT}/>
      <path d="M150 420 Q${152 + rx * .3} 500 ${154 + rx} 598 L${166 + rx} 598 Q${162 + rx * .3} 500 160 430 Z" fill="${c.legsShade}"/>
      <path d="M${rO - 14} 410 L${rO - 2} 400 Q${rO + rx * .4} 500 ${192 + wide + rx} 598 L${182 + rx} 598 Z" fill="${c.legsShade}" opacity=".7"/>
      <path d="M150 400 L150 452" stroke="${c.legsShade}" stroke-width="2.4"/>`;
    if (name === "dev") g += `<path d="M112 584 L148 584 M${156 + rx} 584 L${190 + rx} 584" stroke="#5a74a6" stroke-width="4"/>`;
    g += `<path d="M104 594 L148 594 L150 612 Q150 625 138 625 L86 625 Q76 625 78 614 Q84 598 104 594 Z" fill="${c.shoe}" ${OUT}/>
      <g transform="translate(${rx} 0) rotate(${rx ? 6 : 0} 186 610)"><path d="M152 594 L196 594 Q216 598 222 614 Q224 625 214 625 L162 625 Q150 625 150 612 Z" fill="${c.shoe}" ${OUT}/>
      <path d="M152 620 L220 620" stroke="${c.sole}" stroke-width="5" stroke-linecap="round"/></g>
      <path d="M80 620 L148 620" stroke="${c.sole}" stroke-width="5" stroke-linecap="round"/>`;
    return g;
  }

  function person(name, mood = "neutral", opts = {}) {
    const c = CAST[name], pose = POSES[mood] || POSES.neutral, hair = HAIR[name](c), fc = face(name, c, mood);
    const tilt = pose.tilt || 0, fx = (opts.facing || 0) * 9;
    const head = `<g class="cx-head" transform="rotate(${tilt} 150 214)">
      ${hair.back}
      <path d="M134 190 L166 190 L170 238 Q150 246 130 238 Z" fill="${c.shade}"/>
      ${fx > 0 ? "" : `<ellipse cx="${88 - fx * .3}" cy="138" rx="11" ry="16" fill="${c.skin}" ${OUT}/>`}${fx < 0 ? "" : `<ellipse cx="${212 - fx * .3}" cy="138" rx="11" ry="16" fill="${c.shade}" ${OUT}/>`}
      <path d="M90 126 C90 82 116 62 150 62 C184 62 210 82 210 126 C210 168 186 202 150 204 C114 202 90 168 90 126 Z" fill="${c.skin}" ${OUT}/>
      <path d="M196 92 C210 112 212 150 196 180 C188 194 172 202 150 204 C176 196 194 172 198 140 C200 120 200 106 196 92 Z" fill="${c.shade}" opacity=".45"/>
      <g transform="translate(${fx * .4} 0)">${hair.front}</g>
      <g class="cx-face" transform="translate(${fx} 0)">${fc.g}</g>
      <g transform="translate(${fx} 0)">${hair.top}</g>
      ${name === "dev" && mood !== "facepalm" ? "" : ""}
    </g>`;
    const devPhones = name === "dev" ? `<path d="M106 222 Q150 270 194 222" stroke="#2b2f38" stroke-width="9" fill="none" stroke-linecap="round"/>
      <ellipse cx="104" cy="220" rx="14" ry="18" fill="#2b2f38"/><ellipse cx="196" cy="220" rx="14" ry="18" fill="#2b2f38"/><ellipse cx="104" cy="220" rx="7" ry="10" fill="#ffd43b"/><ellipse cx="196" cy="220" rx="7" ry="10" fill="#ffd43b"/>` : "";
    const L = arm(c, pose.l, "l"), R = arm(c, pose.r, "r");
    const shadow = opts.noShadow ? "" : `<ellipse cx="150" cy="627" rx="96" ry="11" fill="rgba(0,0,0,.2)"/>`;
    const s = c.scale;
    let upper = torso(name, c);
    if (pose.behind === "r") upper += R;
    upper += devPhones + head;
    if (pose.cross) upper += L + R; else { upper += L; if (pose.behind !== "r") upper += R; }
    upper += `<g class="cx-extras" transform="rotate(${tilt} 150 214)">${fc.extras}</g>`;
    return `<svg class="cx-person cx-${name} cx-${mood}" viewBox="0 0 300 640" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${name[0].toUpperCase() + name.slice(1)}, ${mood}">
      ${shadow}
      <g transform="translate(${(150 - 150 * s).toFixed(1)} ${(640 - 640 * s).toFixed(1)}) scale(${s})">
        <g transform="rotate(${(pose.lean || 0) * .25} 150 620)">${legs(name, c, pose.stance)}</g>
        <g class="cx-upper" transform="rotate(${pose.lean || 0} 150 420)">${upper}</g>
      </g></svg>`;
  }

  const MOODS = ["neutral", "happy", "think", "shock", "worried", "frustrated", "proud"];
  const moodsFor = (name) => MOODS.concat(CAST[name].sig);

  /* scenes come from v1 (cast.js) if loaded; otherwise a plain backdrop */
  const prev = global.Codex || {};
  global.Codex = { ...prev, CAST, POSES, FACES, person, MOODS, moodsFor, scene: prev.scene, SCENE_KEYS: prev.SCENE_KEYS, version: 3 };
})(window);
