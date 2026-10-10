/**
 * Cover art — one picture per LESSON, and the thing that has to tell a reader
 * what the lesson is about before they have read a word of it.
 *
 * WHAT WENT WRONG. The shelf card's thumbnail was the lesson's opening scene.
 * Scenes are a shared library of thirty empty rooms, reused on purpose, and a
 * lesson almost always opens in an office — so twenty-six lessons resolved to
 * five pictures, eleven of them to the same `office-openplan`. See
 * db/migrations/005-lesson-covers.sql for the counts.
 *
 * The read path was not broken. A scene answers "what room is this frame in",
 * which is a compositing question, and answers it correctly. "What is this
 * lesson about" is a different question, and a cover is a different asset —
 * separate storage prefix, separate column, never composited on, never shared
 * between lessons. Nothing here touches the background pool.
 *
 * ── THE FIRST ATTEMPT FAILED, AND WHY IS THE MOST USEFUL THING IN THIS FILE ──
 *
 * Covers were first authored as SD 1.5 keyword prompts — object metaphors for
 * the lesson's mistake, rendered on the same local GPU that draws the scenes.
 * Three were benched. One landed (three doors, three mismatched handles, for a
 * lesson about three teams shipping three date pickers). Two did not: a ring of
 * chairs "with gaps where people have left" came back as a fully furnished
 * dining room with every chair present, and a stack of envelopes came back as
 * saturated primary-red clutter with pseudo-interface on a monitor.
 *
 * The prompts were then tightened and the real cause was still not the prompts.
 * SD 1.5 is a 2022 model with a 77-token ceiling that MATCHES KEYWORDS RATHER
 * THAN READING INSTRUCTIONS — prompt-sd15.ts is eight hundred lines of working
 * around exactly that. It can draw "an empty meeting room", which is why the
 * scene pool works. It cannot draw "the people who could have answered had
 * already left", because that is a proposition, not a noun. No amount of
 * rewording crosses that gap; it is the ceiling of the model.
 *
 * SO THIS FILE CARRIES TWO SETS OF SUBJECTS, and which one runs is decided by
 * the machine rather than by preference.
 *
 *   COVER_SUBJECTS        prose. The authored intent, and what a prose-reading
 *                         provider would be sent.
 *   COVER_SUBJECTS_SD15   keywords. WHAT ACTUALLY RUNS TODAY.
 *
 * The obvious move was a better local model, and it does not exist for this
 * machine. Every open model that genuinely reads prose carries a large language
 * model as its text encoder — PixArt needs T5-XXL, Sana needs Gemma-2 — at 5-9 GB
 * before the image model is loaded at all. This box has 8 GB of system RAM
 * TOTAL, and STATE.md already measured the outcome when weights spill to the
 * pagefile: not slow, broken. SDXL was ruled out for the same reason and the
 * same number, which is why tools/sdxl-probe/ exists and was never wired up.
 * The binding constraint is system RAM, not the 4 GB of VRAM everyone reaches
 * for first, and it rules out the whole class.
 *
 * WHAT REPLACES A BETTER MODEL IS MORE ROLLS OF A WORSE ONE. Local generation
 * costs only time, so every cover is drawn several times from different seeds
 * and a human keeps the one that reads — see `--variants` in
 * scripts/generate-covers.mjs. Best-of-N on a weak model beats one roll of a
 * model that will not fit, and it is the only lever this hardware leaves.
 *
 * ── WHAT MAKES A COVER READABLE ──
 *
 * Two findings, both from the failed pass:
 *
 *   1. DEPICT THE MOMENT, NOT THE ABSTRACTION. "Survivorship bias" has no
 *      picture. A support inbox where three rows are flagged and hundreds are
 *      not has a picture, and it is the same idea. Every subject below is a
 *      situation someone could photograph, taken from the lesson's own premise.
 *   2. CHARTS AND DIAGRAM SHAPES ARE THE STRONGEST VOCABULARY AVAILABLE. These
 *      lessons are about measurement, and a line that spikes and collapses, a
 *      funnel that narrows, or one bar dwarfing the rest is read instantly by
 *      anyone, in any language, with no text at all. This is what the metaphor
 *      pass was missing: it reached for poetry when the domain already had a
 *      literal visual language. Where a lesson is about a number, the cover
 *      shows the shape of that number.
 *
 * Text stays banned throughout — every model of this generation garbles
 * lettering, and a thumbnail with mangled pseudo-words on it looks broken. The
 * shapes have to carry it, which is why each subject says what shape.
 */

