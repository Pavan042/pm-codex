# Maya — CLOSED, all seven approved

**All seven moods are approved and the cast is complete.** This file is kept as the record of
what was fixed and why, and because the prompts below are the working templates for any future
Maya regeneration.

| Mood | Figure height | State |
|---|---|---|
| `neutral` | 594px | Approved — regenerated: bindi removed, flat fill restored, rescaled from 674px |
| `happy` | 594px | Approved |
| `think` | 593px | Approved |
| `worried` | 594px | **Approved as-is** — see the note below |
| `shock` | 594px | Approved |
| `proud` | 594px | Approved |
| `frustrated` | 594px | Approved — rescaled from 674px |

`sad` correctly discarded. Seven files, no orphan.

Maya ended up the most internally consistent character in the roster: head-top spread 1px,
foot spread 0px, height spread 1px.

## The `worried` / `shock` overlap — accepted, not fixed

`worried` still uses the original hands-at-the-face pose, so it remains close to `shock`.
**Judged not a blocker and consciously accepted.** The respec below was written and not used.

Worth knowing what was traded away: at final render size beside a scene photograph, the two
may be hard to tell apart, so a lesson that needs a clear beat between *anxious* and
*the consequence lands* has less contrast to work with than the mood set implies. If that turns
out to matter once real lessons are authored, prompt A is ready and it is a single-image fix —
nothing else depends on it.

The lesson is still worth carrying to any future character: **moods must differ by silhouette,
not by expression.** That is why `frustrated` works and why this pair does not.

## The scale target — this is the number that matters

Maya's five approved cutouts all sit at **exactly** the same place on the 1408×768 canvas:

| | Value |
|---|---|
| Top of head | y = **104** |
| Soles of feet | y = **697** |
| Figure height | **594px** |

Both regenerations must land there. `neutral` is currently 674px with the head at y=56 —
that is why it stands 80px taller than every other mood, and why it would jump in height
between two adjacent frames of the same story.

Easiest route: generate at whatever scale the model gives you, then **rescale in an editor**
to a 594px figure height positioned with the head at y=104. That is exactly what fixed
`frustrated`, and it worked — do the same rather than fighting the prompt for pixel-exact
output.

## Reference image

**Attach `maya/frustrated.png`.** It is now the best reference she has: correct style,
correct scale, correct proportions. Do not use the current `neutral` — it is the image being
replaced and it is the off-style one. `think` or `proud` also work.

Both prompts restate the style prefix and description in full. Never shorten this — "the same
character as before" is the phrasing that produced a different person with blue eyes on the
first cast run.

---

## Prompt A — `worried`

The current version has both hands up at the face, which makes it indistinguishable from
`shock` once scaled down beside a scene photograph. The fix is a different silhouette, not a
different expression.

```
Flat vector character illustration, full body, standing, feet fully visible.
Clean uniform 3px dark outline. Simple flat colour fill, no gradients, no
shading beyond one soft tone for form. Friendly and grounded, drawn with
warmth but not cartoonish or childlike — an adult professional, not a mascot.

Straight-on eye-level view. Character centred, facing the viewer, arms and
hands visible and clearly resolved. Whole figure fits the frame with a small
even margin above the head and below the feet.

Fully transparent background — empty alpha, nothing rendered behind the
figure. Do not draw a checkerboard, a grid, squares, a chequered pattern,
or any backdrop whatsoever. No shadow on the ground, no scenery, no props
beyond what is described. No text, letters, numbers, logos or brand marks
anywhere in the image.

A woman in her early thirties, South Asian, medium-brown skin. Round
tortoiseshell glasses. Black hair falling loose and wavy over one shoulder.
Wearing a deep teal crew-neck jumper with sleeves pushed to the forearms,
dark grey straight-leg trousers, white trainers. Slim build, average height.
No jewellery except small gold studs — no bindi, no necklace, no rings, no
bracelets.

Expression and posture: eyebrows raised and drawn together, mouth a tense
nervous line, shoulders drawn in and hunched. Both hands clasped together at
chest height, well below the chin. Gaze angled down and away from the viewer.

Her hands must stay at chest level. Do not raise them to her face, her mouth
or her chin. Do not have her cover her mouth. Her head is tilted downward,
not level. She reads as anxious and inward, not startled.

Match the drawing style, outline weight, height, scale and eye level of the
attached reference image exactly. Flat fill only — no gradient shading, no
soft rendering.
```

## Prompt B — `neutral`

```
Flat vector character illustration, full body, standing, feet fully visible.
Clean uniform 3px dark outline. Simple flat colour fill, no gradients, no
shading beyond one soft tone for form. Friendly and grounded, drawn with
warmth but not cartoonish or childlike — an adult professional, not a mascot.

Straight-on eye-level view. Character centred, facing the viewer, arms and
hands visible and clearly resolved. Whole figure fits the frame with a small
even margin above the head and below the feet.

Fully transparent background — empty alpha, nothing rendered behind the
figure. Do not draw a checkerboard, a grid, squares, a chequered pattern,
or any backdrop whatsoever. No shadow on the ground, no scenery, no props
beyond what is described. No text, letters, numbers, logos or brand marks
anywhere in the image.

A woman in her early thirties, South Asian, medium-brown skin. Round
tortoiseshell glasses. Black hair falling loose and wavy over one shoulder.
Wearing a deep teal crew-neck jumper with sleeves pushed to the forearms,
dark grey straight-leg trousers, white trainers. Slim build, average height.
No jewellery except small gold studs — no bindi, no necklace, no rings, no
bracelets.

Expression and posture: relaxed neutral expression, arms at sides, standing
straight.

Nothing on her forehead — no bindi, no dot, no mark of any kind. Flat colour
fill only: no gradient, no soft shading, no airbrushed rendering on the
jumper, the trousers or the skin. Outline weight uniform and matching the
attached reference.

Match the drawing style, outline weight, height, scale and eye level of the
attached reference image exactly. She must be the same height as the
reference figure — not taller.
```

---

## Verify before uploading

Run the two inspectors in `tools/` against `assets/cutouts/`:

1. **Alpha** — must report `REAL ALPHA`, corners `[0,0,0,0]`.
2. **Bounding box** — Maya's `top spread`, `foot spread` and `height spread` must all drop
   to single digits. They are currently 49 / 32 / 81, driven entirely by `neutral`.
3. **The pair test** — new `worried` beside approved `shock`, both shrunk to final render
   size. Distinguishable at that size, or it has not worked. Full resolution proves nothing;
   that is where the first pair looked fine.
