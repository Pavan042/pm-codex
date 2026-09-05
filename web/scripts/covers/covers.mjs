/**
 * One drawing per lesson, keyed by the slug in web/src/lib/images/prompt-cover.ts.
 *
 * Each entry answers one question: what single picture shows the mistake this
 * lesson is about? The prose subjects in prompt-cover.ts are the brief, and they
 * survive as the brief — this file is what the brief turned into once it became
 * clear no local model could execute it (see art.mjs for that history).
 *
 * READ THE COMMENT ABOVE EACH ONE. The drawing is arithmetic; the comment is why
 * it is that arithmetic. `bars(w, h, [.9, .2, .15], 0)` is unreadable on its own
 * and obvious once you know it is one loud complaint against two quiet ones.
 *
 * The accent colour appears ONCE per cover, on the thing the lesson is about.
 * That is the whole visual grammar of the set: find the orange, and you have
 * found the point.
 */
import {
  C, GREY, GREY_D, S, S2,
  g, rect, line, circle, path,
  screen, bars, chart, chair, cardShape, balance, door,
} from './art.mjs';

/** Rows of chairs, receding. Used by two lessons about who is not in the room. */
const chairRows = (rows, perRow, x0, y0, gapX, gapY, shrink) =>
  Array.from({ length: rows }, (_, r) =>
    Array.from({ length: perRow }, (_, c) =>
      chair(x0 + c * gapX * (1 - r * shrink) + r * 14, y0 - r * gapY, 1 - r * shrink, r === 0 ? GREY : GREY_D),
    ).join(''),
  ).reverse().join('');

