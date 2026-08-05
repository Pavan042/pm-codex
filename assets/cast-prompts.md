# Cast Generation — Starter Roster

Working prompts for the four characters in the initial cast. See [M7](../spec/M7-image-pipeline.md) for the pipeline this feeds.

**What we were testing:** whether Gemini can draw the same person twice. Everything downstream assumes it can.

## ✅ COMPLETE — all 4 characters × 7 moods approved, 2026-08-04

**28 of 28 cutouts approved.** The method worked. Every character reads as one person across all seven moods, and the whole roster shares a recognisable world.

Verified by measurement, not by eye — `tools/png_alpha.py` and `tools/png_bbox.py`:

| Check | Result |
|---|---|
| Real alpha | **28/28.** Corners `[0,0,0,0]`, 92–94% fully transparent, no checkerboard anywhere |
| Format | All `1408x768`, 8-bit RGBA |
| Scale consistency (head/foot/height spread) | maya `1/0/1` · priya `5/0/5` · sam `6/0/6` · dev `8/12/20` |
| Roster height | sam 631.7px (tall) · dev 607.0 · priya 602.7 · maya 593.9 |

Three prompt bugs were found and fixed along the way, all recorded in this file: a bindi nobody asked for, gradient shading the prefix forbids, and two figures 80px taller than their siblings. **None were failures of the method** — every one was a prompt defect this file had anticipated in some form, which is why the warning sections below are worth rereading before any future character.

### Two things consciously accepted rather than fixed

- **`worried` and `shock` overlap on Maya.** Judged not a blocker. See `prompts/00-maya-fixes.md` for what was traded away and the ready-made fix if it ever matters.
- **Maya's style differs from the other three** — heavier outline, flatter fill, rounder face; Sam, Dev and Priya are finer-lined and more realistically rendered. Visible in a two-character frame. Accepted over restyling seven or twenty-one images. Judge it properly once a cutout sits on a real scene photograph.

### Also learned, and worth carrying forward

**Moods must differ by silhouette, not by expression.** `frustrated` succeeded on the first attempt because a clenched fist plus a palm at the temple is a shape nothing else shares. `worried` and `shock` overlap because both are wide-eyed with hands at the face, and at cutout size that is the same picture. Design the next mood as a shape first.

---

## The locked style prefix

