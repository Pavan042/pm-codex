"""Build covers.json: one illustrated cover per published lesson.

Each cover is the lesson's people at its key moment with one story prop, drawn on plain
white so tools/cutout.py can lift it onto the topic colour in the library tile.
Lesson slugs match lessonSlug() so publish can name files by lesson.
"""
import json
from pathlib import Path

HERE = Path(__file__).parent
WHO = {"maya": "Maya, the woman with glasses, a hair bun, coral sweater and lanyard",
       "priya": "Priya, the woman with a silver bob and plum blazer",
       "sam": "Sam, the blond man in a light blue shirt and tan chinos",
       "dev": "Dev, the man in a green hoodie with headphones around his neck"}
COVERS = [
    ("the-users-who-arent-there", "dev", "Maya holds a clipboard survey and looks puzzled at a row of three empty office chairs beside her; Dev stands behind, raising a finger with a question"),
    ("you-asked-until-you-heard-yes", "priya", "Maya smiles hopefully holding up a big question-mark card while six cartoon thumbs-up hands rise around her; Priya watches with arms crossed and one eyebrow raised"),
    ("the-feature-that-caused-nothing", "dev", "Maya proudly presents a shiny new kanban board on a stand while beside it a large line chart stays perfectly flat; Dev shrugs"),
    ("three-angry-emails", "sam", "Sam looks alarmed holding up three red envelopes with angry scribble marks while Maya calmly looks at a huge pile of plain happy envelopes"),
    ("the-faster-tool-nobody-switched-to", "sam", "Maya holds up a gleaming stopwatch while a neat stack of cardboard moving boxes sits untouched beside her; Sam scratches his head"),
    ("everyone-loved-it-for-nine-days", "priya", "Maya looks worried at a wall calendar with nine days crossed out, holding a wilting flower; Priya stands beside her thoughtfully"),
    ("eighty-nine-percent-chose-nothing", "sam", "Maya points at a large toggle switch already set to on, while Sam stands confidently in front of it with a big grin"),
    ("seven-ways-to-say-no", "sam", "Maya stands behind a closed gate made of seven bars while Sam tries to push it open with both hands"),
    ("it-says-two-minutes", "dev", "Maya holds a large friendly progress bar while Dev holds up a slow sand hourglass, both looking at each other"),
    ("the-third-apology", "priya", "Maya holds a neatly written long letter while a frustrated cartoon customer silhouette walks away in the background; Priya looks concerned"),
    ("same-rows-different-question", "sam", "Maya rearranges colourful blocks from three equal stacks into three very different stacks while Sam watches surprised"),
    ("the-competitor-with-no-website", "sam", "Sam proudly holds a big checklist full of ticks while Maya points at an empty chair labelled with nothing beside a closed door"),
    ("the-tip-that-worked-and-cost-us", "priya", "Maya holds a bright lightbulb in one hand and a falling arrow sign in the other, looking torn; Priya looks thoughtful"),
    ("forty-percent-more-time", "dev", "Maya looks at a giant clock that is growing while a small stack of export folders shrinks beside it; Dev raises an eyebrow"),
    ("nobody-turns-on-beginner-mode", "dev", "Maya points at a big friendly switch on a wall that nobody has touched, covered in a cobweb; Dev looks deadpan"),
    ("the-tier-that-would-work", "sam", "Maya balances a small coin and a golden crown on a seesaw scale while Sam leans on it eagerly"),
    ("six-weeks-for-three-accounts", "sam", "Maya stands with a huge tower of six calendar pages next to three tiny trophies while Sam beams proudly"),
    ("forty-nine-compared-to-what", "priya", "Maya holds a magnifying glass up to a price tag while Priya points at a rising arrow"),
    ("the-tickets-that-moved", "priya", "Maya pushes a pile of support tickets that slides into a different room labelled with nothing, where a queue forms; Priya looks surprised"),
    ("three-ships-behind", "dev", "Three small paper boats sail in a line on a blue ribbon while Maya looks back at the last one through a telescope; Dev holds a calendar"),
    ("nobody-cheated", "sam", "Sam celebrates with a trophy while behind him a leaky bucket drips customers; Maya looks at the drips worried"),
    ("three-date-pickers", "dev", "Maya holds three slightly different calendars side by side looking bemused while Dev facepalms"),
    ("three-stories-one-month", "priya", "Maya stands at a fork where three paths go in different directions, each with a different signpost with no words; Priya points at one"),
    ("one-more-cut-of-the-data", "dev", "Maya slices a giant pie chart into smaller and smaller pieces with a knife while Dev holds up a small simple box marked with a tick"),
    ("everything-at-once", "sam", "Maya juggles four different objects, an envelope, a clipboard, a warning triangle and a clock, while Sam watches nervously"),
    ("right-for-the-wrong-reason", "priya", "Maya hits a bullseye on a target while her arrow came from a completely different direction; Priya looks on with a knowing smile"),
]
STYLE = ("in exactly the same flat illustration style as the reference images: bold clean dark outlines, flat colour fills with soft cel shading, "
         "warm muted palette. Keep each person looking exactly like their reference image")
jobs = []
for slug, other, moment in COVERS:
    jobs.append({
        "out": f"covers/{slug}.png", "refs": ["cast/maya/neutral.png", f"cast/{other}/neutral.png"], "w": 1024, "h": 640, "seed": 21,
        "prompt": (f"A storybook cover illustration with {WHO['maya']}, and {WHO[other]}. {moment}. {STYLE}. "
                   "Figures shown from the knees up, centered, large in frame. Isolated on a plain pure white background with no room, no floor and no scenery. "
                   "No text, no letters, no numbers, no logos."),
    })
(HERE / "covers.json").write_text(json.dumps(jobs, indent=1), encoding="utf-8")
print(len(jobs), "cover jobs")
