# Redesign v5: build brief

The approved direction is `design/redesign/v5.html`: dark, warm, growth.design-level polish,
the illustrated cast (Maya, Priya, Sam, Dev), a full-screen lesson player. This file is the
checklist every page is built against. Three lenses, each with rules that change code.

## Designer

- One visual system everywhere: Geist / Geist Mono, near-black warm ground, one yellow CTA
  colour, one colour per topic. No page keeps the old paper/coral look.
- The art carries the brand. Cast and scenes come from one generated set (`web/public/art`),
  so every frame looks like the same book.
- Hierarchy by size and weight, not boxes. Tiles are the only cards; everything else is space.
- Motion only where it means something: the meter moving, a character speaking, a tile
  lifting under the pointer. Everything respects `prefers-reduced-motion`.
- Mobile is the primary canvas: the player is designed portrait-first, then widened.

## Learning psychologist

- **Predict before you're told.** The decision stays a commit-then-reveal step. No answer
  is shown until the reader chooses; the choice is what makes the principle stick
  (generation effect).
- **Feedback explains, never shames.** Right and wrong both get the reasoning. A wrong call
  costs little (-4 vs +8) and says what the evidence actually showed.
- **One idea per frame.** Text stays short and in the scene (bubbles, captions), large enough
  to read without effort. Principles and frameworks arrive as a calm side sheet, not a wall.
- **Competence is visible.** Progress bar and the Judgment meter show movement, and the
  completion screen names what was learned (the principle) so it can be recalled later.
- **Autonomy and relatedness.** Readers pick any lesson, move back and forward freely, and
  meet the same four people every time.
- **No manipulation.** No streak guilt, no fake urgency, no locked content, no nagging.

## Product manager

- **North star: lessons completed.** The funnel is landing → lesson start → decision →
  complete → next lesson. Every page makes the next step in that funnel obvious.
- **Nothing that works today is lost:** URLs and redirects, canonical tags, JSON-LD, sitemap,
  RSS, OG images, the 404 behaviour, filter query strings (`?arc=`, `?volume=`), the 11
  analytics events, saved progress, the transcript for search engines, keyboard support.
- **Performance is a feature:** WebP art served from the app, hero art prioritised, no new
  heavy dependencies. The homepage stays statically rendered.
- **Ship in slices** that can each be checked in the browser: art, then home, then catalogue,
  then the player, then 404s.