**This block is identical in every single generation. Never edit it per-character or per-mood.** It is what makes the cast look like one cast.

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
```

**Why each rule is there** — worth understanding before anyone "improves" it:

| Rule | If you break it |
|---|---|
| Full body, feet visible | Cutouts anchor to the stage floor (M5 R1.6). A cropped figure floats. |
| Straight-on, eye-level | Mixed camera angles make a two-character frame look like a collage. |
| Even margin above and below | Guarantees consistent head height, so characters stand at the same scale beside each other. |
| Transparent, no ground shadow | The renderer composites over a photograph. A baked shadow lands on the wrong surface. |
| Explicitly no checkerboard | See the warning below. This one has already cost a full regeneration round. |
| No text | Image models render text badly, and text in an image is untranslatable and unreadable to a screen reader. |

---

## The four characters

Each description is deliberately over-specified. Vague descriptions are the main cause of drift — the model fills gaps differently every time, so leave it no gaps. **Clothing is the strongest consistency anchor**, which is why each character wears one fixed outfit.

### 1 · Maya — protagonist

```
A woman in her early thirties, South Asian, medium-brown skin. Round
tortoiseshell glasses. Black hair, worn either pulled back into a short low
ponytail or falling loose and wavy over one shoulder. Wearing a deep teal
crew-neck jumper with sleeves pushed to the forearms, dark grey straight-leg
trousers, white trainers. Slim build, average height. No jewellery except
small gold studs — no bindi, no necklace, no rings, no bracelets.
```

**Maya's hair is the one deliberate exception to the fixed-outfit rule.** Her approved sheet came back with both treatments and both were kept, so the description permits either rather than contradicting the artwork. Everything else about her is fixed — do not extend this latitude to the outfit, and do not extend it to Sam, Dev or Priya at all.

The explicit *no bindi* is there because one image came back wearing one. The style prefix already forbids unrequested props, but a plausible cultural accessory slips past a general ban in a way a spaceship would not. **Accessories that read as fixed personal markers have to be named and refused by name** — the same reason Dev's headphones and Priya's pushed-up glasses are specified down to where they sit.

### 2 · Sam — commercial counterpart

```
A man in his forties, white, fair skin, close-cropped sandy blond hair,
clean-shaven. Wearing a light blue button-down shirt with the top button
open and sleeves rolled to the elbow, navy chinos, brown leather brogues.
Broad build, tall. A dark watch on the left wrist.
```

### 3 · Dev — engineer

```
A man in his late twenties, East Asian, light skin, straight black hair
falling slightly over the forehead. Wearing a plain charcoal hoodie over a
white t-shirt, black jeans, black trainers. Lean build, average height.
Black over-ear headphones resting around the neck, never on the ears.
```

### 4 · Priya — design lead

```
A woman in her fifties, South Asian, deep-brown skin, shoulder-length
grey-streaked black hair worn loose. Wearing a rust-orange linen shirt
untucked over black wide-leg trousers, tan leather loafers. Average build,
short. Chunky silver-rimmed glasses pushed up on her head, not over her eyes.
```

---

## The seven moods

These match `cast_poses.mood` in the schema exactly. Do not invent an eighth — the CHECK constraint will reject it.

| Mood | Expression and posture clause |
|---|---|
| `neutral` | Relaxed neutral expression, arms at sides, standing straight. |
| `happy` | Open genuine smile, eyes slightly crinkled, both hands raised near the shoulders in loose delighted fists. |
| `think` | Brow lightly furrowed, eyes cast upward and to one side, one hand at the chin, the other arm folded across the waist. |
| `worried` | Eyebrows raised and drawn together, mouth a tense nervous line, shoulders drawn in and hunched. Both hands clasped together at chest height, well below the chin. Gaze angled down and away from the viewer. |
| `shock` | Eyes wide, eyebrows high, mouth open, both hands raised to cover the mouth. |
| `proud` | Chin lifted, confident closed-mouth smile, hands on hips, elbows out, posture straight. |
| `frustrated` | Brows drawn down hard, eyes narrowed, mouth a tight scowl. One hand clenched in a fist at chest height, the other pressed palm-flat against the temple. Posture tense. |

**`worried` vs `shock` is the pair that collapses.** This is not a prediction — it happened on Maya's first sheet, and it is why the `worried` clause above no longer puts the hands near the face.

Both moods are wide-eyed and open-mouthed, so if both also raise the hands to the face, the only thing separating them is a few degrees of eyebrow and whether the fingertips touch the lips. That difference vanishes the moment the cutout is scaled down to sit beside a scene photograph, which is the only size that matters.

**Separate them by silhouette, never by expression alone:**

| | Hands | Gaze | Shoulders |
|---|---|---|---|
| `worried` | Clasped at **chest** height | Down and away | Drawn in, hunched |
| `shock` | Raised to **cover the mouth** | Straight at the viewer | Square, lifted |

Judge the pair at final render size before approving either. An earlier version of this file warned that `worried` and `frustrated` were the risky pair — they are not. `frustrated` came back cleanly distinct on the first attempt, because a clenched fist and a palm against the temple is a shape nothing else in the set shares. That is the model to copy: **give every mood a distinct shape, not a distinct face.**

`sad` was generated during the cast test and deliberately dropped — it rarely fits a workplace curriculum, and `worried` covers most of what it would be used for.

---

## ⚠️ Never describe the checkerboard

A checkerboard is how an image editor **draws** transparency on screen. It is not in the image. There are no pixels there at all — that is the entire point.

The first cast run ended its prompts with *"centered on the same transparent checkerboard grid."* The model did as it was told and **painted a checkerboard**, producing an opaque image that only looks transparent. Composited over an office photograph, that is a grey-and-white chequered rectangle sitting behind Maya.

**Banned phrases — none of these mean transparency to an image model:**

| Never write | Because |
|---|---|
| "transparent checkerboard grid" | Describes the viewer's UI, not the image |
| "the same background as the reference" | If the reference showed a checkerboard, it copies the checkerboard |
| "alpha channel pattern" | There is no such pattern |
| "chequered / grid / squares" in any form | It will draw them |

**Write instead:** *fully transparent background — empty alpha, nothing rendered behind the figure. Do not draw a checkerboard, a grid, squares, or any backdrop whatsoever.* Positive instruction plus explicit negative, which is what the locked prefix above now does.

### If true alpha still won't come out

Some models simply return an opaque canvas whatever you ask. The fix is counter-intuitive: stop asking for transparency and **ask for a flat solid colour**, then remove it afterwards.

Replace the background line with:

```
Solid flat magenta background, hex #FF00FF, filling the entire frame evenly.
No gradient, no texture, no pattern, no shadow.
```

Magenta because it appears nowhere in the cast palette — no skin tone, garment or accessory is near it, so keying it out cannot eat part of the character. Flat vector art with hard outlines keys very cleanly. Any background-removal tool, or Photoshop's Select Colour Range, handles it in seconds.

Models are far more reliable at "paint this exact colour" than at "paint nothing."

---

## ⚠️ The other rule that broke, and why

The first cast test produced eight images. Six were unmistakably the same person. Two were a completely different character — curly hair instead of the tied-back style the description specified at the time, **blue eyes**, lighter skin, rectangular glasses instead of round, chibi proportions, and in one case a grey blazer and jeans instead of the teal jumper. Both also had a ground shadow the prompt had forbidden.

The difference was one phrase. The two failures said:

> ~~"the woman from the original reference, maintaining her specific features"~~

That gives the model nothing to hold. It has no pixels and no description, so it invents someone plausible.

**Restate the full character description, verbatim, in every single generation. Attach the anchor image as well. Never refer to a previous image in words alone.** Words like "the same character as before", "maintaining her appearance", or "from the reference" are not instructions — they are hopes.

The same rule applies to the style prefix: paste it in full every time, never "same style as before".

---

## How to generate — the mood-sheet method

**Do not generate seven separate images.** Seven independent calls give you seven subtly different people. Generating the moods *together in one image* forces the model to hold one identity across all of them, and it is dramatically more reliable.

### Step 1 — the anchor

Generate Maya, `neutral`, alone. Prompt = locked style prefix + Maya's description + the neutral clause.

Regenerate until you have one you're happy with. **This single image is the reference for everything that follows**, so it is worth ten attempts. Save it.

### Step 2 — the mood sheet

Attach the anchor image as a reference, then:

```
[LOCKED STYLE PREFIX]

