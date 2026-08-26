/**
 * SD 1.5's prompt contract, which is a genuinely different shape — not the
 * Gemini prompt with a smaller budget.
 *
 * Three facts about SD 1.5 drive everything here:
 *
 *   1. CLIP's text encoder takes 77 TOKENS. Roughly 50-60 English words. The
 *      locked Gemini prefix alone is ~350 tokens, so sending it truncates
 *      silently at the camera paragraph and every prohibition is discarded —
 *      the failure is invisible, which is the dangerous kind. Long prompts are
 *      chunked in the Python server (see tools/sd15/server.py), and chunking
 *      past ~2 chunks degrades adherence badly, so the text still has to be
 *      short. This is a budget, not a suggestion.
 *
 *   2. SD 1.5 responds to KEYWORDS, not prose. "The horizon line sits about
 *      two-fifths of the way down from the top of the frame" is a sentence a
 *      diffusion model of this generation cannot act on; `eye-level view` is a
 *      token it has strong associations for. The Gemini prompt is written for a
 *      model that reads instructions. This one is written for a model that
 *      matches vibes.
 *
 *   3. NEGATIVE PROMPTS ARE FIRST-CLASS, and this is the upside. Gemini's
 *      prohibitions have to be phrased positively and hoped for; here they get
 *      their own encoder pass and genuinely suppress. `assets/scene-prompts.md`
 *      says the highest-frequency failure is text in the image — on SD 1.5 that
 *      is a negative-prompt problem, and negative prompts are good at it.
 *
 * So `SCENE_CONSTRAINTS` from prompt.ts inverts into SD15_NEGATIVE, and the
 * long authored subjects condense into keyword lines. The AUTHORED SUBJECTS IN
 * prompt.ts REMAIN THE SOURCE OF TRUTH for what a scene is; what follows is a
 * translation of them for a weaker reader, and where the two disagree, prompt.ts
 * is right and this file is the compromise.
 */
import type { SceneRow } from './types';

/**
 * The locked style prefix, in tokens rather than prose. ~30 tokens.
 *
 * Same job as SCENE_STYLE_PREFIX and the same rule: identical on every
 * generation, never edited per-scene. It is what makes thirty rooms one world,
 * and on this provider it is doing that job almost alone — SD 1.5 takes no
 * reference images, so there is no style lock to compound (M7 R4.3 simply does
 * not apply here).
 */
/**
 * ~46 tokens. It used to be ~28, and growing it was the biggest single quality win
 * in this file — which is the OPPOSITE of what the comment here used to predict,
 * so the reasoning is worth keeping straight rather than quietly replacing.
 *
 * The old note read: "prefix + subject came to ~110, which chunks past CLIP's 77
 * and degrades per-key detail: the `whiteboard` scene came back with no
 * whiteboard in it, because the one noun that key exists for had been pushed into
 * the weak second chunk. Every token spent here is a token the subject does not
 * get." Reasonable, and it had the causation backwards.
 *
 * MEASURED AT A FIXED SEED ON TWO KEYS (tools/sd15/tune-out/, rows A, C-E, H, K):
 *
 *   old ~28-token prefix   an EMPTY ROOM. No whiteboard, no desks.
 *   this ~46-token prefix  whiteboard, desks, chairs, plants — at both LoRA
 *                          scales, on `whiteboard` and `office-openplan`.
 *
 * The empty rooms were never a chunking problem. They were the style LoRA's own
 * "bare flat backdrop" prior winning by default, and what beats it is MORE
 * explicit style vocabulary rather than less. `no gradients, no shading` in
 * particular does work the negative prompt cannot do alone, because for most of
 * this file's life the negative prompt was inert (see SD15_FEWSTEP_GUIDANCE).
 *
 * That does not make the budget free. Prefix + a ~40-token subject is ~86 and
 * genuinely does chunk. It means chunking costs less here than the LoRA's prior
 * does — a trade specific to running a style LoRA at scale 1.0. Do not
 * generalise it to a run without one.
 *
 * WHY THESE WORDS. Lifted from `assets/cast-prompts.md`, which locks the cast
 * style, on the reasoning that reusing the vocabulary the FIGURES were drawn with
 * is likelier to land in the same world than inventing new words for the rooms:
 * "clean uniform 3px dark outline. Simple flat colour fill, no gradients, no
 * shading beyond one soft tone for form."
 *
 * `eye level` earns its place because a flat-design LoRA's own prior is an
 * isometric floating island with no floor a bottom-anchored cutout could stand
 * on. `wall and floor` earns its place because "empty room" alone produced a
 * void: furniture on a flat backdrop with no seam, which is worse than clutter,
 * since a contact shadow needs a plane to fall on.
 *
 * DO NOT TRIM THE PALETTE WORDS, and the reason is counter-intuitive enough to be
 * worth the lines. "muted desaturated palette, soft pale colours, bright and
 * light" is ~11 tokens that visibly do NOT do what they say: every row from
 * guidance 0 to 2.5 returned the same dark saturated teal wall regardless. So they
 * looked like free tokens to reclaim, and row L tested exactly that — this prefix
 * minus those three clauses, which fits one CLIP chunk instead of two.
 *
 * Row L lost on both keys, and lost in the direction that makes least sense: the
 * palette came back MORE saturated (near-black ceilings, saturated yellow
 * pseudo-graphics) and the rooms went empty again. Whatever these tokens are
 * doing, it is not setting the palette, and removing them costs more than the
 * chunk boundary they buy.
 */
