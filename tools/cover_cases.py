"""
The four cover prompts every candidate model is judged on, and the results so far.

WHY A SHARED FILE. These inputs started inside the PixArt bench and were imported
from there by the SDXL and Z-Image benches, which meant deleting a rejected model
would have broken the benches for the models still in the running. The inputs are
not the property of any one candidate — they are the test — so they live here and
the model-specific runners import them.

THE FOUR ARE ALL COVERS SD 1.5 FAILED, on purpose. Nothing easy is included:
`three-date-pickers` (three identical doors, three different handles) already
works on SD 1.5 and would flatter any result. Each case below turns on a quantity,
an absence or a comparison — the three things a bag-of-words encoder cannot
represent — because that is the failure this whole search is trying to fix. See
web/src/lib/images/prompt-cover.ts for how the covers got here.

────────────────────────────────────────────────────────────────────────────────
RESULTS, and they separate on ONE property: what encodes the prompt.

    model         encoder                    steps  s/img  score
    SD 1.5        CLIP, 77 tokens              8      80    0 / 4
    SDXL base     CLIP x2, 77 tokens          30     215    0 / 4
    PixArt-Sigma  T5-XXL, real sentences      20     310    1 clean, 2 partial, 1 fail

NOT SIZE, NOT RECENCY, NOT QUALITY. SDXL is newer than SD 1.5, three times the
parameters, and produced by far the best-LOOKING images of the three — flat,
muted, close to the house style without any LoRA at all. It scored the same zero.
Asked for "a two-pan balance scale" it drew FRYING PANS ON A STOVE, which is a
bag-of-words failure in its purest form and is worth remembering before anyone
proposes a bigger CLIP model as the answer.

PixArt was the only model to produce a correct composition at all: rows of empty
chairs behind a monitor showing a small bar chart, with the chairs visibly
outnumbering the bars. Neither CLIP model reached that at any seed. It also
showed very high seed variance — `three-angry-emails` went from meaningless
horizontal lines to a recognisable flagged inbox between two seeds — and it lost
on the axis it was always going to lose on: an off-brand line-art-on-white
register, with no LoRA ecosystem to correct it, against a style lock STATE.md
calls mandatory. Its weights were deleted after the run; this paragraph is what
was kept.

TWO CONSTRAINTS THAT DISQUALIFY MODELS BEFORE THEY ARE BENCHED, both learned the
expensive way:

  GUIDANCE-DISTILLED MODELS HAVE NO NEGATIVE PROMPT. At guidance 1.0 there is no
  negative branch to subtract, so the negative is inert whatever it says. This
  project enforces "no people, no text, no lettering" almost entirely through the
  negative. It rules out SDXL-Lightning and FLUX.1-schnell, and STATE.md records
  the same trap for SD 1.5's Hyper-SD speed LoRAs. Always check, and state the
  answer rather than assuming it.

  THE LICENCE HAS TO ALLOW A LIVE SITE. FLUX.1-dev has the best adherence on the
  shortlist and is non-commercial, so it is not a candidate here.
────────────────────────────────────────────────────────────────────────────────
"""

# The locked style block, trimmed to one paragraph. The full prefix lives in
# web/src/lib/images/prompt-cover.ts; a bench is asking whether the SUBJECT
# survives, so style is held constant and kept short.
STYLE = (
    "Flat vector editorial illustration. Simple flat colour fill, clean uniform outlines, "
    "no gradients, no shading, no photographic texture. Muted desaturated palette of warm "
    "greys, pale wood and soft off-white. One clear subject, centred, seen straight on at "
    "eye level, with generous empty space around it. "
)

NEGATIVE = (
    "photograph, 3d render, realistic, gradient, glossy, reflection, cast shadow, "
    "text, letters, numbers, words, labels, logo, watermark, signage, "
    "people, person, figure, face, hands, crowd, clutter, busy, saturated colours"
)

CASES = {
    # Quantity comparison. SD 1.5 returned a lobby with a single chair, twice;
    # SDXL returned a desk with no chairs at all. PixArt got this one right.
    "the-users-who-arent-there": (
        "A monitor on a desk showing a small, tidy bar chart of survey answers, only a "
        "handful of bars, no labels or numbers. Behind and around the desk, rows and rows "
        "of empty office chairs stretch back and fill most of the frame — far more empty "
        "chairs than there are bars on the chart."
    ),
    # A ratio: three against hundreds, where the three must be the SMALLER half of
    # the picture. Note for rewrites: "a long column of plain blank rows" is what
    # made PixArt draw abstract horizontal lines on one seed — the phrase reads as
    # an instruction to draw marks rather than to draw a screen.
    "three-angry-emails": (
        "A large screen showing a support inbox as a long column of plain blank rows with "
        "no lettering. The top three rows are flagged in muted red. Below them, hundreds of "
        "identical unflagged pale grey rows run down and off the bottom of the screen, far "
        "too many to count."
    ),
    # Inverted weight: the picture has to contradict the intuition that many
    # outweighs few, which IS the lesson. This is the case that produced SDXL's
    # frying pans.
    "six-weeks-for-three-accounts": (
        "A two-pan balance scale on a plain table. One pan holds just three small dense "
        "blocks and hangs far lower. The other pan holds a tall loose pile of many small "
        "light blocks and rides high. The three clearly outweigh the many."
    ),
    # A NAMED CHART SHAPE, testing whether a model can draw a described curve
    # rather than a generic chart. Half the cover set leans on this vocabulary, so
    # a model that fails here fails widely.
    "everyone-loved-it-for-nine-days": (
        "A wall-mounted screen showing one simple flat line chart with no labels or "
        "numbers: the line climbs steeply, holds a very short peak, then drops away sharply "
        "and runs almost flat along the bottom for the rest of the chart. The long flat tail "
        "dominates."
    ),
}