/**
 * The locked style block. Same job as SCENE_STYLE_PREFIX in prompt.ts, and
 * deliberately the same visual world, but not the same text — and the three
 * differences are all consequences of a cover not being a background.
 *
 *   1. NO QUIET BANDS, NO CLEAR LOWER THIRD. Two thirds of the scene prefix is
 *      compositing instruction: keep the floor empty, keep three vertical bands
 *      low-contrast, put the interest in the upper quarter. All of it exists so
 *      a cast cutout can stand in front without colliding with the art. Nothing
 *      is ever composited onto a cover, and carrying those rules over would
 *      force every cover to hide its subject in the top corner.
 *   2. THE SUBJECT IS CENTRED AND CLOSE. A card is ~380 CSS px wide. A room
 *      photographed from across the room is unreadable at that size; a single
 *      arrangement filling the frame is not.
 *   3. SCREEN CONTENT IS ALLOWED, AND IS THE POINT. Scenes ban it outright —
 *      every screen is a blank surface — because the app draws the real thing on
 *      a `device` frame where it is sharp and screen-readable. A cover has no
 *      device frame to defer to, and the chart shape is often the only thing
 *      that says which lesson this is. So charts are permitted and lettering is
 *      not, which is a narrower ban than the scenes' and a deliberate one.
 */
export const COVER_STYLE_PREFIX = `Flat vector editorial illustration, 16:9 landscape. Simple flat colour fill,
clean uniform outlines, no gradients, no photographic texture, no rendered
lighting, no cast shadows. Muted, desaturated palette — warm greys, pale
wood, soft off-white, one restrained accent colour. Calm and uncluttered.

One clear subject, centred and filling most of the frame, seen straight on at
eye level. Plain, simple background behind it. The image must read at the size
of a small card, so: few objects, large shapes, strong silhouettes, and
generous empty space around the subject.`;

/**
 * The prohibitions, phrased positively because the capable providers have no
 * negative prompt — fal takes none at all (see fal.ts), and Gemini's have to be
 * written as instructions. Same reasoning as SCENE_CONSTRAINTS in prompt.ts.
 *
 * `No people` is kept for consistency with every other asset in the project: the
 * cast are hand-drawn cutouts with a locked look, and a generated figure beside
 * them would read as a different character from a different world. A cover shows
 * the situation, never the people in it.
 */
export const COVER_CONSTRAINTS = `No people, no figures, no faces, no hands, no human silhouettes. No text,
letters, numerals, words, handwriting, labels, captions, logos, brand marks,
or legends anywhere in the image — charts and diagrams appear as bare shapes
with no axis labels and no numbers on them. No photorealism, no 3D render, no
isometric or aerial view, no tilt. No harsh light, no lens flare, no depth of
field. Nothing decorative that does not belong to the subject.`;

/**
 * A lesson's stable key, from its title.
 *
 * NOT `lessons.id`. Ids are database identities and survive nothing that
 * rebuilds the table from db/*.sql — re-seeding the curriculum would silently
 * re-point every cover at the wrong lesson, and a wrong picture is a harder
 * failure to notice than a missing one. Titles are the authored, reviewed,
 * git-tracked name of the thing, so they are what the prompts key on.
 */