export const SD15_STYLE_PREFIX =
  'flat vector illustration, clean uniform dark outlines, simple flat colour fill, ' +
  'no gradients, no shading, muted desaturated palette, soft pale colours, bright and light, ' +
  'straight-on eye level view, wall and floor visible, empty room';

/**
 * The prohibitions, inverted. ~55 tokens, and it gets its own 77 of budget.
 *
 * Ordered by how often each thing actually goes wrong rather than by theme,
 * because a negative prompt's early tokens carry more weight. People and text
 * first: those are the two that make an image unusable rather than merely worse.
 * `assets/scene-prompts.md` earned that ordering.
 */
export const SD15_NEGATIVE =
  // ISOMETRIC FIRST, once a style LoRA is in play. The LoRA's own prior is a
  // floating isometric island seen from above — the single most common flat-design
  // office composition — and it overrode a camera instruction buried mid-prefix.
  // A bottom-anchored cutout on an isometric floor looks pasted on, so this is a
  // compositing requirement, not taste.
  'isometric, isometric view, axonometric, 3/4 view, aerial view, top-down, birds eye view, ' +
  'floating island, floating platform, vignette, oval frame, white background, empty void, ' +
  // People, second and heavily. A flat-illustration LoRA is trained largely on
  // office art WITH WORKERS IN IT, so the base model's mild tendency becomes a
  // strong one. Seated figures appeared at 0.8 despite eight negative terms.
  'people, person, man, woman, worker, employee, figure, face, crowd, silhouette, sitting, seated person, ' +
  // Photorealism: base SD 1.5's prior for "office" is a stock photograph, and the
  // first attempt came back a 3D architectural render despite four terms.
  'photorealistic, photograph, photo, realistic, 3d render, cgi, octane, unreal engine, ' +
  'architectural rendering, raytracing, glossy, reflections, ' +
  'text, letters, words, numbers, writing, handwriting, signage, label, logo, watermark, signature, ui, screen content, ' +
  // The first attempt put a wall of bright glass exactly where a cast cutout
  // stands at `right`. "No bright window" is a compositing requirement, not
  // taste — a figure in front of blown-out glass reads as a silhouette.
  'floor-to-ceiling windows, glass wall, city view, skyline, cityscape, skyscraper, bright window, sunlight, ' +
  'gradient, texture, grain, shading, ambient occlusion, ' +
  'harsh shadows, strong directional light, lens flare, bokeh, depth of field, ' +
  'high angle, low angle, aerial view, tilted, dutch angle, fisheye, wide-angle distortion, ' +
  // Anything at floor level in the near half lands underneath a figure.
  'desks in the foreground, furniture in the foreground, objects in the foreground, clutter on the floor, ' +
  // The LoRA also brought a saturated lime-green palette of its own, which
  // fights the muted spec and would swallow a figure standing in front of it.
  'bright green, lime green, saturated green, ' +
  'deep teal, rust orange, light blue, saturated colours, busy, detailed, ornate';

/**
 * Default style-LoRA strength. **Now measured, where it used to be a guess.**
 *
 * The previous value was 0.7, chosen as an untested midpoint between two failures
 * in opposite directions, with the honest note "it is a guess, and the honest
 * next step is to try it". This is that step. On `whiteboard` and
 * `office-openplan` at a fixed seed, with the 8-step speed LoRA and guidance 1.5
 * (tools/sd15/tune-out/):
 *
 *   0.7  Style flat enough, but the room comes back EMPTY — no whiteboard, no
 *        desks. The scene's own nouns lose to the LoRA's "bare flat backdrop"
 *        prior.
 *   1.0  Whiteboard, desks, chairs, plants, and flatter fills than 0.7. Both
 *        keys, both prefixes tested.
 *
 * The old measurements at 0.6/0.8 are not contradicted so much as superseded:
 * they were taken at 28 steps and guidance 9.5, where the failures they describe
 * (isometric islands, seated people, lime palette, pseudo-text) were the LoRA's
 * priors escaping a fight it was losing to the photographic prior anyway. At
 * guidance 1.5 the LoRA is not fighting the text, so it can be run at full
 * strength without those priors taking over — which is why a number that was
 * dangerous before is now the best one.
 *
 * Still the main dial when a scene comes out wrong; the direction of travel has
 * just reversed. Down from 1.0 for more scene detail, not up from 0.7 for more
 * style.
 */
export const SD15_LORA_SCALE = 1.0;

/**
 * Condensed subjects for lesson 1's five keys.
 *
 * Each is ~35-45 tokens so that prefix + subject lands near one 77-token chunk.
 * Kept faithful to the authored versions in prompt.ts on the things that matter
 * for compositing: the palette, and what has to stay clear at floor level.
 *
 * The geometry instructions are mostly GONE, and that is deliberate rather than
 * lazy. "The desk pod's far edge stays above the horizon line" is not a thing
 * SD 1.5 can honour, so spending scarce tokens on it buys nothing; `empty floor
 * in foreground` is the same intent in language the model can act on. Expect to
 * lose composites to a badly placed object anyway and to fix those by
 * regenerating with a different seed.
 */
