# Priya — design lead

Paste-ready. Two steps: anchor, then sheet.

**Attach Maya's approved sheet as a reference to both steps** — for drawing style, not for
likeness.

Three specific risks for Priya, all of them things that have already gone wrong once:

- **Her glasses are pushed up on her head, not over her eyes.** This is the hardest
  accessory instruction in the roster because the model's default is glasses on the face.
  The description leads with it, and the sheet prompt restates it as a per-figure rule.
- **No bindi.** Maya's sheet came back with one nobody asked for. Same trap, same
  character background, so it is refused by name here from the start.
- **She is short.** Height is the one thing that must differ from the other three, and
  compositing is the only way to confirm it. Sam is tall, Priya is short, Maya and Dev are
  average.

---

## Step 1 — the anchor (`neutral`, alone)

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

A woman in her fifties, South Asian, deep-brown skin, with chunky
silver-rimmed glasses pushed up on top of her head, resting in her hair and
not over her eyes. Shoulder-length grey-streaked black hair worn loose.
Wearing a rust-orange linen shirt untucked over black wide-leg trousers, tan
leather loafers. Average build, short.

Expression and posture: relaxed neutral expression, arms at sides, standing
straight.

Her glasses sit on top of her head, in her hair, above her forehead. Her eyes
are fully visible and unobscured — there are no lenses in front of her face.
Nothing on her forehead — no bindi, no dot, no mark of any kind. No jewellery.

Match the drawing style, outline weight and eye level of the attached
reference image. Flat fill only — no gradient shading, no soft rendering.
She is a different person from the woman in the reference — older, shorter,
deeper skin tone, different hair, different clothing. Copy the style, not
the face.
```

## Step 2 — the seven-mood sheet

Attach the approved Priya anchor **and** Maya's sheet.

```
Flat vector character illustration, full body, standing, feet fully visible.
Clean uniform 3px dark outline. Simple flat colour fill, no gradients, no
shading beyond one soft tone for form. Friendly and grounded, drawn with
warmth but not cartoonish or childlike — an adult professional, not a mascot.

Straight-on eye-level view. Characters centred, facing the viewer, arms and
hands visible and clearly resolved. Whole figures fit the frame with a small
even margin above the heads and below the feet.

Fully transparent background — empty alpha, nothing rendered behind the
figures. Do not draw a checkerboard, a grid, squares, a chequered pattern,
or any backdrop whatsoever. No shadow on the ground, no scenery, no props
beyond what is described. No text, letters, numbers, logos or brand marks
anywhere in the image.

A woman in her fifties, South Asian, deep-brown skin, with chunky
silver-rimmed glasses pushed up on top of her head, resting in her hair and
not over her eyes. Shoulder-length grey-streaked black hair worn loose.
Wearing a rust-orange linen shirt untucked over black wide-leg trousers, tan
leather loafers. Average build, short.

Generate this exact same character seven times in a single image, arranged
in one horizontal row, evenly spaced, all at identical scale and identical
eye level. It must be unmistakably the same person in all seven — same face,
same deep-brown skin tone, same grey-streaked hair, same clothing, same
proportions. Only the facial expression and pose change.

In all seven figures the glasses stay pushed up on top of the head, resting
in the hair. In no figure are the glasses over the eyes, on the nose, or held
in a hand. Every figure's eyes are fully visible. Nothing on any forehead —
no bindi, no dot, no mark.

Left to right:
1. Relaxed neutral expression, arms at sides, standing straight.
2. Open genuine smile, eyes slightly crinkled, both hands raised near the shoulders in loose delighted fists.
3. Brow lightly furrowed, eyes cast upward and to one side, one hand at the chin, the other arm folded across the waist.
4. Eyebrows raised and drawn together, mouth a tense nervous line, shoulders drawn in and hunched, both hands clasped together at chest height well below the chin, gaze angled down and away.
5. Eyes wide, eyebrows high, mouth open, both hands raised to cover the mouth, looking straight ahead.
6. Chin lifted, confident closed-mouth smile, hands on hips, elbows out, posture straight.
7. Brows drawn down hard, eyes narrowed, mouth a tight scowl, one hand clenched in a fist at chest height, the other pressed palm-flat against the temple.

Figures 4 and 5 must be distinguishable by silhouette alone, with the faces
ignored: in 4 the hands are clasped low at the chest and the head is angled
down; in 5 the hands are up covering the mouth and the head is level. Do not
draw figure 4 with its hands near its face.

All seven figures must stand at the same height, with the tops of the heads
level and the feet level. No gradient shading and no soft rendering on any
figure — flat fill only, matching the outline weight across all seven.
```

Then cut into seven PNGs and dark-background test each one. Extra checks for Priya:
figures 3, 5 and 7 all bring a hand toward the head, which is where the glasses will try to
migrate onto the face. Confirm all three.

---

## The roster check — do this once all four are cut

Composite `neutral` for Maya, Sam, Dev and Priya side by side on one canvas, standing on a
common baseline. You are looking for:

| | Expected |
|---|---|
| Sam | Clearly tallest |
| Priya | Clearly shortest |
| Maya, Dev | Between the two, roughly matched |
| All four | Same outline weight, same flat-fill treatment, same eye-level camera |

If they all come out the same height, the "tall" and "short" clauses were ignored — fix by
regenerating the outliers with an explicit reference to an approved character at the
correct relative scale. This is the last check before anything goes into Storage and
`04-seed-cast.sql`, because relative height is invisible one image at a time and obvious
the moment two characters share a frame.