export function lessonSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/['’]/g, '')          // "aren't there" -> "arent-there", not "aren-t-there"
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * The subject segment, per lesson — the only part that varies.
 *
 * Each is 35-60 words of prose, written from that lesson's own premise, and each
 * one is answerable as "what would a photograph of this lesson's turning point
 * look like". Four rules, all earned:
 *
 *   1. SHOW THE COMPARISON IN ONE FRAME. Almost every lesson here is a mistake
 *      about a comparison — three complaints against the ones that did not
 *      complain, the tool that is faster against the tool that is wired in. If
 *      only one half is in shot, the picture is a still life. Both halves, and
 *      the picture is an argument.
 *   2. WHERE THE LESSON IS ABOUT A NUMBER, DRAW THE NUMBER'S SHAPE. A line that
 *      climbs and collapses. One bar dwarfing a row of others. Two pans of a
 *      balance disagreeing. These are read faster than any object metaphor and
 *      need no caption.
 *   3. SAY WHAT IS BLANK. Ledgers, contracts, screens and tags all carry
 *      lettering in the training data and will grow it back unless the subject
 *      says otherwise in the same breath.
 *   4. NO IMPLIED PEOPLE. `carried`, `poured`, `holding`, `writing` all summon a
 *      hand. Objects stand, rest, hang and lean; nobody is doing anything to
 *      them.
 */
export const COVER_SUBJECTS: Record<string, string> = {
  // ---------------------------------------------------------- Seeing Reality

  // Survivorship. The chart is small and tidy and the empty chairs are
  // overwhelming — the picture has to be mostly the people who are gone.
  'the-users-who-arent-there':
    'A monitor on a desk showing a small, tidy bar chart of survey answers, only a handful ' +
    'of bars, no labels or numbers. Behind and around the desk, rows and rows of empty office ' +
    'chairs stretch back and fill most of the frame — far more empty chairs than there are ' +
    'bars on the chart.',

  // Leading questions. Sameness is the subject, so the six are identical to each
  // other and every mark on them is the same mark.
  'you-asked-until-you-heard-yes':
    'Six identical chairs in a neat row, each with an identical open notepad resting on the ' +
    'seat, and on every single notepad the same single tick mark in the same place. A small ' +
    'voice recorder sits on a low table in front of the row. Nothing distinguishes any one ' +
    'chair from another.',

  // Correlation without causation. The two plants must be indistinguishable or
  // the picture argues the opposite of the lesson.
  'the-feature-that-caused-nothing':
    'Two potted plants on a plain table, exactly the same height, same shape, same number of ' +
    'leaves, impossible to tell apart. A watering can stands beside the left plant. Beside the ' +
    'right plant there is nothing at all. Plain wall behind.',

  // Base rates. The three are the smaller half of the picture on purpose.
  'three-angry-emails':
    'A large screen showing a support inbox as a long column of plain blank rows with no ' +
    'lettering. The top three rows are flagged in muted red. Below them, hundreds of identical ' +
    'unflagged pale grey rows run down and off the bottom of the screen, far too many to count.',

  // -------------------------------------------------------- Why Humans Change

  // Switching cost. The cables are the lesson; the new machine's newness is not.
  'the-faster-tool-nobody-switched-to':
    'Two machines side by side on a workbench. The older one has three thick cables running ' +
    'out of it to other equipment around it, clearly wired into everything. The newer, cleaner ' +
    'machine stands beside it completely unplugged, its own cable still coiled and unused.',

  // Retention decay. A shape everyone can read, and the flat tail has to be long.
  'everyone-loved-it-for-nine-days':
    'A wall-mounted screen showing one simple flat line chart with no labels or numbers: the ' +
    'line climbs steeply, holds a very short peak, then drops away sharply and runs almost ' +
    'flat along the bottom for the rest of the chart. The long flat tail dominates.',

  // --------------------------------------------------------- Decision Making

  // The default effect. Height and position do the work, since a highlight
  // colour would fight the muted palette.
  'eighty-nine-percent-chose-nothing':
    'Three plain pricing cards standing upright on a table, no lettering on any of them. The ' +
    'middle card is larger and raised on a small plinth so it sits well above the others; the ' +
    'two outer cards are smaller and set further back. A soft muted ring surrounds the middle ' +
    'card only.',

  // Choice overload. Identical and too many, spilling past the surface.
  'seven-ways-to-say-no':
    'Seven identical blank pricing cards standing in one long row, every one the same size and ' +
    'the same muted colour, completely indistinguishable from each other. The row is wider than ' +
    'the table it stands on and runs to both edges of the frame.',

  // ------------------------------------------------------------------- Trust

  // The promise against the tail. Three objects, one contradiction.
  'it-says-two-minutes':
    'A screen showing a progress bar barely started, no lettering on it. Beside the screen a ' +
    'small sand timer stands with all its sand already run out. Below, a long queue of identical ' +
    'plain parcels waits, stretching out of the side of the frame.',

  // Recurrence. The crack continuing past the patches is the whole point.
  'the-third-apology':
    'A plain wall with one long crack running across it. Three identical fresh plaster patches ' +
    'have been applied over the same crack, evenly spaced. The crack is still clearly visible ' +
    'running straight through all three patches and continuing past them.',

  // ------------------------------------------------------------ Jobs & Progress

  // Re-cutting the same rows. Same blocks twice, in one frame, or it says nothing.
  'same-rows-different-question':
    'One plain table with the same small set of wooden blocks shown twice. On the left half ' +
    'they lie in a single undifferentiated heap. On the right half the identical blocks are ' +
    'sorted into four clean, clearly separated groups by shape. Same blocks, same number, both halves.',

  // Non-consumption. The laptop has to be visibly the thing NOT being used.
  'the-competitor-with-no-website':
    'A large paper ledger open on a desk, its pages ruled into blank columns with no writing in ' +
    'them, a wooden ruler lying across it and a pot of pencils beside it. A closed laptop is ' +
    'pushed away to the side, unopened and unused. The paper is plainly the tool in use.',

  // ----------------------------------------------------------------- Attention

  // The attention budget. The tooltip must physically cover the button.
  'the-tip-that-worked-and-cost-us':
    'A screen showing one large primary button, and a neat helpful tooltip card overlapping it ' +
    'and covering nearly all of it. The tooltip is prominent and cleanly drawn; the button is ' +
    'barely visible behind it. No lettering on either.',

  // Engagement against value. Two paths, same start and end, wildly different length.
  'forty-percent-more-time':
    'Two screens side by side. The left shows a short straight path drawn from top to bottom. ' +
    'The right shows the same journey drawn as a long winding path that doubles back on itself ' +
    'many times before reaching the same end point. No lettering on either screen.',

  // ------------------------------------------------------------------ Identity

  // The cost is being seen. The display has to be shared and the room has to face it.
  'nobody-turns-on-beginner-mode':
    'A large shared wall display in an open office showing a settings panel with one single ' +
    'toggle switch, clearly visible from anywhere in the room, switched off. A ring of empty ' +
    'desks faces the display. No lettering on the panel.',

  // Dilution. Three vessels so the result of mixing is in shot, not implied.
  'the-tier-that-would-work':
    'Three glass jugs on a plain table. The left jug holds a deep muted amber liquid, the right ' +
    'holds clear water, and the jug between them holds the two combined into a weak, pale, ' +
    'washed-out version of the amber.',

  // -------------------------------------------------------------------- Value

  // The wrong denominator, as the one object that states it without words.
  'six-weeks-for-three-accounts':
    'A two-pan balance scale on a plain table. One pan holds just three small dense blocks and ' +
    'hangs far lower. The other pan holds a tall loose pile of many small light blocks and rides ' +
    'high. The three clearly outweigh the many.',

  // Reference points. The same tag, alone and in company.
  'forty-nine-compared-to-what':
    'Two identical blank price tags hanging from a rail. The left tag hangs alone against empty ' +
    'space with nothing near it. The right tag hangs directly beside a large object of obvious ' +
    'size, so it can be judged against something. No lettering on either tag.',

  // ------------------------------------------------------------------ Systems

  // Displacement. The bucket is in the wrong place and is catching nothing.
  'the-tickets-that-moved':
    'Two pipes running along a ceiling. Under the first, a metal bucket sits catching nothing at ' +
    'all — that pipe is dry. Further along, water runs freely from the second pipe and spreads ' +
    'in a wide puddle across the floor, where no bucket has been placed.',

  // Feedback delay reads as overshoot, so the correction has to visibly overshoot.
  'three-ships-behind':
    'A ship\'s wheel on a stand, turned hard over. Behind it a long path is drawn across the ' +
    'floor as wide swinging zigzags that cross back and forth over a straight guide line again ' +
    'and again, overshooting it every time.',

  // ------------------------------------------------------------ Human Systems

  // Goodhart. The count goes up and the same things come straight back out.
  'nobody-cheated':
    'A tall neat stack of blank unmarked contract folders on a table, growing upward. Directly ' +
    'behind it a revolving door turns, and identical folders are tumbling back out through it ' +
    'onto the floor on the far side. Nothing written on any folder.',

  // Conway's law, and the most literal subject in the file.
  'three-date-pickers':
    'Three identical plain doors side by side in one wall, the same size, the same colour, the ' +
    'same frame. Each door is fitted with a completely different style of handle — a long lever, ' +
    'a round knob, and a straight pull bar. Nothing else in the frame.',

  // ---------------------------------------------------------------- Synthesis

  // Competing hypotheses. One taut rope is the discriminating evidence.
  'three-stories-one-month':
    'Three ropes of different muted colours run in from three different directions across a plain ' +
    'floor and meet at a single knot in the centre of the frame. Two of the ropes lie slack; only ' +
    'one is pulled taut.',

  // Cost of delay. Both halves of the trade in one frame.
  'one-more-cut-of-the-data':
    'A tall stack of blank printed pages on a plain table, still growing. Beside it a candle has ' +
    'burned almost entirely down to its base, wax pooled around it. The stack is tall and the ' +
    'candle is nearly gone.',

  // ------------------------------------------------------------------ Capstone

  // Conflicting instruments. Four needles, four directions, no way to average them.
  'everything-at-once':
    'Four plain round dials mounted together on one panel, each with a single needle and a ' +
    'completely blank face with no markings or numbers. Every needle points in a totally ' +
    'different direction from the others.',

  // Outcome bias. The crooked path has to be the biggest thing in the frame.
  'right-for-the-wrong-reason':
    'A plain round target on a wall, blank with no rings, numbers or markings, with a single ' +
    'dart stuck in its exact centre. A long crooked line traces the dart\'s path across the wall, ' +
    'wandering wildly all over the place before happening to arrive at the middle.',
};

/**
 * The same twenty-six subjects, condensed for SD 1.5. THIS IS THE SET THAT RUNS.
 *
 * WHY BOTH SETS EXIST. Identical reason to `prompt.ts` and `prompt-sd15.ts`
 * already carrying two versions of every scene: the prose above is written for a
 * model that reads instructions, and nothing that reads instructions runs on this
 * machine. A GTX 1050 Ti with 8 GB of system RAM rules out every prose-reading
 * open model — PixArt and Sana both need a T5 or Gemma text encoder of 5-9 GB,
 * and STATE.md already measured what happens when weights page to disk here. So
 * the prose is the AUTHORED INTENT, kept because it is the better statement of
 * what each cover is and because it is what a capable provider would be given;
 * this is the translation for the model that actually draws them.
 *
 * WHAT CHANGED IN THE TRANSLATION, beyond length:
 *
 *   ROOM-SUMMONING PAIRS ARE GONE. `chairs` plus `table` returned a furnished
 *   dining room; `desk` returned a monitor with pseudo-interface on it. Objects
 *   stand on `a plain table` against `a plain wall`, and no subject says `office`
 *   or `desk` unless that is genuinely the thing being drawn.
 *
 *   COLOUR WORDS ARE MUTED ONLY. `deep red` came back saturated primary red, and
 *   `saturated colours` in the negative did not save it: a high-chroma word in the
 *   POSITIVE prompt argues with `muted desaturated palette` from inside the same
 *   sentence, where it wins. `dull`, `muted` and `pale` are the palette available.
 *
 *   ONE ARRANGEMENT, NOT A NARRATIVE. Every subject is a single thing to draw.
 *   `three-date-pickers` — three identical doors, three different handles — came
 *   back right on the first roll, and it is the shortest and least conditional
 *   subject in the set. That is the model this list is written for.
 *
 * AND THE ONE THING WORDS CANNOT BUY: variance is handled by SEEDS. Any single
 * roll lands somewhere between right and a furnished room, so
 * `generate-covers.mjs --variants N` draws each cover several times and a human
 * keeps the one that reads. Local generation is free but for time, which makes
 * best-of-N the cheapest quality lever available and the reason this approach is
 * viable at all.
 */
export const COVER_SUBJECTS_SD15: Record<string, string> = {
  'the-users-who-arent-there':
    'many rows of empty chairs filling the frame, a small screen at the front showing three ' +
    'simple bars, far more chairs than bars, warm grey wall, pale wood floor, soft daylight',

  'you-asked-until-you-heard-yes':
    'six identical chairs in one straight row, an identical open notepad lying on every seat, ' +
    'a small voice recorder on a low stand in front, plain wall behind, soft daylight',

  'the-feature-that-caused-nothing':
    'two identical potted plants on a plain table, exactly the same height, a watering can ' +
    'beside the left plant only, nothing beside the right plant, plain wall, soft daylight',

  'three-angry-emails':
    'a tall screen filled with a long column of plain blank rows, the top three rows dull red, ' +
    'hundreds of pale grey rows below them, plain wall behind, soft daylight',

  'the-faster-tool-nobody-switched-to':
    'two machines on a workbench, the old one with three thick cables running away to other ' +
    'machines, the new clean one unplugged with its cable coiled, plain wall, soft daylight',

  'everyone-loved-it-for-nine-days':
    'a large wall screen showing one simple line chart, the line climbing steeply to a short ' +
    'peak then dropping and running flat along the bottom, no markings, plain wall, soft daylight',

  'eighty-nine-percent-chose-nothing':
    'three blank upright cards on a plain table, the middle card larger and raised high on a ' +
    'block, the two outer cards small and set back, plain wall, soft daylight',

  'seven-ways-to-say-no':
    'seven identical blank upright cards standing in one long row, all the same size and colour, ' +
    'filling the whole width of the frame, plain wall, soft daylight',

  'it-says-two-minutes':
    'a small sand timer with its sand fully run out, a long queue of identical plain parcels ' +
    'stretching away behind it, plain table, plain wall, soft daylight',

  'the-third-apology':
    'a plain wall with one long crack, three identical fresh plaster patches over the same crack, ' +
    'the crack still visible running through all three, soft daylight',

  'same-rows-different-question':
    'one plain table, a loose heap of wooden blocks on the left half, the same blocks in four ' +
    'neat separated groups on the right half, plain wall, soft daylight',

  'the-competitor-with-no-website':
    'a large open paper ledger with blank ruled columns, a wooden ruler across it, a pot of ' +
    'pencils, a closed laptop pushed aside, plain table, plain wall, soft daylight',

  'the-tip-that-worked-and-cost-us':
    'a screen showing one large plain button with a small blank card covering most of it, the ' +
    'button barely visible behind, plain wall, soft daylight',

  'forty-percent-more-time':
    'two screens side by side, the left showing one short straight line, the right showing a long ' +
    'winding line doubling back many times, no markings, plain wall, soft daylight',

  'nobody-turns-on-beginner-mode':
    'a large blank wall display showing one single toggle switch turned off, a ring of empty ' +
    'desks facing it, plain walls, pale floor, soft daylight',

  'the-tier-that-would-work':
    'three glass jugs on a plain table, the left full of muted amber liquid, the right full of ' +
    'clear water, the middle one a weak pale washed-out amber, plain wall, soft daylight',

  'six-weeks-for-three-accounts':
    'a two-pan balance scale on a plain table, three small dense blocks in the low pan, a tall ' +
    'pile of many light blocks in the high pan, plain wall, soft daylight',

  'forty-nine-compared-to-what':
    'two identical blank tags hanging from a rail, the left tag alone in empty space, the right ' +
    'tag hanging beside one large plain box, plain wall, soft daylight',

  'the-tickets-that-moved':
    'two ceiling pipes, an empty metal bucket under the dry first pipe, water running from the ' +
    'second pipe into a wide puddle on the floor with no bucket, plain walls, soft daylight',

  'three-ships-behind':
    'a ship wheel on a stand turned hard over, a long line drawn across the floor in wide ' +
    'swinging zigzags crossing a straight guide line, plain wall, soft daylight',

  'nobody-cheated':
    'a tall neat stack of blank folders on a plain table, a revolving door turning behind it, ' +
    'identical folders tumbling out onto the floor beyond, plain walls, soft daylight',

  // The one that came back right on the first roll. Shortest subject in the set,
  // one arrangement, no conditions. Left exactly as it was benched.
  'three-date-pickers':
    'three identical plain doors side by side, each fitted with a completely different style ' +
    'of door handle, warm grey walls, pale grey-green floor, soft daylight',

  'three-stories-one-month':
    'three ropes of different muted colours running in from three directions across a plain ' +
    'floor, meeting at one knot in the centre, two slack and one pulled taut, soft daylight',

  'one-more-cut-of-the-data':
    'a tall stack of blank paper on a plain table, a candle burned almost to its base beside it ' +
    'with wax pooled around, plain wall, soft daylight',

  'everything-at-once':
    'four plain round dials on one panel, each with a single needle, blank faces with no ' +
    'markings, every needle pointing a different direction, plain wall, soft daylight',

  'right-for-the-wrong-reason':
    'a plain blank round target on a wall with one dart in its exact centre, a long crooked line ' +
    'wandering wildly across the wall toward it, soft daylight',
};

/** The SD 1.5 keyword subject, else the neutral fallback. */
export function coverSubjectSd15For(title: string): { subject: string; authored: boolean } {
  const authored = COVER_SUBJECTS_SD15[lessonSlug(title)];
  return authored
    ? { subject: authored, authored: true }
    : {
        subject:
          'a closed notebook, a pen and a plain mug on a plain table, one small potted plant ' +
          'behind them, plain wall, soft daylight',
        authored: false,
      };
}

/**
 * A cover subject for a lesson nobody has authored one for.
 *
 * WORSE THAN AN AUTHORED SUBJECT, ON PURPOSE. Choosing which moment of a lesson
 * is its picture is the whole job, and it is judgement this cannot do. What it
 * can do is guarantee that a twenty-seventh lesson gets its OWN picture on the
 * day it is published rather than joining eleven others on `office-openplan`,
 * which is the failure this file exists to end.
 *
 * It deliberately does not scrape nouns out of the premise. A premise says
 * "surveys", "interviews" and "churn", and those words draw people in a meeting
 * room — the two things every constraint here spends its budget forbidding. A
 * neutral still life that is definitely right beats a clever one that is
 * probably wrong, and the fix is to author a real subject, not to improve this.
 */
export function deriveCoverSubject(): string {
  return (
    'A closed notebook, a pen and a plain mug arranged on a wide desk, with one small potted ' +
    'plant behind them and a plain wall beyond. Nothing written on anything.'
  );
}

/** The authored subject if there is one, else the neutral fallback. */
export function coverSubjectFor(title: string): { subject: string; authored: boolean } {
  const authored = COVER_SUBJECTS[lessonSlug(title)];
  return authored
    ? { subject: authored, authored: true }
    : { subject: deriveCoverSubject(), authored: false };
}

/**
 * Style, then subject, then prohibitions — the prohibitions last because that is
 * the position a model is least likely to have forgotten them by. Same ordering
 * and same reasoning as `assemblePrompt()` in prompt.ts.
 */
export function assembleCoverPrompt(subject: string): string {
  return `${COVER_STYLE_PREFIX}\n\n${subject.trim()}\n\n${COVER_CONSTRAINTS}`;
}

/**
 * Long enough for the prose above with room to spare, short enough that a
 * runaway subject is caught before it is sent. Mirrors SUBJECT_MAX in prompt.ts.
 */
export const COVER_SUBJECT_MAX = 4000;

/**
 * 768x432, the same 16:9 the scenes use.
 *
 * (Written for the old 16:9 shelf card. The v5 library tile, `.s-tile` in
 * app/site.css, is 16:11, so it trims a little off each side.) A 16:9
 * source filled that card with nothing cropped — which matters more on a centred
 * subject than on a room, because a room survives losing its edges and a single
 * arrangement does not. fal takes this as `landscape_16_9` rather than as pixel
 * dimensions; the numbers are kept here because the card, the scenes and the
 * covers all have to agree on the shape, and one file should say what it is.
 */
export const COVER_WIDTH = 768;
export const COVER_HEIGHT = 432;