export const SD15_SUBJECTS: Record<string, string> = {
  // The seed brief asks for "closer in on a small cluster of desks — the pod a
  // squad actually sits in", and THAT CANNOT BE HONOURED. Asking for a close view
  // of desks contradicts the clear-foreground requirement directly: the negative
  // prompt forbids furniture in the foreground because that is where the cast
  // stand, so "close view of three desks" returned an empty wall with a floor
  // lamp — the negative won, correctly.
  //
  // The conflict is real rather than a wording problem, and compositing wins,
  // because a clear floor is structural and camera distance is editorial. So this
  // key renders as a mid-wide floor and reads as the same room as
  // office-openplan — which the index says it IS. Any other key whose brief says
  // "closer in" inherits this same limit.
  'office-desk-cluster':
    'a cluster of office desks pushed together, blank dark monitors, task chairs, low cabinet, ' +
    'warm grey walls, pale grey-green floor, light wood desktops, soft daylight, ' +
    'desks right of centre beyond the middle of the room, empty floor across the foreground',

  'office-openplan':
    'a long open-plan office, rows of desks receding into the distance, warm grey walls, ' +
    'pale grey-green floor, light wood desktops, soft daylight from tall windows, ' +
    'desks far away in the upper half, wide empty floor across the whole foreground',

  // Evening leads, because it kept not arriving. Two seeds came back in full
  // daylight with hard sun shafts: at the guidance 1.5 this project runs, the
  // style LoRA's bright-sunlit-room prior beats a lighting word sitting late in
  // the sentence, and "warm"/"pale" were actively arguing for brightness. So the
  // night nouns go first — dark sky, black windows, lamp glow are objects the
  // model can draw, where "dim" is an adjective it can quietly ignore.
  'office-empty-evening':
    'night, dark navy sky outside black windows, an empty open-plan office after ' +
    'dark, warm pools of lamplight, desks tidied, monitors switched off, chairs ' +
    'pushed in, deep blue-grey walls, dark grey floor, low-key palette, ' +
    'wide empty floor across the foreground',

  'meeting-room':
    'an empty meeting room, long plain table with simple chairs in the far half, ' +
    'blank switched-off wall display, warm grey walls, pale grey-green floor, ' +
    'light wood table, soft daylight, bare table, wide empty floor across the foreground',

  // The hardest key, and it failed twice in opposite directions.
  //
  // 1. Board buried mid-sentence -> no board at all, just a desk and shelves.
  // 2. Board moved to the FRONT, described as "one large blank white board,
  //    thin frame" -> a flat-design DEVICE MOCKUP. A blank framed rectangle is
  //    a screen in this LoRA's vocabulary, and with nothing else established it
  //    drew monitors, phones and fake UI. Not a room at all.
  //
  // So: the ROOM comes first, because "an interior a figure stands in" is the
  // frame's actual job; the distinguishing object comes second, named as a
  // `whiteboard` rather than a `board` so it cannot be read as a screen. The
  // model's prior for "whiteboard" is one covered in writing — that is what the
  // negative prompt is for, and a whiteboard with writing is a far cheaper
  // failure to fix than a device mockup.
  whiteboard:
    'an empty office meeting room, a large clean empty whiteboard mounted on the far wall, ' +
    'nothing written on it, warm grey walls, pale grey-green floor, soft daylight, ' +
    'one small chair at the far right, wide empty floor across the foreground',

  // ---- Round two, for lessons 2-4. ----
  //
  // TWO THINGS DIFFER FROM THE FIVE ABOVE, both learned while writing these.
  //
  // 1. THE FLOOR CLAUSE COMES EARLY. Every existing subject ends with "wide empty
  //    floor across the foreground", and `estimateSd15Tokens` puts all five at
  //    98-103 against CLIP's 77. That is NOT silently truncated here —
  //    `encode_long_prompt` in tools/sd15/server.py chunks into 75-token windows
  //    specifically to avoid diffusers' drop-the-tail behaviour. But its own
  //    docstring says adherence degrades past two chunks, and the tail of the
  //    second chunk is the weakest position in the prompt. The clause that decides
  //    whether a composite works does not belong there.
  // 2. They are trimmed to roughly the proven length rather than longer, so each
  //    one stays inside two chunks with room to spare.
  //
  // `empty` / `nobody` lead wherever the seed brief implies people, because the
  // brief's own words are the model's prior and the prior is what has to lose.
  'one-to-one':
    'an empty small office side room, wide empty floor across the foreground, ' +
    'two low chairs and a small side table beyond the middle of the room, ' +
    'closed door on the far wall, warm grey walls, pale grey-green floor, soft daylight',

  'corridor-chat':
    'an empty office corridor receding into the distance, wide empty floor across the foreground, ' +
    'low storage along the right wall, a tall narrow window at the far end, ' +
    'warm grey walls, pale grey-green floor, soft daylight',

  'home-desk':
    'a small empty home study, wide empty floor across the foreground, ' +
    'one desk beyond the middle of the room with a closed laptop and a mug, one chair, ' +
    'warm off-white walls, pale wood floor, soft window daylight',

  // The brief says "more people, more noise". That phrasing cannot go anywhere
  // near the prompt — this is the one key whose seed description actively fights
  // the constraint, so the subject negates it twice before saying anything else.
  canteen:
    'a completely empty office canteen, nobody inside, wide empty floor across the foreground, ' +
    'long plain tables and benches far away in the upper half, serving counter on the far wall, ' +
    'tall windows, warm grey walls, pale grey-green floor, bright daylight',

  // Inherits every lesson from `whiteboard` above: room first, `whiteboard` rather
  // than `board` so it cannot be read as a screen, and the artefact enumeration
  // pushed into the negative prompt where it actually suppresses.
  'whiteboard-wall':
    'an empty office workshop room, wide empty floor across the foreground, ' +
    'a long clean empty whiteboard on the far wall, nothing written on it, ' +
    'warm grey walls, pale grey-green floor, soft daylight',

  // ---- Round three: the remaining 20 keys, authored 2026-08-25. ----
  //
  // Written ahead of any lesson needing them, which is a deliberate departure
  // from "generate only when an authored lesson asks". Authoring a subject is
  // free and generating is ~95s of a GPU that is otherwise idle, so filling the
  // library now means the next lesson can be set anywhere in the index without
  // stopping to draw a room first. The economics are unchanged either way — an
  // image is still drawn once per key, ever.
  //
  // All three round-two rules carry over: floor clause early, `empty`/`nobody`
  // first wherever the seed brief implies people, and roughly 35-40 words so the
  // prompt stays inside two CLIP chunks.
  //
  // A FOURTH RULE, from `office-empty-evening`: on a night key the night nouns
  // lead. `call-headset-night` and `home-desk-night` are written that way from
  // the start rather than after two daylight failures.

  // ROUND THREE, PASS TWO. Six of the first eight missed, and every miss was a
  // key OUTSIDE the office. That is the finding, not bad luck: the
  // flat-illustration LoRA's prior is office and domestic interiors, so the nine
  // office keys landed first or second try, and asking it for a factory got the
  // nearest thing it knows — a car dealership.
  //
  // TWO RULES CAME OUT OF IT, and they apply to every non-office key here.
  //
  // 1. LEAD WITH THE DISTINGUISHING STRUCTURE, NOT THE ROOM'S NAME. "an empty
  //    home office corner" bought nothing and returned a living room with a TV;
  //    "a wooden desk with a monitor" is an object the model can draw. The room
  //    label is a category, and categories are exactly what a weak-adherence
  //    model substitutes freely within.
  // 2. A CAMERA POSITION IS NOT A DRAWABLE OBJECT. `conference-audience` asked
  //    for an auditorium "seen from the stage" and got the stage seen from the
  //    audience — the prose was ignored wholesale. Say what is in shot instead:
  //    rows of empty seats.
  //
  // This is the same lesson as `whiteboard` and `office-empty-evening`, for the
  // third time: name the object, not the concept.
  call:
    'a wooden desk with a blank dark monitor and a small webcam on a stand, ' +
    'one empty office chair at the desk, wide empty floor across the foreground, ' +
    'a plain home study wall behind, warm grey walls, pale wood floor, soft window daylight',

  'call-headset-night':
    'night, black window with dark sky outside, an empty home desk after dark, ' +
    'wide empty floor across the foreground, one desk far back with a lit lamp and ' +
    'a headset resting on it, deep blue-grey walls, dark floor, low-key palette',

  // The brief asks for "a grid call seen over a shoulder", and that cannot be
  // drawn here: a grid of participants is a grid of PEOPLE, which is the first
  // structural rejection, and the tiles are interface, which is the fourth.
  //
  // Resolved the way M7 R3.3 already resolves it everywhere else — the picture
  // supplies the SHAPE of a screen and the app supplies what is on it. This key
  // renders the room and a blank display; the call itself belongs on a `device`
  // frame, where it is sharp, translatable and readable by a screen reader.
  // Pass one drew the blank screen as abstract wall art — a large plain rectangle
  // is ambiguous to this LoRA, which is the same ambiguity that turned
  // `whiteboard` into a device mockup, arriving from the opposite direction.
  // Named as a mounted television on a bracket it has somewhere concrete to land.
  'call-multi':
    'a large dark flat television screen mounted on a bracket on the far wall, ' +
    'switched off, an empty meeting room, wide empty floor across the foreground, ' +
    'one empty chair, warm grey walls, pale grey-green floor, soft daylight',

  'coffee-shop':
    'a completely empty coffee shop interior, nobody inside, ' +
    'wide empty floor across the foreground, small round tables and chairs along the left, ' +
    'a plain serving counter on the far wall, warm wood tones, soft daylight',

  // Two misses on this one key, in opposite directions, and both were caused by a
  // single word doing too much work.
  //
  // 1. Led with the room name and the window -> a corridor with radiators.
  // 2. Led with the stool but kept "a quiet street outside the glass" and
  //    "exposed brick" -> the camera went OUTSIDE and drew a brick shopfront with
  //    an awning and a legible sign. Naming what is beyond the window invites the
  //    model to stand out there; naming brick hands it a facade to build.
  //
  // So: `seen from indoors` is stated positively, nothing beyond the glass is
  // described at all, and the exterior vocabulary moves to the negative prompt.
  'coffee-shop-window':
    'a tall wooden stool at a narrow counter shelf inside a cafe, seen from indoors, ' +
    'nobody inside, wide empty wooden floor across the foreground, ' +
    'a bright window above the counter, warm wood tones, soft daylight',

  // "Faces indistinct" in the brief is a trap — it invites the model to draw
  // people badly rather than not at all. Empty seats say the same thing and are
  // the only version that survives a cutout standing in front of them.
  //
  // Pass one also proved rule 2 the hard way: "seen from the stage" produced the
  // stage seen from the AUDIENCE, with no seats anywhere. The viewpoint clause is
  // gone; the seats now lead and are the only thing described.
  'conference-audience':
    'rows of empty red theatre seats filling the frame, tiered seating rising away, ' +
    'nobody seated, wide empty floor across the foreground, ' +
    'dark auditorium walls, dim even house lighting',

  'conference-stage':
    'a plain wooden lectern standing on a low stage platform, ' +
    'a large blank lit backdrop panel behind it, nothing written on it, ' +
    'wide empty stage floor across the foreground, dark walls, warm stage lighting',

  // The worst miss of pass one: "an empty factory production floor" returned a
  // car dealership with a yellow truck in saturated blue and orange. The LoRA has
  // no factory prior and fell back to the nearest commercial interior it knows,
  // so the machinery has to be named as objects and retail has to be negated.
  'factory-floor':
    'a long steel conveyor belt line with industrial machinery and overhead pipes, ' +
    'nobody working, wide empty concrete floor across the foreground, ' +
    'steel columns, corrugated walls, pale concrete floor, cool overhead lighting',

  'home-desk-night':
    'night, black window with dark sky outside, a wooden desk with a lit desk lamp ' +
    'and a closed laptop, one empty chair, wide empty floor across the foreground, ' +
    'a plain home study wall behind, deep blue-grey walls, dark wood floor, low-key palette',

  // "an empty domestic kitchen" returned a living room with a sofa — the same
  // category-substitution that turned `call` into a lounge. The table leads.
  'home-kitchen-table':
    'a kitchen with fitted cupboards, a worktop, a sink and a cooker along the far wall, ' +
    'a plain wooden kitchen table with a closed laptop and one chair in front of them, ' +
    'nobody inside, wide empty tiled floor across the foreground, warm off-white walls, soft daylight',

  'loading-bay':
    'a large open corrugated roller shutter door with daylight beyond, ' +
    'stacked wooden pallets and cardboard boxes to the left, nobody working, ' +
    'wide empty concrete floor across the foreground, bare concrete walls, cool overhead lighting',

  'meeting-room-empty':
    'a completely empty meeting room, nobody inside, wide empty floor across the foreground, ' +
    'a long plain table with chairs pushed in far away in the upper half, ' +
    'a blank switched-off wall display, warm grey walls, pale grey-green floor, soft daylight',

  'meeting-room-glass':
    'an empty office floor outside a glass-walled meeting room, nobody inside, ' +
    'wide empty floor across the foreground, a glass partition wall on the far side ' +
    'with an empty table behind it, warm grey walls, pale grey-green floor, soft daylight',

  // FOURTH ATTEMPT. Three failures, each traceable to one word:
  //   "counter + shelving behind" -> a bookcase, then fitted kitchen units
  //   "supermarket ... till"      -> a shop covered in branding and signage
  //
  // Both halves of the brief were summoning the wrong thing. `shelving` is
  // furniture-against-a-wall, which this LoRA renders domestic; `supermarket` and
  // `till` are commerce, which it renders as logos. Neither word survives.
  //
  // What is left is the geometry alone — a counter, a conveyor, a barrier rail
  // and a plain wall. The conveyor and the rail are the two objects a kitchen
  // never has, and neither invites branding.
  'retail-checkout':
    'a long plain service counter with a black rubber conveyor belt set into it, ' +
    'a low metal barrier rail beside it, a plain blank wall behind, nobody inside, ' +
    'wide empty tiled floor across the foreground, bright even lighting',

  'retail-store':
    'a completely empty retail shop floor, nobody inside, wide empty floor across the foreground, ' +
    'plain shelving and aisles receding into the distance, blank unlabelled packaging, ' +
    'pale tiled floor, bright even lighting',

  // THE CHECKERBOARD TRAP, THIRD TIME. Pass one said "blank unlettered signs" and
  // got a lettered sign; pass two escalated to "completely blank empty sign boards
  // with nothing written on them" and got a MORE legible one. Naming the sign at
  // all is what summons it, exactly as asking for a checkerboard once produced a
  // painted checkerboard and asking for a blank framed board produced a device
  // mockup.
  //
  // The word "sign" now appears nowhere in the positive prompt. Suppression is the
  // negative prompt's job; the positive prompt's job is to describe a street.
  // FOURTH ATTEMPT, AND THE CHANGE IS THE FRAMING, NOT THE WORDING. Three passes
  // of increasingly emphatic denial produced increasingly legible signs, because
  // a fascia is where a model puts a shop name and the prompt kept putting a
  // fascia in shot — "awnings" summons one too, since an awning hangs off it.
  //
  // So the fascia band is now occupied by brick. Nothing in the positive prompt
  // asks for a shopfront, an awning, a fascia or a sign; it asks for a pavement,
  // glass windows, and a brick wall above them. The brief only needs signage
  // "too distant to read", and no signage reads that way reliably.
  'retail-street':
    'a quiet empty pavement in front of large plain glass shop windows, ' +
    'a plain brick wall above the windows, nobody outside, ' +
    'wide empty pavement across the foreground, warm brick tones, soft overcast daylight',

  'stairwell':
    'a concrete staircase with a metal handrail rising to a half landing, ' +
    'nobody around, wide empty floor across the foreground, ' +
    'a tall narrow window on the far wall, warm grey walls, pale concrete floor',

  // Pass one gave a large room with no chairs at all. `conference-audience` only
  // worked once the seats were told to FILL THE FRAME, so that phrasing carries
  // over — "rows of chairs facing a platform" leaves the model free to render the
  // room and skip the rows, which is exactly what it did.
  'townhall':
    'rows of empty chairs filling the frame facing a low platform, ' +
    'a large blank screen on the wall behind the platform, nobody inside, ' +
    'wide empty floor across the foreground, warm grey walls, soft even lighting',

  'warehouse':
    'tall steel racking stacked with wooden pallets and cardboard boxes on both sides ' +
    'of a long aisle receding into the distance, nobody working, ' +
    'wide empty concrete floor across the foreground, pale concrete floor, cool overhead lighting',

  'workshop-table':
    'an empty office workshop room, nobody inside, wide empty floor across the foreground, ' +
    'one plain table beyond the middle of the room with scattered blank cards and markers, ' +
    'warm grey walls, pale grey-green floor, soft daylight',
};