export const COVERS = {
  // ─────────────────────────────────────────────────────── Seeing Reality

  // Survivorship. A tidy little chart, and behind it far more empty chairs than
  // it has bars — the people who could have answered and had already gone. The
  // chart is deliberately small and neat: the error looks like good data.
  'the-users-who-arent-there': () =>
    chairRows(3, 7, 60, 330, 100, 62, 0.14) +
    screen(268, 96, 232, 132, bars(212, 112, [0.55, 0.8, 0.45], -1)) +
    // The one bar that is missing entirely, marked where it would have stood.
    g(path('M 470 208 L 470 118', 'none', C.accent, S) +
      path('M 458 130 L 470 116 L 482 130', 'none', C.accent, S), ''),

  // Leading questions. Six identical notepads, six identical ticks — the answer
  // was in the question, so every interview returned the same mark.
  'you-asked-until-you-heard-yes': () =>
    Array.from({ length: 6 }, (_, i) => {
      const x = 64 + i * 110;
      return rect(x, 170, 84, 104, C.panel, C.ink, S, 4) +
        path(`M ${x + 26} 220 l 14 16 l 26 -34`, 'none', i === 5 ? C.accent : C.dim, S);
    }).join(''),

  // Correlation without cause. Two plants of exactly the same height; only one
  // was watered. The watering can is the accent because it is the thing wrongly
  // credited.
  'the-feature-that-caused-nothing': () => {
    const plant = (x) =>
      path(`M ${x} 300 L ${x} 210`, 'none', C.ink, S) +
      path(`M ${x} 244 q -34 -22 -46 -56 q 34 4 46 40`, GREY, C.ink, S2) +
      path(`M ${x} 232 q 34 -22 46 -56 q -34 4 -46 40`, GREY, C.ink, S2) +
      path(`M ${x - 34} 300 h 68 l -8 46 h -52 z`, GREY_D, C.ink, S);
    return line(60, 348, 708, 348, C.edge, S) + plant(250) + plant(518) +
      g(path('M 0 0 h 54 v 30 h -54 z', C.accent, C.ink, S) +
        path('M 54 8 l 30 -16 l 6 8 l -26 16', C.accent, C.ink, S2),
        'translate(120 300)');
  },

  // Base rates. Three loud complaints, and beneath them the hundreds who said
  // nothing. The three are drawn at full weight and are still the smaller part
  // of the picture, which is the entire lesson.
  'three-angry-emails': () =>
    screen(154, 60, 460, 300,
      Array.from({ length: 3 }, (_, i) => rect(0, i * 22, 440, 14, C.accent, C.ink, S2, 2)).join('') +
      Array.from({ length: 15 }, (_, i) =>
        rect(0, 72 + i * 13, 440, 8, GREY, C.edge, 1, 2)).join('')),

  // ──────────────────────────────────────────────────── Why Humans Change

  // Switching cost. The old machine is wired into everything; the new one is
  // faster and unplugged. The coiled unused cable is the accent.
  'the-faster-tool-nobody-switched-to': () =>
    line(40, 330, 728, 330, C.edge, S) +
    rect(110, 190, 150, 140, GREY, C.ink, S, 5) +
    [0, 1, 2].map((i) => path(`M 110 ${215 + i * 40} q -60 ${10 + i * 14} -66 ${70 + i * 20}`, 'none', C.dim, S2)).join('') +
    rect(470, 200, 130, 130, C.panel, C.ink, S, 5) +
    path('M 600 300 q 46 6 46 -22 q 0 -24 -24 -24 q -22 0 -22 20', 'none', C.accent, S),

  // Retention decay. Nine good days, then the long flat tail that is the real
  // story. The tail is the accent: it is the part nobody looked at.
  'everyone-loved-it-for-nine-days': () =>
    screen(120, 70, 528, 292,
      chart(500, 264, [[0, 0.95], [0.1, 0.5], [0.16, 0.12], [0.2, 0.1], [0.26, 0.5]], C.dim) +
      chart(500, 264, [[0.26, 0.5], [0.34, 0.82], [0.5, 0.9], [1, 0.93]], C.accent) +
      line(0, 264, 500, 264, C.edge, S2)),

  // ───────────────────────────────────────────────────── Decision Making

  // The default. The middle option is raised on a plinth and everything else is
  // set back — and the vast majority still chose none of them, which is why the
  // accent is the empty space, not a card.
  'eighty-nine-percent-chose-nothing': () =>
    line(60, 330, 708, 330, C.edge, S) +
    cardShape(120, 190, 110, 140, GREY_D) +
    cardShape(680 - 110, 190, 110, 140, GREY_D) +
    cardShape(320, 130, 130, 200, C.panel) +
    rect(310, 330, 150, 16, GREY, C.ink, S2, 3) +
    circle(384, 96, 16, 'none', C.accent, S) + line(374, 96, 394, 96, C.accent, S),

  // Choice overload. Seven identical cards, indistinguishable, running past both
  // edges of the frame. Nothing is accented because nothing stands out — that is
  // the point, and it is the only cover in the set with no accent at all.
  'seven-ways-to-say-no': () =>
    Array.from({ length: 8 }, (_, i) => cardShape(-30 + i * 106, 140, 84, 170, GREY)).join(''),

  // ─────────────────────────────────────────────────────────────── Trust

  // The promise against the tail. A progress bar barely started, and a queue of
  // waiting work running off the frame.
  'it-says-two-minutes': () =>
    screen(90, 96, 300, 150,
      rect(0, 52, 280, 26, C.panel, C.ink, S2, 13) +
      rect(0, 52, 46, 26, C.accent, C.ink, S2, 13)) +
    Array.from({ length: 7 }, (_, i) =>
      rect(440 + i * 48, 250 - i * 4, 40, 40 + i * 4, i === 0 ? GREY : GREY_D, C.ink, S2, 3)).join('') +
    line(420, 300, 768, 300, C.edge, S),

  // Recurrence. Three patches over one crack, and the crack runs straight
  // through all three and out the other side. The surviving crack is the accent.
  'the-third-apology': () =>
    [180, 340, 500].map((x) => rect(x, 150, 96, 130, GREY, C.ink, S2, 4)).join('') +
    path('M 80 300 L 220 240 L 300 260 L 400 190 L 520 210 L 700 140', 'none', C.accent, S),

  // ─────────────────────────────────────────────────── Jobs & Progress

  // The same rows, re-cut. One heap on the left, the identical blocks sorted on
  // the right. Same count both sides — 12 — which is what makes it a re-cut
  // rather than a filter.
  'same-rows-different-question': () => {
    const heap = [[70, 250], [110, 262], [150, 248], [92, 216], [134, 214], [174, 226],
                  [112, 184], [154, 190], [76, 288], [134, 290], [176, 268], [96, 172]];
    const sorted = [];
    for (let col = 0; col < 4; col++) {
      for (let r = 0; r < 3; r++) sorted.push([470 + col * 62, 290 - r * 40]);
    }
    return heap.map(([x, y]) => rect(x, y, 34, 34, GREY, C.ink, S2, 3)).join('') +
      sorted.map(([x, y], i) => rect(x, y, 34, 34, i < 3 ? C.accent : GREY_D, C.ink, S2, 3)).join('') +
      line(360, 120, 360, 330, C.edge, S2);
  },

  // Non-consumption. The competitor is paper, and the laptop is shut. The ruled
  // ledger is the accent because it is the thing nobody counted as a rival.
  'the-competitor-with-no-website': () =>
    line(40, 336, 728, 336, C.edge, S) +
    g(rect(0, 0, 300, 190, C.panel, C.accent, S, 4) +
      Array.from({ length: 6 }, (_, i) => line(16, 28 + i * 26, 284, 28 + i * 26, C.edge, S2)).join('') +
      line(150, 10, 150, 180, C.edge, S2), 'translate(90 146)') +
    g(rect(0, 0, 210, 14, GREY_D, C.ink, S, 3) + rect(14, -100, 182, 100, GREY, C.ink, S, 4),
      'translate(462 322)'),

  // ───────────────────────────────────────────────────────── Attention

  // The attention budget. A helpful tip, sitting squarely on top of the button
  // it was meant to help you find.
  'the-tip-that-worked-and-cost-us': () =>
    screen(140, 80, 488, 272,
      rect(80, 150, 300, 62, GREY_D, C.ink, S, 8) +
      rect(40, 96, 300, 96, C.accent, C.ink, S, 8) +
      path('M 150 192 l 22 26 l 22 -26', C.accent, C.ink, S)),

  // Engagement against value. Same start, same end; one path is short and one
  // wanders. More time on the wandering path is not more value.
  'forty-percent-more-time': () =>
    circle(96, 216, 12, C.ink, C.ink, S) + circle(672, 216, 12, C.ink, C.ink, S) +
    path('M 108 216 L 660 216', 'none', C.edge, S) +
    path('M 108 216 C 190 90, 250 340, 330 150 S 450 330, 520 130 S 620 300, 660 216',
      'none', C.accent, S),

  // ────────────────────────────────────────────────────────── Identity

  // The cost is being seen. One toggle, on a display the whole room can read,
  // facing a ring of empty desks. Nobody will touch it.
  'nobody-turns-on-beginner-mode': () =>
    screen(232, 60, 304, 168,
      rect(76, 56, 132, 62, GREY, C.ink, S, 31) +
      circle(110, 87, 24, C.panel, C.ink, S)) +
    Array.from({ length: 5 }, (_, i) =>
      rect(60 + i * 140, 330, 108, 22, i === 2 ? C.accent : GREY_D, C.ink, S2, 4)).join(''),

  // Dilution. Two strong things mixed give one weak thing — the middle vessel is
  // the tier that would have worked, and no longer does.
  'the-tier-that-would-work': () => {
    const jug = (x, fillH, fill) =>
      rect(x, 300 - fillH, 96, fillH, fill, 'none', 0) +
      path(`M ${x} 160 v 140 h 96 v -140`, 'none', C.ink, S) +
      path(`M ${x + 96} 190 q 26 20 0 44`, 'none', C.ink, S2);
    return line(50, 302, 718, 302, C.edge, S) +
      jug(110, 118, C.accent) + jug(336, 118, '#efe7d8') + jug(562, 62, '#e8c9b8');
  },

  // ───────────────────────────────────────────────────────────── Value

  // The wrong denominator. Three dense blocks outweigh a tall pile of light
  // ones — the picture has to contradict the intuition, so the small pan wins.
  'six-weeks-for-three-accounts': () =>
    balance(384, 120, 11,
      [0, 1, 2].map((i) => rect(-16 + (i % 2) * 22, -22 - Math.floor(i / 2) * 22, 20, 20, C.accent, C.ink, S2, 2)).join(''),
      Array.from({ length: 10 }, (_, i) =>
        rect(-28 + (i % 4) * 16, -18 - Math.floor(i / 4) * 16, 14, 14, GREY, C.ink, 1.5, 2)).join('')),

  // Reference points. The same tag means nothing alone and something beside a
  // thing it can be judged against.
  'forty-nine-compared-to-what': () => {
    const tag = (x, fill) =>
      path(`M ${x} 150 l 58 0 l 26 34 l -26 34 l -58 0 z`, fill, C.ink, S) +
      circle(x + 62, 184, 5, C.ground, C.ink, S2);
    return line(60, 108, 708, 108, C.ink, S2) +
      line(150, 108, 150, 150, C.dim, S2) + tag(120, GREY) +
      line(540, 108, 540, 150, C.dim, S2) + tag(510, C.accent) +
      rect(590, 150, 120, 190, GREY_D, C.ink, S, 4);
  },

  // ───────────────────────────────────────────────────────── Systems

  // Displacement. The bucket is under the pipe that stopped leaking, and the one
  // still leaking has nothing under it.
  'the-tickets-that-moved': () =>
    rect(40, 70, 688, 26, GREY_D, C.ink, S, 4) +
    line(200, 96, 200, 130, C.dim, S2) + line(540, 96, 540, 130, C.dim, S2) +
    path('M 160 250 l 14 84 h 52 l 14 -84 z', GREY, C.ink, S) +
    path('M 540 130 q 6 60 0 130', 'none', C.accent, S) +
    path('M 440 348 q 100 -26 200 0 q -100 22 -200 0', C.accent, 'none', 0),

  // Feedback delay. The correction is applied late every time, so the path
  // crosses the line it was aiming at again and again without settling.
  'three-ships-behind': () =>
    line(50, 216, 718, 216, C.edge, S) +
    path('M 60 216 C 150 60, 210 380, 300 120 S 430 340, 510 150 S 640 300, 710 216',
      'none', C.accent, S) +
    [[300, 120], [510, 150]].map(([x, y]) => circle(x, y, 7, C.ground, C.accent, S2)).join(''),

  // Goodhart. The counted stack grows and the same folders leave through the
  // revolving door, so the number rises while nothing accumulates.
  'nobody-cheated': () =>
    line(40, 344, 728, 344, C.edge, S) +
    Array.from({ length: 7 }, (_, i) =>
      rect(110, 320 - i * 26, 170, 24, GREY, C.ink, S2, 3)).join('') +
    circle(560, 236, 104, 'none', C.edge, S) +
    line(560, 132, 560, 340, C.dim, S2) + line(456, 236, 664, 236, C.dim, S2) +
    [0, 1, 2].map((i) => rect(600 + i * 34, 300 + i * 12, 44, 18, C.accent, C.ink, S2, 3)).join(''),

  // Conway's law, and the most literal cover in the set: three teams, three
  // date pickers. This is also the ONE cover SD 1.5 drew correctly, which is
  // exactly why it is the simplest idea here.
  'three-date-pickers': () =>
    line(40, 344, 728, 344, C.edge, S) +
    door(96, 110, 150, 234, 'lever') +
    door(308, 110, 150, 234, 'knob') +
    door(520, 110, 150, 234, 'bar'),

  // ─────────────────────────────────────────────────────── Synthesis

  // Competing hypotheses. Three explanations meet at one event and only one is
  // taut — the others are slack, which is what discriminating evidence looks
  // like.
  'three-stories-one-month': () =>
    path('M 60 90 Q 220 150 370 210', 'none', C.dim, S) +
    path('M 60 350 Q 230 300 370 216', 'none', C.dim, S) +
    path('M 710 220 L 400 216', 'none', C.accent, S) +
    circle(384, 214, 16, C.ground, C.ink, S),

  // Cost of delay. The analysis stack keeps growing and the window keeps
  // closing; the candle is the accent because it is the half nobody tracked.
  'one-more-cut-of-the-data': () =>
    line(40, 340, 728, 340, C.edge, S) +
    Array.from({ length: 9 }, (_, i) =>
      rect(120, 316 - i * 26, 200, 24, GREY, C.ink, S2, 2)).join('') +
    rect(520, 250, 56, 90, C.accent, C.ink, S, 4) +
    path('M 548 250 q -12 -22 0 -38 q 12 16 0 38', C.warm, C.ink, S2) +
    path('M 500 340 q 48 -16 96 0', 'none', C.dim, S2),

  // ──────────────────────────────────────────────────────── Capstone

  // Conflicting instruments. Four dials, four directions, no way to average
  // them into a decision.
  'everything-at-once': () =>
    [[204, 150], [420, 150], [204, 300], [420, 300]].map(([cx, cy], i) => {
      const a = [-50, 145, 210, 40][i];
      const rad = (a * Math.PI) / 180;
      return circle(cx, cy, 62, C.panel) +
        line(cx, cy, cx + Math.cos(rad) * 44, cy + Math.sin(rad) * 44, i === 3 ? C.accent : C.ink, S) +
        circle(cx, cy, 6, C.ink, C.ink, S2);
    }).join(''),

  // Outcome bias. The dart is dead centre and the path it took was nothing
  // anyone would repeat. The wandering path is the accent, not the bullseye.
  'right-for-the-wrong-reason': () =>
    circle(560, 200, 104, C.panel) + circle(560, 200, 66, C.ground) + circle(560, 200, 28, GREY) +
    path('M 60 360 C 180 110, 250 380, 330 180 S 430 60, 470 250 S 520 150, 556 198',
      'none', C.accent, S) +
    circle(560, 200, 9, C.accent, C.ink, S2),
};
