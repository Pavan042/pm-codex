/* The illustrated cast: swaps the code-drawn people and scenes for the generated
   artwork in gen/cut/ and gen/scenes/, keeping the same Codex.person / Codex.scene
   calls, so every page built on the vector cast works unchanged. */
(function (global) {
  const C = global.Codex || {};
  const base = "gen/";
  C.person = (name, mood = "neutral") =>
    `<img class="cx-person cx-img cx-${name} cx-${mood}" src="${base}cut/cast/${name}/${mood}.png" alt="${name[0].toUpperCase() + name.slice(1)}, ${mood}" draggable="false" onerror="this.onerror=null;this.src='${base}cut/cast/${name}/neutral.png'">`;
  C.scene = (key) => `<img class="cx-scene cx-img" src="${base}scenes/${key}.png" alt="" draggable="false">`;
  global.Codex = C;
})(window);
