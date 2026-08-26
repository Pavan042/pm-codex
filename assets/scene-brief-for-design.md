# Scene backgrounds — brief for Claude Design

Everything needed to draw the 30 lesson backgrounds. Paste the art direction
plus whichever rooms you are doing into Claude Design.

The frame counts are live from the database, so they are the real priority
order. **Twelve keys carry all 309 frames; eighteen carry none yet.**

---

## Art direction — applies to every room

**Style.** Flat vector illustration. Clean uniform dark outlines, simple flat
colour fill. No gradients, no shading, no texture, no photorealism.

**Camera.** Straight-on, eye level. **Never isometric, never a high angle,
never a 3/4 view.** A character cutout is bottom-anchored and pasted on top, so
an isometric floor makes them look stuck to the screen.

**Composition — the part that actually matters.**

- A horizon seam at **40% of the height**, with the floor filling everything
  below it. That is where a standing figure's eye level lands.
- The **bottom third must be completely clear across the full width** — no
  furniture, no clutter, nothing. That band is where the characters stand, at
  left, middle and right. Furniture there cuts through their legs.
- Furniture belongs against the back wall and in the middle distance.

**Palette.** Muted and desaturated throughout. Nothing saturated or bright.

| Role | Hex |
|---|---|
| Walls | `#c9cec8` |
| Ceiling | `#222b38` |
| Floor | `#aab3ad` |
| Wood | `#c39b6b` |
| Green (chairs, plants) | `#3f6b52` |
| Dark (screens, legs) | `#2b3543` |
| Pale (paper, windows) | `#dfe3dd` |
| Metal | `#8b949b` |
| Outline | `#1b2430` |

**Four things that get a room rejected outright.** These break the composite
rather than merely looking off:

1. **Any drawn person.** A drawn figure beside a cutout reads as a bug.
2. **Isometric or high-angle camera.**
3. **No clear floor at left, middle and right.**
4. **Any legible text** — signage, labels, shop names, writing on a
   whiteboard. Untranslatable, unsearchable, and silent to a screen reader.
   Screens and boards are drawn **blank**; the app renders any words on top.

---

## Sizes

Two artboards per room, **the same room rebuilt for each frame** — not one
image cropped:

- **16:9 — 1600 × 900** (desktop, and phone story frames)
- **9:16 — 506 × 900** (phone, tall)

Keep the horizon at 40% and the clear bottom third in both.

---

## The rooms, in priority order

### Carrying frames today — do these first

| Key | Frames | The room |
|---|---:|---|
| `office-desk-cluster` | **98** | A small cluster of desks, the pod a squad sits in |
| `meeting-room` | **65** | Table, chairs, a blank screen on the wall |
| `whiteboard-wall` | **35** | A wall of boards in a workshop room, boards blank |
| `office-openplan` | **29** | Wide open-plan floor, desks receding into the distance |
| `office-empty-evening` | **27** | The same floor after hours — dark sky outside, lamps on, screens off, low-key palette |
| `one-to-one` | **21** | Small side room, two chairs, a low table, a door |
| `whiteboard` | **16** | A single wiped-clean board. Renders behind a full-screen card, so it barely shows |
| `call` | **10** | A desk set up for a video call — monitor, webcam, one chair |
| `corridor-chat` | **4** | An office corridor or breakout edge |
| `home-desk` | **2** | A desk at home, window light, one chair |
| `canteen` | **1** | Office canteen — long tables, serving counter |
| `stairwell` | **1** | A stairwell landing between floors |

### Not yet used by any lesson — lower priority

`call-headset-night` (home desk after dark, lamp lit) ·
`call-multi` (meeting room with a large blank wall screen) ·
`coffee-shop` (tables, counter behind) ·
`coffee-shop-window` (counter and stool at a window, seen **from inside**) ·
`conference-audience` (rows of empty seats filling the frame) ·
`conference-stage` (lectern, blank lit backdrop) ·
`factory-floor` (conveyor line, machinery, concrete) ·
`home-desk-night` (home study after dark) ·
`home-kitchen-table` (kitchen units, a table with a laptop) ·
`loading-bay` (open roller door, pallets) ·
`meeting-room-empty` (same room, nobody in it) ·
`meeting-room-glass` (looking into a glass-walled room from the floor) ·
`retail-checkout` (a counter with a conveyor belt and a barrier rail) ·
`retail-store` (plain shelving and aisles, unlabelled packaging) ·
`retail-street` (shopfronts across a pavement, fascias blank) ·
`townhall` (rows of chairs facing a low platform and a blank screen) ·
`warehouse` (steel racking and pallets down an aisle) ·
`workshop-table` (a table with blank cards and markers)

---

## Traps already paid for on these exact rooms

Learned the hard way generating these with SD 1.5. They apply to any tool.

- **Never name a thing you do not want, even to deny it.** "Blank unlettered
  signs" produced a lettered sign, and escalating to "completely blank sign
  boards with nothing written on them" produced a *more* legible one. Same
  trap as asking for a blank framed board and getting a device mockup. Describe
  the street, not the absence of signage.
- **A camera position is not a drawable object.** "Auditorium seen from the
  stage" produced the stage seen from the audience. Say what is in shot —
  rows of empty seats — not where the camera is.
- **A blank framed rectangle reads as a screen.** Whiteboards came back as
  monitors with fake UI. Establish the room first, then the board.
- **"Closer in" fights the clear foreground.** Asking for a close view of desks
  while the foreground must stay empty returned an empty wall. Compositing
  wins; camera distance is what gives.
- **Say what the room *has*, not that it is empty.** "Completely empty room"
  deleted the walls and floor along with the people.

---

## Where they go

Approve each in the CMS at `/cms/scenes/{key}`, which needs alt text before it
will publish. Alt text describes what is depicted — the room and its contents —
never what it means; the narration carries meaning.

Current state: 29 of 30 keys have an SD 1.5 image approved and live. Anything
drawn here replaces one of those. A key with no image renders on a CSS gradient
and never breaks a frame, so there is no rush and no broken state at any point.
