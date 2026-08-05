# Cutout inspectors

Two dependency-free checks for cast cutouts. Pure standard library — no Pillow, no numpy.
They parse the PNG directly: IHDR, inflate IDAT, undo scanline filtering.

Run both before any cutout goes to Supabase Storage.

## `png_alpha.py` — is transparency real?

```bash
python tools/png_alpha.py assets/cutouts
```

Reports per file: whether it is genuinely a PNG, whether an alpha channel exists, what
fraction of pixels are fully transparent, the alpha value at all four corners, and whether a
checkerboard has been painted in.

**This exists because the eye cannot answer the question.** The first cast run produced seven
cutouts that looked transparent and were not — the prompts described the *checkerboard an
editor draws to represent* transparency, so the model painted one. An opaque image with grey
squares behind the figure passes every casual glance and fails the moment it lands on a
photograph.

| Verdict | Meaning |
|---|---|
| `REAL ALPHA` | Corners transparent, substantial empty area. Good. |
| `OPAQUE - CHECKERBOARD PAINTED` | The failure above. Regenerate. |
| `OPAQUE - no real alpha` | Flat background baked in. Use the magenta `#FF00FF` fallback and key it out. |
| `NO ALPHA CHANNEL` | Colour type has no alpha at all — not a usable cutout. |
| `PARTIAL / SUSPECT` | Alpha exists but the corners or coverage look wrong. Inspect by hand. |

## `png_bbox.py` — is scale consistent?

```bash
python tools/png_bbox.py assets/cutouts
```

Measures each figure's opaque bounding box, then reports two things the spec requires and the
eye is bad at:

- **Per character** — spread of head-top, foot position and figure height across the seven
  moods. M7 R2.4 requires consistent scale and eyeline; cutouts anchor to the stage floor
  (M5 R1.6), so feet must land at the same pixel row or a figure jumps height between
  adjacent frames of one story.
- **Across the roster** — mean figure height per character, to check Sam reads as tall and
  Priya as short.

Single-digit spreads are good. Maya's original sheet measured 81px of height spread, which is
a 13% jump between moods — invisible one image at a time, obvious the moment two frames run
back to back.

## `png_trim.py` — crop to the figure

```bash
python tools/png_trim.py assets/cutouts assets/cutouts-trimmed
```

Writes trimmed copies to a new directory; never edits the originals.

**Why this is mandatory, not an optimisation.** The generated cutouts are 1408×768 canvases with the figure floating in ~94% transparent pixels, and compositing a real frame showed two consequences:

1. **CSS positions the canvas, not the figure.** A cutout set to `left: 4%` still renders near centre, so the `left` / `mid` / `right` cast positions do nothing at all.
2. **Feet align within a character but not across the roster** — 697, 700, 711, 715px. Two characters in one frame stand on different floors.

Cropping to each figure's alpha bounding box plus a uniform 6px margin fixes both. The subtlety it gets right: **pixel scale is untouched**, so a 633px Sam stays 633px and a 594px Maya stays 594px. Aligning bottom edges then puts everyone on one floor with correct relative heights, rather than flattening the height differences the roster is built on.

Byte saving is ~27% — smaller than the 90% pixel reduction suggests, because PNG already compresses uniform transparent regions well.

**Consumer note:** anything rendering trimmed cutouts must scale them by a *shared* factor, not to a common height. Setting every image to the same height renders Sam and Maya at identical size and throws away tall/short. `prototype/composite-test.html` shows the correct approach — scale each figure's natural height against one reference.

## Expected layout

```
assets/cutouts/{cast_key}/{mood}.png
```

Moods must be spelled as the schema spells them — `neutral · happy · think · worried ·
shock · proud · frustrated`. Note `think` not `thinking`, `shock` not `shocked`; those are the
CHECK-constrained values, so matching them here makes the upload a copy rather than a rename.

## Notes

Handles 8-bit non-interlaced PNGs, which is what the image tools produce. A 16-bit or
interlaced file is reported as `UNSUPPORTED` rather than guessed at. Roughly 12 seconds for
28 files at 1408×768 — pure-Python defiltering, so it scales linearly with pixels.