/**
 * Per-key negative additions.
 *
 * The `whiteboard` case is the scene equivalent of the checkerboard trap: the
 * model's prior for "whiteboard" is *whiteboard with writing on it*, so the
 * thing being excluded is the thing the word means. On Gemini that is fought by
 * enumerating artefacts in the positive prompt; here the enumeration belongs in
 * the negative, where it is far more effective.
 */
const SD15_NEGATIVE_EXTRA: Record<string, string> = {
  whiteboard:
    // Devices first. A blank framed rectangle reads as a screen to a flat-design
    // model, and one attempt came back as a monitor-and-phones mockup with fake
    // UI on it rather than a room — a worse failure than the writing this key
    // was already fighting.
    'monitor, computer, screen, display, phone, smartphone, tablet, laptop, device mockup, ' +
    'ui, user interface, dashboard, website, app, chat bubbles, icons, buttons, ' +
    'marker strokes, diagrams, arrows, boxes, grids, sticky notes, post-it notes, magnets, ' +
    'smudges, half-erased ink, pens, markers, erasers, drawings on the board',
  'meeting-room': 'laptops, papers, notebooks, cups, interface, windows, icons, charts, slides, screen glow',
  'office-desk-cluster': 'glowing screens, visible desktop interface, papers everywhere',

  // Round two. `whiteboard-wall` inherits the whiteboard list verbatim — it is the
  // same hazard on a wider wall — and the food/queue terms are the canteen's
  // equivalent: the seed brief's own "more people, more noise" is the prior to beat.
  'whiteboard-wall':
    'monitor, computer, screen, display, phone, smartphone, tablet, laptop, device mockup, ' +
    'ui, user interface, dashboard, website, app, chat bubbles, icons, buttons, ' +
    'marker strokes, diagrams, arrows, boxes, grids, sticky notes, post-it notes, magnets, ' +
    'smudges, half-erased ink, pens, markers, erasers, drawings on the board',
  canteen:
    'people, crowd, queue, diners, staff, trays, plates, bowls, cutlery, food, meals, ' +
    'drinks, menu board, signage, text on the wall',
  'corridor-chat': 'people, crowd, doorway blocked, clutter, signage, text on the walls, exit signs',
  'one-to-one': 'people, laptops, papers, screens, clutter, text on the walls',
  'home-desk': 'people, open laptop, glowing screen, visible interface, clutter, posters with text',

  // Daylight terms first — this key's whole failure mode is that it renders as
  // noon. Naming the specific artefact is what works here, same as the fake UI
  // on the whiteboard: "sun shafts" and "window glare" are what the two rejected
  // revisions actually drew.
  'office-empty-evening':
    'daylight, sunlight, sun shafts, sunbeams, window glare, bright sky, blue sky, ' +
    'clouds, greenery outside, hard shadows, high contrast, people, glowing screens',

  // ---- Round three. Ordered by the hazard each ROOM invites, not by a shared
  // list: the base negative already bans people everywhere, so repeating it here
  // is only worth a slot where the seed brief itself argues for a crowd.
  //
  // Three families:
  //   * anywhere a screen or backdrop appears -> the whiteboard device-mockup trap
  //   * anywhere commerce appears -> brand marks, price tags, legible signage
  //   * anywhere the brief names people -> negate them at the FRONT

  'call-multi':
    'people, faces, crowd, video call grid, participant tiles, webcam thumbnails, ' +
    'ui, user interface, icons, buttons, dashboard, text, glowing screen',
  // Living-room terms lead: pass one returned an armchair facing a television.
  call:
    'living room, lounge, sofa, armchair, television, tv, fireplace, ' +
    'people, glowing screen, visible interface, ui, icons, clutter, text',
  'call-headset-night':
    'daylight, sunlight, bright sky, window glare, hard shadows, high contrast, ' +
    'people, glowing screen, visible interface, text',
  'home-desk-night':
    'daylight, sunlight, bright sky, window glare, hard shadows, high contrast, ' +
    'people, glowing screen, visible interface, text',

  'coffee-shop': 'people, customers, baristas, staff, queue, menu board, chalkboard, signage, text, logos',
  // Both failure modes, in the order they happened: the corridor from pass one,
  // then the whole exterior vocabulary from pass two, which is the more dangerous
  // of the two because a shopfront comes with a shop sign and that is legible text.
  'coffee-shop-window':
    'shopfront, storefront, exterior, facade, street view, awning, canopy, brick wall, ' +
    'shop sign, lettering, letters, words, signage, text, ' +
    'corridor, hallway, radiator, waiting room, office, people, customers, baristas, menu board',

  'conference-audience':
    'stage, platform, lectern, backdrop, curtains, people, crowd, audience, faces, ' +
    'silhouettes, heads, seated figures, text, logos',
  'conference-stage':
    'people, speaker, presenter, audience, text on the backdrop, letters, words, logos, ' +
    'slides, charts, ui, glowing screen',
  townhall: 'people, crowd, audience, faces, seated figures, text, letters, logos, slides, charts',

  // Showroom terms lead on all three. The LoRA has no industrial prior and falls
  // back to the nearest commercial interior it does have — pass one of
  // `factory-floor` came back as a car dealership with a yellow truck, so the
  // thing to suppress is the substitute, not just the people.
  'factory-floor':
    'car dealership, showroom, shopfront, storefront, glass frontage, vehicles, truck, car, ' +
    'saturated colours, people, workers, hi-vis vests, hard hats, signage, warning labels, text, numbers',
  warehouse:
    'car dealership, showroom, shopfront, storefront, vehicles, truck, car, retail shelving, ' +
    'people, workers, forklift driver, hi-vis vests, signage, labels, barcodes, text, numbers',
  'loading-bay':
    'car dealership, showroom, shopfront, storefront, vehicles, truck, car, ' +
    'people, workers, drivers, hi-vis vests, signage, labels, text, numbers',

  'retail-store':
    'people, customers, staff, shoppers, brand logos, product labels, price tags, ' +
    'posters, signage, text, letters, numbers',
  'retail-checkout':
    'kitchen, fitted units, cupboards, oven, cooker, hob, sink, bookcase, bookshelf, books, ' +
    'people, customers, cashier, staff, queue, brand logos, price tags, receipts, ' +
    'signage, text, letters, numbers, glowing screen',
  // A shopfront comes with a shop sign, and a shop sign comes with letterforms —
  // pass one drew a legible-looking name board. The brief's own "signage too
  // distant to read" is the thing to enforce, so the whole typography vocabulary
  // leads and the fascias are asked for blank in the subject.
  'retail-street':
    'shop sign, name board, fascia sign, lettering, letters, words, writing, typography, ' +
    'logos, brand names, numbers, text, ' +
    'people, pedestrians, shoppers, cars, traffic',

  'meeting-room-empty': 'people, laptops, papers, notebooks, cups, glowing screen, interface, charts, slides',
  'meeting-room-glass': 'people, faces, figures behind the glass, reflections of people, text, charts, slides',
  stairwell: 'people, crowd, exit signs, floor numbers, signage, text, letters, clutter',
  // Chased around the house: pass one gave a living room, and once sofas were
  // banned pass two gave a BEDROOM. Banning one wrong room just moves the model
  // to the next wrong room, so every domestic non-kitchen goes in at once.
  'home-kitchen-table':
    'living room, lounge, sofa, couch, armchair, coffee table, television, ' +
    'bedroom, bed, headboard, pillows, wardrobe, bedside table, ' +
    'people, food, meals, plates, clutter, glowing screen, interface, text',
  'workshop-table':
    'people, hands, writing on the cards, marker strokes, diagrams, arrows, sticky notes, ' +
    'text, letters, glowing screen',
};

