/* =====================================================================
   THE CODEX CAST: a parametric vector character system.
   person(name, mood) -> SVG markup. Same proportions, same palette,
   every time. A new pose is a set of joint coordinates, not a new image.
   ===================================================================== */
(function (global) {
  const CAST = {
    maya: {
      role: "Product manager", skin: "#c4835f", skinShade: "#a96d4d", hair: "#2a1c18",
      top: "#ef6b4d", topShade: "#d55a3e", legs: "#2c3350", shoes: "#f4f1ea", scale: 1,
    },
    priya: {
      role: "Design lead", skin: "#8c5a42", skinShade: "#764a35", hair: "#d9d6de",
      top: "#5d3d91", topShade: "#4a2f77", inner: "#f3e9d8", legs: "#1d1b24", shoes: "#1d1b24", scale: 1.01,
    },
    sam: {
      role: "Commercial lead", skin: "#f1c6a5", skinShade: "#dcab88", hair: "#e3b45f",
      top: "#8fbaf2", topShade: "#77a3de", legs: "#c9a878", shoes: "#6b4529", scale: 1.06, rolled: true,
    },
    dev: {
      role: "Engineer", skin: "#7a4b35", skinShade: "#653d2a", hair: "#1c1511",
      top: "#3f9070", topShade: "#327a5e", legs: "#34497a", shoes: "#f4f1ea", scale: 1.02,
    },
  };

  /* Arm joints, viewer's left arm first: [shoulder, elbow, hand] */
  const POSES = {
    neutral:    { l: [[78, 172], [68, 238], [72, 300]], r: [[162, 172], [172, 238], [168, 300]] },
    happy:      { l: [[78, 172], [64, 238], [70, 298]], r: [[162, 172], [200, 140], [212, 84]] },
    think:      { l: [[78, 172], [80, 244], [138, 258]], r: [[162, 172], [182, 232], [134, 150]] },
    shock:      { l: [[78, 172], [52, 214], [84, 128]], r: [[162, 172], [188, 214], [156, 128]] },
    worried:    { l: [[78, 172], [66, 244], [112, 222]], r: [[162, 172], [174, 244], [128, 222]] },
    frustrated: { l: [[78, 172], [70, 240], [80, 298]], r: [[162, 172], [204, 150], [150, 66]] },
    proud:      { l: [[78, 172], [40, 232], [82, 282]], r: [[162, 172], [200, 232], [158, 282]] },
  };

  const FACES = {
    neutral:    { eyes: "dot", brows: [0, 0], mouth: "smile-s" },
    happy:      { eyes: "arc", brows: [-3, -3], mouth: "grin" },
    think:      { eyes: "up", brows: [-4, 2], mouth: "side" },
    shock:      { eyes: "wide", brows: [-7, -7], mouth: "o" },
    worried:    { eyes: "dot", brows: [-2, 4], mouth: "wobble", tilt: "worry" },
    frustrated: { eyes: "squint", brows: [3, 3], mouth: "frown", tilt: "angry" },
    proud:      { eyes: "arc", brows: [-2, -2], mouth: "smile" },
  };

  const line = (pts) => "M" + pts.map((p) => p.join(" ")).join(" L");

  function arm(c, joints, front) {
    const [s, e, h] = joints;
    const sleeve = c.rolled
      ? `<path d="M${s.join(" ")} L${e.join(" ")}" stroke="${c.top}" stroke-width="25" stroke-linecap="round" fill="none"/>
         <path d="M${e.join(" ")} L${h.join(" ")}" stroke="${c.skin}" stroke-width="19" stroke-linecap="round" fill="none"/>
         <circle cx="${e[0]}" cy="${e[1]}" r="12.5" fill="${c.topShade}"/>`
      : `<path d="${line(joints)}" stroke="${front ? c.top : c.topShade}" stroke-width="25" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    return sleeve + `<circle cx="${h[0]}" cy="${h[1]}" r="12.5" fill="${c.skin}"/>`;
  }

  function face(c, mood) {
    const f = FACES[mood] || FACES.neutral, ink = "#231a17";
    const ex = [103, 137], ey = 100;
    let eyes = "";
    ex.forEach((x) => {
      if (f.eyes === "dot") eyes += `<ellipse class="cx-eye" cx="${x}" cy="${ey}" rx="4.6" ry="5.6" fill="${ink}"/>`;
      if (f.eyes === "wide") eyes += `<circle cx="${x}" cy="${ey}" r="7.5" fill="#fff"/><circle class="cx-eye" cx="${x}" cy="${ey}" r="4" fill="${ink}"/>`;
      if (f.eyes === "up") eyes += `<ellipse class="cx-eye" cx="${x + 2}" cy="${ey - 2}" rx="4.6" ry="5.6" fill="${ink}"/>`;
      if (f.eyes === "arc") eyes += `<path d="M${x - 6} ${ey + 2} Q${x} ${ey - 6} ${x + 6} ${ey + 2}" stroke="${ink}" stroke-width="3.4" fill="none" stroke-linecap="round"/>`;
      if (f.eyes === "squint") eyes += `<path d="M${x - 6} ${ey} L${x + 6} ${ey}" stroke="${ink}" stroke-width="3.6" stroke-linecap="round"/>`;
    });
    const [bl, br] = f.brows;
    const tl = f.tilt === "worry" ? -4 : f.tilt === "angry" ? 4 : 0;
    const brows =
      `<path d="M${ex[0] - 8} ${ey - 13 + bl - tl} L${ex[0] + 7} ${ey - 13 + bl + tl}" stroke="${c.hair === "#d9d6de" ? "#6d6672" : ink}" stroke-width="3.6" stroke-linecap="round"/>` +
      `<path d="M${ex[1] - 7} ${ey - 13 + br + tl} L${ex[1] + 8} ${ey - 13 + br - tl}" stroke="${c.hair === "#d9d6de" ? "#6d6672" : ink}" stroke-width="3.6" stroke-linecap="round"/>`;
    const mouths = {
      "smile-s": `<path d="M112 121 Q120 126 128 121" stroke="${ink}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`,
      smile: `<path d="M109 119 Q120 130 131 119" stroke="${ink}" stroke-width="3.4" fill="none" stroke-linecap="round"/>`,
      grin: `<path d="M107 117 Q120 136 133 117 Z" fill="#7a2b26"/><path d="M110 118 L130 118 L128 122 L112 122 Z" fill="#fff"/>`,
      side: `<path d="M114 123 Q122 121 129 118" stroke="${ink}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`,
      o: `<ellipse cx="120" cy="124" rx="6" ry="8" fill="#7a2b26"/>`,
      wobble: `<path d="M110 125 Q115 121 120 125 Q125 129 130 125" stroke="${ink}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`,
      frown: `<path d="M110 127 Q120 119 130 127" stroke="${ink}" stroke-width="3.4" fill="none" stroke-linecap="round"/>`,
    };
    const blush = mood === "happy" || mood === "proud"
      ? `<ellipse cx="94" cy="114" rx="7" ry="4.5" fill="#e8806b" opacity=".35"/><ellipse cx="146" cy="114" rx="7" ry="4.5" fill="#e8806b" opacity=".35"/>` : "";
    return blush + `<g class="cx-eyes">${eyes}</g>` + brows + mouths[f.mouth];
  }

  const HAIR = {
    maya: (c) => ({
      back: `<circle cx="120" cy="40" r="24" fill="${c.hair}"/>`,
      front: `<path d="M73 104 C70 60 96 46 122 46 C150 46 170 62 168 104 C160 82 146 70 126 66 C110 76 92 82 73 104 Z" fill="${c.hair}"/>`,
      extra: `<g fill="none" stroke="#1f1a17" stroke-width="3"><circle cx="103" cy="100" r="13"/><circle cx="137" cy="100" r="13"/><path d="M116 99 Q120 96 124 99"/><path d="M90 98 L76 94"/><path d="M150 98 L164 94"/></g>`,
    }),
    priya: (c) => ({
      back: `<path d="M66 100 C62 50 92 40 120 40 C150 40 178 52 174 100 L176 140 Q170 150 158 146 L156 110 L84 110 L82 146 Q70 150 64 140 Z" fill="${c.hair}"/>`,
      front: `<path d="M72 100 C72 60 98 48 122 48 C148 48 170 62 168 98 C152 86 134 70 120 60 C108 78 90 90 72 100 Z" fill="${c.hair}"/><path d="M120 60 C112 72 104 80 96 86" stroke="#a9a4b2" stroke-width="4" fill="none" stroke-linecap="round"/>`,
      extra: "",
    }),
    sam: (c) => ({
      back: "",
      front: `<path d="M74 96 C70 58 94 42 124 42 C154 42 172 58 166 94 C162 80 152 70 140 66 C132 74 110 70 98 62 C88 70 78 80 74 96 Z" fill="${c.hair}"/><path d="M98 62 C112 50 132 50 146 58" stroke="#c99a46" stroke-width="4" fill="none" stroke-linecap="round"/>`,
      extra: "",
    }),
    dev: (c) => ({
      back: "",
      front: `<g fill="${c.hair}"><circle cx="86" cy="76" r="16"/><circle cx="104" cy="60" r="18"/><circle cx="126" cy="56" r="18"/><circle cx="148" cy="66" r="17"/><circle cx="160" cy="84" r="13"/><circle cx="78" cy="94" r="10"/></g>`,
      extra: `<path d="M84 150 Q120 182 156 150" stroke="#2b2f38" stroke-width="7" fill="none" stroke-linecap="round"/><rect x="72" y="138" width="20" height="26" rx="8" fill="#2b2f38"/><rect x="148" y="138" width="20" height="26" rx="8" fill="#2b2f38"/>`,
    }),
  };

  function torso(name, c) {
    let t = `<path d="M74 164 Q120 148 166 164 L174 302 Q120 314 66 302 Z" fill="${c.top}"/>`;
    if (name === "priya") t += `<path d="M104 156 L120 214 L136 156 Z" fill="${c.inner}"/><path d="M98 158 L120 230 L108 160 Z M142 158 L120 230 L132 160 Z" fill="${c.topShade}"/><circle cx="120" cy="252" r="3" fill="${c.topShade}"/>`;
    if (name === "sam") t += `<path d="M104 156 L120 176 L136 156 L130 170 L120 182 L110 170 Z" fill="#f3f6fb"/><path d="M120 182 L120 296" stroke="${c.topShade}" stroke-width="2"/>`;
    if (name === "dev") t += `<path d="M96 230 L144 230 L148 270 L92 270 Z" fill="${c.topShade}" opacity=".6"/><path d="M110 160 L108 196 M130 160 L132 196" stroke="#f4f1ea" stroke-width="3" stroke-linecap="round"/>`;
    if (name === "maya") t += `<path d="M98 158 Q120 172 142 158" stroke="${c.topShade}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
    return t;
  }

  function person(name, mood = "neutral", opts = {}) {
    const c = CAST[name], p = POSES[mood] || POSES.neutral, hair = HAIR[name](c);
    const behindL = mood === "proud" || mood === "neutral" || mood === "happy";
    const legs = `
      <rect x="88" y="284" width="64" height="44" rx="14" fill="${c.legs}"/>
      <path d="M104 300 L101 478" stroke="${c.legs}" stroke-width="31" stroke-linecap="round"/>
      <path d="M136 300 L139 478" stroke="${c.legs}" stroke-width="31" stroke-linecap="round"/>
      <ellipse cx="94" cy="490" rx="22" ry="10" fill="${c.shoes}"/><ellipse cx="146" cy="490" rx="22" ry="10" fill="${c.shoes}"/>
      <path d="M74 492 L116 492 M124 492 L168 492" stroke="rgba(0,0,0,.18)" stroke-width="3" stroke-linecap="round"/>`;
    const head = `
      ${hair.back}
      <rect x="109" y="128" width="22" height="32" rx="6" fill="${c.skinShade}"/>
      <ellipse cx="74" cy="104" rx="8" ry="11" fill="${c.skinShade}"/><ellipse cx="166" cy="104" rx="8" ry="11" fill="${c.skinShade}"/>
      <ellipse cx="120" cy="96" rx="47" ry="50" fill="${c.skin}"/>
      ${hair.front}
      <g class="cx-face">${face(c, mood)}</g>
      <path d="M118 104 Q114 114 121 115" stroke="${c.skinShade}" stroke-width="3" fill="none" stroke-linecap="round"/>
      ${hair.extra}`;
    const shadow = opts.noShadow ? "" : `<ellipse cx="120" cy="500" rx="76" ry="10" fill="rgba(0,0,0,.18)"/>`;
    const s = c.scale;
    return `<svg class="cx-person cx-${name} cx-${mood}" viewBox="0 0 240 512" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${name[0].toUpperCase() + name.slice(1)}, ${mood}">
      ${shadow}
      <g transform="translate(${120 - 120 * s} ${512 - 512 * s}) scale(${s})">
        ${legs}
        <g class="cx-upper">
          ${behindL ? "" : ""}
          ${torso(name, c)}
          ${head}
          ${arm(c, p.l, false)}
          ${arm(c, p.r, true)}
        </g>
      </g>
    </svg>`;
  }

  /* --------------------------------------------------------- scenes */
  const SCENES = {
    "office": { wall: ["#cfdcea", "#b8c9dc"], floor: "#8ea0b5", window: true, props: ["desk", "plant", "lamp"] },
    "meeting": { wall: ["#ddd3ea", "#c7bbdc"], floor: "#8f839f", screen: true, props: ["table", "plant"] },
    "desks": { wall: ["#f0dcc6", "#e3c8ab"], floor: "#b39578", window: true, props: ["monitors", "plant"] },
    "evening": { wall: ["#2b3354", "#1f2541"], floor: "#161b30", window: true, night: true, props: ["desk", "lamp-on"] },
    "board": { wall: ["#e6e9e1", "#d3d8cc"], floor: "#9aa18e", board: true, props: ["plant"] },
  };
  let sceneCount = 0;
  function scene(key) {
    const s = SCENES[key] || SCENES.office, W = 1600, H = 900, fy = 640;
    const uid = key + "-" + (++sceneCount);
    let g = `<defs><linearGradient id="w-${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.wall[0]}"/><stop offset="1" stop-color="${s.wall[1]}"/></linearGradient>
      <radialGradient id="l-${uid}" cx=".5" cy=".2" r=".8"><stop offset="0" stop-color="#fff" stop-opacity="${s.night ? .08 : .35}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#w-${uid})"/>
      <rect y="${fy}" width="${W}" height="${H - fy}" fill="${s.floor}"/>
      <rect y="${fy}" width="${W}" height="10" fill="rgba(0,0,0,.08)"/>`;
    if (s.window) {
      const sky = s.night ? "#0f1430" : "#eaf4ff";
      g += `<g transform="translate(980 120)"><rect width="460" height="360" rx="14" fill="${s.night ? "#141a36" : "#f7f3ec"}"/><rect x="16" y="16" width="428" height="328" rx="8" fill="${sky}"/>
        <g fill="${s.night ? "#2a3466" : "#c9dcef"}"><rect x="40" y="200" width="60" height="144"/><rect x="110" y="150" width="70" height="194"/><rect x="190" y="230" width="50" height="114"/><rect x="250" y="170" width="80" height="174"/><rect x="340" y="210" width="80" height="134"/></g>
        ${s.night ? `<g fill="#ffd36b" opacity=".8"><rect x="124" y="170" width="8" height="10"/><rect x="146" y="200" width="8" height="10"/><rect x="266" y="190" width="8" height="10"/><rect x="290" y="236" width="8" height="10"/><rect x="356" y="230" width="8" height="10"/></g><circle cx="380" cy="70" r="22" fill="#f4efe0"/>` : `<circle cx="370" cy="74" r="30" fill="#fff6d8"/>`}
        <rect x="224" y="16" width="12" height="328" fill="${s.night ? "#141a36" : "#f7f3ec"}"/></g>`;
    }
    if (s.screen) g += `<g transform="translate(560 130)"><rect width="520" height="300" rx="16" fill="#2a2633"/><rect x="14" y="14" width="492" height="272" rx="8" fill="#3b3550"/>
        <path d="M60 230 L150 190 L230 205 L320 120 L420 150 L460 90" stroke="#ff9b7a" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="60" y="60" width="160" height="16" rx="8" fill="#6c638a"/></g>`;
    if (s.board) g += `<g transform="translate(480 110)"><rect width="640" height="380" rx="12" fill="#fbfbf8" stroke="#c9cdc2" stroke-width="10"/>
        <g stroke="#2f5bd8" stroke-width="6" fill="none" stroke-linecap="round"><path d="M70 90 L300 90"/><path d="M70 170 L420 170"/><path d="M70 250 L360 250"/></g><g fill="#ffd43b"><circle cx="50" cy="90" r="10"/><circle cx="50" cy="170" r="10"/><circle cx="50" cy="250" r="10"/></g>
        <path d="M480 260 Q520 200 580 230" stroke="#ef6b4d" stroke-width="6" fill="none" stroke-linecap="round"/></g>`;
    (s.props || []).forEach((p) => {
      if (p === "plant") g += `<g transform="translate(150 470)"><path d="M40 0 C10 -60 -10 -100 20 -150 C40 -100 50 -60 40 0 Z M44 0 C70 -60 100 -90 80 -140 C60 -100 52 -60 44 0 Z M42 0 C40 -50 60 -110 40 -170 C30 -110 34 -50 42 0 Z" fill="#3f8f6b"/><path d="M10 0 L74 0 L64 90 L20 90 Z" fill="#e37956"/></g>`;
      if (p === "desk") g += `<g transform="translate(220 470)"><rect x="0" y="0" width="560" height="22" rx="6" fill="#7b5a43"/><rect x="30" y="22" width="16" height="148" fill="#5f4433"/><rect x="514" y="22" width="16" height="148" fill="#5f4433"/>
          <rect x="200" y="-150" width="230" height="140" rx="10" fill="#22252d"/><rect x="210" y="-140" width="210" height="116" rx="5" fill="${s.night ? "#4a6bd6" : "#9ec2f0"}"/><rect x="295" y="-10" width="40" height="10" fill="#22252d"/></g>`;
      if (p === "lamp" || p === "lamp-on") g += `<g transform="translate(700 0)"><rect x="-2" width="4" height="120" fill="#3a3a44"/><path d="M-50 160 L50 160 L30 120 L-30 120 Z" fill="${p === "lamp-on" ? "#ffd36b" : "#f4f1ea"}"/>${p === "lamp-on" ? `<path d="M-50 160 L50 160 L180 640 L-180 640 Z" fill="#ffd36b" opacity=".07"/>` : ""}</g>`;
      if (p === "table") g += `<g><path d="M260 600 L1340 600 L1420 700 L180 700 Z" fill="#6e5a7d"/><rect x="180" y="700" width="1240" height="18" fill="#57476a"/></g>`;
      if (p === "monitors") g += `<g transform="translate(160 460)"><rect width="760" height="22" rx="6" fill="#f6efe5"/><rect x="20" y="22" width="14" height="160" fill="#cbbba7"/><rect x="726" y="22" width="14" height="160" fill="#cbbba7"/>
          <g transform="translate(70 -130)"><rect width="200" height="122" rx="10" fill="#2b2e36"/><rect x="9" y="9" width="182" height="100" rx="5" fill="#ffd9a8"/></g><g transform="translate(420 -130)"><rect width="200" height="122" rx="10" fill="#2b2e36"/><rect x="9" y="9" width="182" height="100" rx="5" fill="#bfe3cf"/></g></g>`;
    });
    g += `<rect width="${W}" height="${H}" fill="url(#l-${uid})"/>`;
    return `<svg class="cx-scene" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${g}</svg>`;
  }

  global.Codex = { CAST, POSES, FACES, person, scene, MOODS: Object.keys(POSES), SCENE_KEYS: Object.keys(SCENES) };
})(window);