[MAYA DESCRIPTION]

Generate this exact same character seven times in a single image, arranged
in one horizontal row, evenly spaced, all at identical scale and identical
eye level. It must be unmistakably the same person in all seven — same face,
same skin tone, same dark eyes, same hair, same glasses, same clothing, same
proportions. Only the facial expression and pose change.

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

Then cut the sheet into seven transparent PNGs.

### Step 3 — the other three

Same process per character. Maya's sheet is approved, so **attach it as an additional reference** for Sam, Dev and Priya — not so they look like Maya, but so the *drawing style* stays locked across the roster. Nano Banana Pro accepts up to 14 reference images; use them.

**The assembled prompts live in [`prompts/`](prompts/)** — anchor and sheet, per character, with the style prefix and description already pasted in full so there is nothing to stitch together at generation time:

| File | Covers |
|---|---|
| [`00-maya-fixes.md`](prompts/00-maya-fixes.md) | Maya's two single-mood regenerations (`worried`, `neutral`), plus what to do with `frustrated` and `sad` |
| [`01-sam.md`](prompts/01-sam.md) | Sam — anchor + sheet |
| [`02-dev.md`](prompts/02-dev.md) | Dev — anchor + sheet, with the headphones-around-the-neck checks |
| [`03-priya.md`](prompts/03-priya.md) | Priya — anchor + sheet, with the glasses-on-head checks, and the four-character roster height check |

This file stays the source of truth for the *rules*; those files are the rules already applied. If you change a mood clause or a description here, the prompt files are now stale — they duplicate this content on purpose, which is the cost of never writing "same as before".

---

## Check transparency before anything else

Do this on every cutout, before it goes anywhere near Storage. It takes ten seconds and catches the failure that is invisible until the moment it matters.

**Drop the file onto a dark background** — a PowerPoint slide with a dark fill, or any image viewer that shows a coloured backdrop.

| What you see | Verdict |
|---|---|
| Figure floating, backdrop shows through | Real alpha. Good. |
| Figure sitting on a grey-and-white chequered rectangle | Painted in. Regenerate with the corrected prefix. |
| Figure sitting on a white rectangle | Opaque. Use the magenta fallback and key it out. |

Also confirm the file is genuinely `.png`. Use the **download** button — a screenshot or right-click-copy flattens transparency into whatever was behind it on screen, which is usually the checkerboard.

---

## The test that actually matters

Put all seven Maya cutouts side by side at the size they'll appear on screen, and answer one question honestly:

> **Does a stranger see one person in seven moods, or seven similar people?**

Then the harder version — put Maya `neutral` next to Maya `shock` with the other four hidden. Drift is easy to miss in a row where your eye averages across them.

| Result | What it means |
|---|---|
| Clearly one person | The model works. Generate the rest of the roster and move to scenes. |
| Mostly one person, one or two off | Fine. Regenerate the outliers individually against the anchor. |
| Seven similar people | **Stop.** Reference-locking isn't holding. Options: commission one illustrated cast with a fixed pose sheet, or use a simpler character style with fewer features to drift (fewer facial details, stronger silhouette). Do not build the CMS on top of this until it's resolved. |

---

## Things that will go wrong

| Symptom | Fix |
|---|---|
| Ground shadow appears despite the prompt | Add `absolutely no shadow, no ground plane, no floor` and regenerate. Shadows are the most persistent unwanted element. |
| Background isn't transparent | Some models return white. Generate on a flat magenta `#FF00FF` background instead and key it out — more reliable than asking for alpha. |
| Feet cropped | Add `full figure including both feet, generous margin below the feet`. |
| Glasses/headphones drift between moods | Move the accessory earlier in the description — the model weights the opening more heavily. |
| Characters at different heights across the roster | Composite them together and check. Fix by regenerating with an explicit reference to an approved character at the correct scale. |

---

## Where these land

Approved cutouts go to Supabase Storage in a **private** bucket, served via signed URLs ([M8](../spec/M8-security.md) R5.5). Paths go in `cast_poses.storage_path`; the characters themselves go in `cast_members` — and they must exist there before any premise can name a protagonist ([M6](../spec/M6-curriculum-authoring.md)).

Seed both in `04-seed-cast.sql`.
