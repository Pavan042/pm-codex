"""Build jobs.json: the whole cast and lesson-01 scenes for tools/cf_batch.py."""
import json, shutil
from pathlib import Path

HERE = Path(__file__).parent
STYLE = ("Modern editorial vector-style illustration with clean confident linework and soft cel shading, "
         "warm muted palette, premium tech company art style")
KEEP = "same illustration style, full body visible head to shoes, centered, plain white background, no text"

CAST = {
    "maya": dict(she="woman", pro="her", outfit="round tortoiseshell glasses, dark hair in a top bun, coral sweater, blue lanyard with white badge, navy chinos, white sneakers"),
    "priya": dict(she="woman", pro="her", outfit="silver asymmetric bob, gold hoop earrings, plum blazer, cream blouse, gold brooch, black wide-leg trousers, black loafers"),
    "sam": dict(she="man", pro="his", outfit="blond swept-up quiff, light blue oxford shirt with rolled sleeves, silver watch, tan chinos, brown belt, brown shoes"),
    "dev": dict(she="man", pro="his", outfit="short curly black hair, stubble, forest green hoodie with white drawstrings, black headphones around his neck, dark blue jeans, white sneakers"),
}
NEW = {
    "sam": "Sam, a white commercial lead in his mid 30s, tall and broad-shouldered, fair skin, swept-up golden blond quiff, clean shaven, light blue oxford shirt with sleeves rolled up and an open collar, silver wristwatch, tan chinos with a brown leather belt, brown leather shoes. Over-confident beaming grin, relaxed stance, arms at his sides",
    "dev": "Dev, a Black software engineer in his late 20s, lanky build, dark brown skin, short curly black hair, light stubble, forest green hoodie with white drawstrings, black over-ear headphones resting around his neck, dark blue jeans, white sneakers. Dry deadpan expression with half-lidded eyes, relaxed stance, arms at his sides",
}
SHARED = {
    "happy": "laughing happily, one hand raised in a friendly wave, eyes closed in a big smile",
    "think": "thinking, one hand on the chin, eyes looking up and to the side, slightly puzzled",
    "shock": "shocked, both hands pressed against the cheeks, eyes wide open, mouth open in surprise",
    "worried": "worried, hands clasped together at the chest, eyebrows raised in the middle, anxious frown",
    "frustrated": "frustrated, one hand on the forehead, eyes squeezed, teeth gritted, the other hand in a fist",
    "proud": "proud and pleased, hands on the hips, chest out, confident closed-mouth smile",
}
SIG = {
    "maya": {"eureka": "has a sudden idea, index finger pointing straight up, eyes bright and wide, excited open smile",
             "determined": "determined, both fists raised in front of the chest, focused resolute expression",
             "skeptical": "skeptical, one eyebrow raised, one hand on the hip, lips pressed to one side, unconvinced"},
    "priya": {"unimpressed": "unimpressed, arms crossed, one eyebrow raised, flat straight mouth, weight on one leg",
              "approving": "approving, giving a thumbs up with one hand, warm closed-eye smile",
              "listening": "listening attentively, head tilted slightly, hands loosely clasped in front, gentle interested smile"},
    "sam": {"pitch": "pitching an idea, both hands making finger guns pointing forward, winking, huge grin, leaning in",
            "shrug": "shrugging, both palms turned up at shoulder height, eyebrows raised, awkward half smile",
            "sheepish": "sheepish and embarrassed, one hand rubbing the back of the head, awkward toothy smile, blushing"},
    "dev": {"deadpan": "completely deadpan, half-lidded unimpressed eyes, flat mouth, hands in the hoodie pocket",
            "facepalm": "facepalming, one hand covering the eyes and forehead, head tilted down, sighing",
            "actually": "making a 'well, actually' point, index finger raised beside the face, eyes closed, smug little smile"},
}
SCENES = {
    "office": "an empty bright open-plan office with large windows and a soft city skyline, rows of desks with monitors, green plants, pendant lamps",
    "meeting": "an empty glass-walled meeting room with a long wooden table, office chairs, and a wall screen showing a simple rising line chart with no words",
    "desks": "an empty cluster of four office desks with monitors, a laptop, coffee mugs and potted plants, warm afternoon light",
    "evening": "the same open-plan office empty at night, a single warm desk lamp glowing, deep blue dusk and city lights through the windows",
    "board": "an empty corner of an office with a large whiteboard covered in sticky notes, arrows and simple boxes without any words, a small round table",
}

# the two masters generated earlier
for name, src in {"maya": "maya-flux-1.png", "priya": "priya-ref.png"}.items():
    dst = HERE / "cast" / name / "neutral.png"
    dst.parent.mkdir(parents=True, exist_ok=True)
    if not dst.exists():
        shutil.copy(HERE / src, dst)

jobs = []
for name, desc in NEW.items():
    jobs.append({"out": f"cast/{name}/neutral.png", "refs": ["cast/maya/neutral.png", "cast/priya/neutral.png"], "seed": 31,
                 "prompt": f"A new, different character drawn in exactly the same illustration style, linework, shading and colour palette as the reference images, but do not copy their faces, hair or clothes. Full body character illustration of a single {CAST[name]['she']} standing alone, centered: {desc}. {STYLE}. Plain white background, whole figure visible head to shoes, no text."})
for name, c in CAST.items():
    for mood, action in {**SHARED, **SIG[name]}.items():
        jobs.append({"out": f"cast/{name}/{mood}.png", "refs": [f"cast/{name}/neutral.png"], "seed": 5,
                     "prompt": f"The same {c['she']} from the reference image, now {action}. Keep {c['pro']} face, skin tone, hair and every item of clothing exactly the same ({c['outfit']}), {KEEP}."})
for key, desc in SCENES.items():
    jobs.append({"out": f"scenes/{key}.png", "refs": ["cast/maya/neutral.png"], "w": 1344, "h": 768, "seed": 9,
                 "prompt": f"A wide interior background illustration of {desc}. No people at all. Drawn in exactly the same illustration style, clean linework, soft cel shading and warm muted palette as the reference image, but do not include the person. Eye-level view with the floor visible across the lower third. No text, no signs, no logos, no readable writing anywhere."})

(HERE / "jobs.json").write_text(json.dumps(jobs, indent=1), encoding="utf-8")
print(len(jobs), "jobs")