/**
 * A first-draft condensed subject for a key nobody has translated yet.
 *
 * Deliberately cruder than deriveSubject() in prompt.ts. It takes the title and
 * the first sentence, strips them to comma-separated fragments, and appends the
 * floor clause every scene needs. Same rule as the long version: it is a
 * starting point a person edits, and the CMS refuses to send it while the
 * bracketed marker survives.
 */
export function deriveSd15Subject(scene: SceneRow): string {
  const [setting = 'office', , , light = 'day'] = scene.tags;
  const first = (scene.description ?? '').trim().split(/(?<=\.)\s+/)[0] ?? '';

  const condensed = `${scene.title}, ${first}`
    .toLowerCase()
    .replace(/[.]/g, '')
    // Prose connectives are wasted tokens on a keyword model.
    .replace(/\b(the|a|an|that|which|where|when|of|for|with|and|is|are|it|its)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return (
    `${condensed}, ${setting} interior, ` +
    `${light === 'night' ? 'dim cool low light' : 'soft daylight'}, ` +
    'wide empty floor across the foreground ' +
    '[DRAFT — auto-condensed, not authored. Cut it to about 40 words of concrete nouns: ' +
    'furniture, palette, and what must stay clear at floor level. Then delete this note.]'
  );
}

export function sd15SubjectFor(scene: SceneRow): { subject: string; authored: boolean } {
  const authored = SD15_SUBJECTS[scene.key];
  return authored
    ? { subject: authored, authored: true }
    : { subject: deriveSd15Subject(scene), authored: false };
}

/** Positive prompt: locked prefix, then the subject. */
export function assembleSd15Prompt(subject: string): string {
  return `${SD15_STYLE_PREFIX}, ${subject.trim()}`;
}

/** CLIP's hard ceiling. Past this, the server chunks and adherence falls away. */
export const CLIP_TOKEN_LIMIT = 77;

/**
 * Rough token count for a CLIP prompt.
 *
 * Deliberately approximate — the exact number needs the tokenizer, which lives
 * in Python. CLIP's BPE splits on words and punctuation and averages a little
 * over one token per word for ordinary English, so words + commas × 1.3 is close
 * enough to answer the only question being asked: is this comfortably inside 77,
 * or has it quietly become a two-chunk prompt?
 *
 * This exists because the failure is invisible. A prompt that overflows does not
 * error; it loses whatever sat at the end, and the symptom — a `whiteboard`
 * scene with no whiteboard in it — looks like a model that cannot draw rather
 * than a prompt that was cut in half.
 */
export function estimateSd15Tokens(prompt: string): number {
  const words = prompt.trim().split(/\s+/).filter(Boolean).length;
  const punctuation = (prompt.match(/[,.]/g) ?? []).length;
  return Math.round((words + punctuation) * 1.3);
}

/** Negative prompt: the locked inversion, plus anything this key specifically fears. */
export function assembleSd15Negative(sceneKey: string): string {
  const extra = SD15_NEGATIVE_EXTRA[sceneKey];
  return extra ? `${SD15_NEGATIVE}, ${extra}` : SD15_NEGATIVE;
}

/**
 * 16:9 at a resolution SD 1.5 can actually hold together.
 *
 * SD 1.5 was trained at 512x512 and produces duplicated furniture and twinned
 * doorways as you go further from that area. 768x432 is 0.33 MP against 512x512's
 * 0.26 MP — close enough in total pixels to stay coherent, while being a true
 * 16:9 so `background-size: cover` has nothing to crop. Both dimensions are
 * multiples of 8, which the VAE requires.
 *
 * 1024x576 is tempting and is where the duplication artifacts start in earnest.
 * Upscaling 768x432 later is the better route if the stage wants more pixels.
 */
export const SD15_WIDTH = 768;
export const SD15_HEIGHT = 432;

/**
 * Guidance scale — how hard the sampler is pushed toward the prompt.
 *
 * **This is the 28-step baseline's value. The few-step path uses
 * SD15_FEWSTEP_GUIDANCE below, which is very different and for a measured reason.**
 *
 * 7.5 is the diffusers default and it lost: the first attempt ignored the flat
 * vector instruction entirely in favour of the model's photographic prior. 9.5
 * pushes harder. Going much above ~12 on SD 1.5 produces the blown-out,
 * over-saturated look, which would fight the muted palette this style needs, so
 * this is close to the usable ceiling rather than a value to keep raising.
 *
 * WHAT THAT REASONING MISSED, found later at a fixed seed
 * (tools/sd15/bench-out/results.md): raising guidance does not push toward "flat
 * vector illustration" specifically, it pushes toward the text direction as a
 * whole — and SD 1.5's prior for "office meeting room" is a photograph. At 9.5
 * the photographic prior wins and the style LoRA loses. The flat look this
 * project wants arrives when guidance comes DOWN, not up. Kept at 9.5 only
 * because the 28-step path has never been measured at anything else and a change
 * here would be a guess.
 */
export const SD15_GUIDANCE = 9.5;

/**
 * Guidance for the few-step path, and a deliberate override of the speed LoRA's
 * own recipe. The most load-bearing number in this file.
 *
 * Hyper-SD's non-CFG LoRAs document `guidance_scale=0`, and tools/sd15/server.py
 * encodes that in its RECIPES table. 0 works — it produces genuinely flat rooms —
 * but it switches classifier-free guidance off, and **with CFG off SD15_NEGATIVE
 * does nothing at all.** That is ~55 tokens of prohibitions silently ceasing to
 * apply: no people, no pseudo-text, no isometric floor, no blown-out window
 * behind a figure. The server reports it, but reporting an inert negative prompt
 * is not the same as having one.
 *
 * 1.5 is the cheapest guidance that is still CFG-on. The server's test is
 * `guidance > 1.0`, so 1.5 clears it by the smallest margin that leaves room for
 * float noise — and measured on `whiteboard` and `office-openplan` at a fixed
 * seed, the flat style survives it while the negative prompt comes back to life.
 * 2.5 was also tested and lost: the room got darker and emptier as the
 * photographic prior started to reassert.
 *
 * So the usable window is narrow and this sits deliberately at its bottom edge.
 * If a future scene needs more prompt adherence, the thing to change is the
 * subject or the style-LoRA scale — not this. Raising it walks back toward the
 * photographs.
 */
export const SD15_FEWSTEP_GUIDANCE = 1.5;
