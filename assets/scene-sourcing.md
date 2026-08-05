# Scene Sourcing — the 30-photograph worklist

The scene equivalent of [cast-prompts.md](cast-prompts.md). See [M7](../spec/M7-image-pipeline.md) Part 1 for the pipeline this feeds.

The index already exists in the database — [`db/03-seed-scenes.sql`](../db/03-seed-scenes.sql) seeds all thirty rows with `storage_path` left NULL. **Your job is to fill those thirty paths.** Nothing here changes the index; you are supplying the images it already expects.

**Sources:** [Unsplash](https://unsplash.com) and [Pexels](https://pexels.com). Both permit commercial use, but see the licence section below — that permission is per-image and it is not a formality.

---

## The rejection criteria come first

Search terms are the easy part. What makes a photograph *usable* is mostly what is absent from it, and it is much faster to learn to reject on sight than to discover a problem after processing.

| Reject if | Why |
|---|---|
| **A recognisable face** | The cast is drawn on top. A photographed face next to a flat-vector cutout reads as a mistake, and no amount of desaturation fixes it. Backs of heads and out-of-focus figures at distance are fine. |
| **Legible text or signage** | Untranslatable, unreadable to a screen reader, and it competes with the rendered bubbles and cards. Distant, illegible signage is acceptable; a whiteboard with actual writing is not. |
| **Brand marks or logos** | Same reasoning, plus you do not own them. |
| **Strong directional light** | The cutouts carry no baked shadow and one flat soft tone. A hard side-lit background contradicts them, and the figure will look pasted on. |
| **Busy foreground** | Anything at the front of the frame occupies the floor the cast has to stand on. |
| **A dominant single subject** | You need a *background*, not a photograph with its own protagonist. |
| **Extreme wide-angle distortion** | Converging verticals make the composited figure look like it is falling over. |

### The safe-area check — do this before downloading

Cast members stand at **left, mid, right and corner** positions, and a lesson may put two of them in one frame. Look at your candidate and ask: *is there quiet, uncluttered background at the positions this scene will be used for?*

A figure whose head lands on a lamp, a monitor or a bright window is unusable even if everything else is right. Every scene's `description` in the seed file already records where its quiet background should be — match against it rather than deciding fresh each time.

Also confirm the **portrait crop survives**. The library stores 16:9 native plus a portrait safe crop of the same image (R1.3). If everything interesting is at the far left and right edges, the phone crop keeps none of it.

---

## The licence paper trail

R1.1 is stricter than the sites' own terms, deliberately: **verify the licence per image at the moment you download it, and record what you found** — even though neither site legally requires attribution. A library assembled without a paper trail is a library you cannot defend later, and "it was on Unsplash in 2026" is not a record.

Paste one line into `scenes.attribution` per image, in this shape:

```
Unsplash | https://unsplash.com/photos/XXXXXXXX | Photographer Name | Unsplash License | verified 2026-08-04
```

```
Pexels | https://pexels.com/photo/XXXXXXX | Photographer Name | Pexels License | verified 2026-08-04
```

Uniform format because this column will eventually be read by code, not just by you.

```sql
update scenes
set storage_path = 'scenes/office-openplan/<uuid>.webp',
    attribution  = 'Unsplash | https://unsplash.com/photos/XXXXXXXX | Name | Unsplash License | verified 2026-08-04'
where key = 'office-openplan';
```

---

## The treatment recipe

Every image passes through the same steps. This is what makes thirty photographs look like one world instead of thirty photographs — and it is why a merely *good* photograph that does not survive the treatment is worse than an average one that does.

1. **Desaturate** toward a muted, unified palette. Not greyscale — pull the saturation until no colour in the background competes with the cast's teal, rust-orange, charcoal and light blue.
2. **Pull the exposure down** slightly, and reduce contrast. The foreground figures need to separate from the background, and they are flat art with a hard outline, so the background has to yield.
3. **Optional slight vignette.** Helps the centre-standing cases. Keep it subtle enough that two scenes side by side do not read as differently lit.
4. **Export 16:9 `webp`.** No SVG — [M8](../spec/M8-security.md) R5.5 rejects it. Tune quality for CDN egress; these are backgrounds behind flat art, not photographic prints.
5. **Export the portrait safe crop** of the same image, and check the safe areas again — a crop can move a quiet position onto a lamp.

Do all thirty in one sitting with the same settings if you can. Consistency across the library matters more than any individual image being optimal.

---

## The worklist

Three search phrasings each, because the obvious query rarely returns the frame you need. Ordered as in the seed file.

### 1 · Open-plan office

| Key | Try searching |
|---|---|
| `office-openplan` | `open plan office empty` · `office interior wide` · `coworking space desks` |
| `office-desk-cluster` | `office desk cluster` · `two desks monitors` · `startup office desks` |
| `office-empty-evening` | `empty office night` · `office after hours` · `dark office interior` |

### 2 · Meeting room

| Key | Try searching |
|---|---|
| `meeting-room` | `meeting room table` · `conference room interior` · `boardroom empty table` |
| `meeting-room-empty` | `empty meeting room` · `small conference room` · `meeting room chairs` |
| `meeting-room-glass` | `glass meeting room` · `office glass partition` · `conference room glass wall` |

### 3 · One-to-one

| Key | Try searching |
|---|---|
| `one-to-one` | `two chairs office` · `small breakout room` · `office lounge seating` |
| `corridor-chat` | `office corridor` · `office hallway interior` · `office breakout area` |
| `stairwell` | `office stairwell` · `stairs interior building` · `concrete stairwell` |

### 4 · Home desk

| Key | Try searching |
|---|---|
| `home-desk` | `home office desk` · `desk window daylight` · `home workspace minimal` |
| `home-desk-night` | `desk lamp night` · `home office night` · `desk at night laptop` |
| `home-kitchen-table` | `laptop kitchen table` · `working from kitchen` · `dining table laptop` |

### 5 · Coffee shop

| Key | Try searching |
|---|---|
| `coffee-shop` | `coffee shop interior` · `cafe tables empty` · `cafe interior counter` |
| `coffee-shop-window` | `cafe window seat` · `coffee shop window light` · `cafe counter window` |
| `canteen` | `office canteen` · `cafeteria interior` · `company lunch room` |

### 6 · Conference stage

| Key | Try searching |
|---|---|
| `conference-stage` | `conference stage empty` · `stage lectern lights` · `auditorium stage` |
| `conference-audience` | `conference audience seats` · `auditorium seating from stage` · `event audience wide` |
| `townhall` | `all hands meeting space` · `large office gathering` · `open office event space` |

Watch for text on stage backdrops — event photography is full of it, and this is the group most likely to fail that check.

### 7 · Whiteboard

| Key | Try searching |
|---|---|
| `whiteboard` | `blank whiteboard` · `empty whiteboard wall` · `clean whiteboard office` |
| `whiteboard-wall` | `whiteboard sticky notes` · `workshop wall notes` · `brainstorming wall` |
| `workshop-table` | `workshop table sticky notes` · `design sprint table` · `team workshop materials` |

`whiteboard` must be genuinely blank. A board with writing on it competes with the `framework` card rendered on top, and the writing will be wrong.

### 8 · Video call

| Key | Try searching |
|---|---|
| `call` | `desk monitor webcam` · `video call setup desk` · `home office monitor` |
| `call-multi` | `video call grid screen` · `online meeting screen` · `remote team call` |
| `call-headset-night` | `headset desk night` · `night video call` · `late night laptop call` |

`call-multi` is the hardest in the library: most results show legible names and recognisable faces. Prefer an over-the-shoulder angle at a distance, or a screen shallow enough to be out of focus.

### 9 · Factory / warehouse

| Key | Try searching |
|---|---|
| `warehouse` | `warehouse aisle racking` · `warehouse interior empty` · `distribution centre shelves` |
| `factory-floor` | `factory floor machinery` · `manufacturing interior` · `production line wide` |
| `loading-bay` | `loading dock` · `warehouse loading bay` · `truck dock doors` |

### 10 · Retail

| Key | Try searching |
|---|---|
| `retail-store` | `retail store aisle` · `shop interior shelves` · `store interior wide` |
| `retail-checkout` | `retail checkout counter` · `shop counter till` · `store cash register` |
| `retail-street` | `shopfront street` · `high street shops` · `store exterior daylight` |

Retail is the worst group for brand marks. Generic or independent shops are far more usable than anything recognisable.

---

## Storage

Private bucket, signed URLs, per [M8](../spec/M8-security.md) R5.5 — the same rule as the cast, so there is one bucket policy to get right rather than two. Path scheme carries no user-controlled segment:

```
scenes/{scene_key}/{uuid}.webp
```

The bucket does not exist yet. It has to be created before any path can be recorded.

---

## When you are done

```sql
select count(*) as scenes, count(storage_path) as sourced from scenes;
-- target: scenes = 30, sourced = 30
```

Then the real check, which SQL cannot do: **put all thirty side by side at thumbnail size.** They should look like one world under one treatment. If three of them jump out as brighter, warmer or sharper than the rest, redo those three — the same judgement call as the cast sheet, for the same reason. A library that looks assembled is the one thing that makes the composite believable.

Last, composite one finished cutout onto three different finished scenes and confirm the edges read cleanly, especially around hair. That is the check that proves both libraries work *together*, and it is the only one that matters before authoring starts.
