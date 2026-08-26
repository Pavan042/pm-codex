"""Validate a hand-authored or generated lesson against the stored contract.

This is the code-side validator ARCHITECTURE.md puts between the model and
Postgres ("CODE validates — frame kinds · bubble length · cast and scene exist ·
arc shape · card payload schema  <- free"). Written against a hand-authored
lesson first, so M2 has something to be checked by on day one rather than later.

Cast keys, scene keys, moods, positions and frame kinds are read out of
db/*.sql rather than hardcoded here. If the schema's CHECK constraints change
and this file is not updated, it starts failing — which is the point. A
validator with its own private copy of the vocabulary drifts silently.

  python tools/validate_lesson.py content/lessons/001-survivorship-bias.json
"""

import sys, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

BUBBLE_MAX = 140      # ARCHITECTURE.md canonical figures
NARRATION_MAX = 200
FRAMES_MIN, FRAMES_MAX = 12, 20
CARDS_EXACT = 2
NO_SCENE_NEEDED = {"title", "lookahead"}


def read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return f.read()


def check_list(sql, pattern, label):
    m = re.search(pattern, sql, re.S)
    if not m:
        sys.exit(f"could not read {label} out of the schema — pattern failed")
    return set(re.findall(r"'([a-z_]+)'", m.group(1)))


def load_vocabulary():
    schema = read("db/01-schema.sql")
    kinds = check_list(schema, r"kind\s+text not null check \(kind in\s*\((.*?)\)\)", "frame kinds")
    moods = check_list(schema, r"cast_poses[\s\S]*?mood\s+text not null check \(mood in\s*\((.*?)\)\)", "moods")
    positions = check_list(schema, r"position\s+text not null check \(position in \((.*?)\)\)", "positions")
    arcs = check_list(schema, r"arc_type\s+text check \(arc_type in\s*\((.*?)\)\)", "arc types")

    scenes = set(re.findall(r"^\s*\(\d+,\s*'([a-z0-9-]+)'", read("db/03-seed-scenes.sql"), re.M))
    cast = set(re.findall(r"^\s*\(\d+,\s*'([a-z]+)'", read("db/04-seed-cast.sql"), re.M))
    return kinds, moods, positions, arcs, scenes, cast


def validate(path):
    kinds, moods, positions, arcs, scenes, cast = load_vocabulary()
    doc = json.load(open(path, encoding="utf-8"))
    errs, warns = [], []
    E, W = errs.append, warns.append

    lesson = doc.get("lesson", {})
    if lesson.get("arc_type") not in arcs:
        E(f"lesson.arc_type {lesson.get('arc_type')!r} not in {sorted(arcs)}")
    # difficulty is the catalogue's depth filter. Checked against the schema's
    # own CHECK regex rather than a copy of it, for the same reason the
    # vocabularies above are read out of the SQL: a private duplicate drifts.
    # Warned about rather than errored on when absent, because the column is
    # nullable and the idea inbox has lessons that are not placed yet.
    diff_re = re.search(r"difficulty\s+text check \(difficulty ~ '(.*?)'\)", read("db/01-schema.sql"))
    difficulty = lesson.get("difficulty")
    if difficulty is None:
        W("lesson.difficulty is unset — the catalogue's depth filter cannot place it")
    elif diff_re and not re.match(diff_re.group(1), difficulty):
        E(f"lesson.difficulty {difficulty!r} does not match the schema's {diff_re.group(1)}")

    if lesson.get("premise_protagonist") not in cast:
        E(f"lesson.premise_protagonist {lesson.get('premise_protagonist')!r} is not a seeded cast member")
    if not lesson.get("premise_situation"):
        E("lesson.premise_situation is empty — it is the review unit (M6)")

    frames = doc.get("frames", [])
    if not FRAMES_MIN <= len(frames) <= FRAMES_MAX:
        E(f"{len(frames)} frames; ARCHITECTURE says {FRAMES_MIN}-{FRAMES_MAX}")

    ordinals = [f.get("ordinal") for f in frames]
    if ordinals != list(range(1, len(frames) + 1)):
        E(f"ordinals must be 1..{len(frames)} contiguous; got {ordinals}")

    seen_kinds = set()
    for f in frames:
        o = f.get("ordinal")
        k = f.get("kind")
        seen_kinds.add(k)
        if k not in kinds:
            E(f"frame {o}: kind {k!r} is not in the closed vocabulary {sorted(kinds)}")
            continue

        if k not in NO_SCENE_NEEDED and not f.get("scene"):
            E(f"frame {o} ({k}): no scene — only {sorted(NO_SCENE_NEEDED)} may omit one")
        if f.get("scene") and f["scene"] not in scenes:
            E(f"frame {o}: scene {f['scene']!r} is not in the seeded index")

        m = f.get("meter")
        if m is not None and not -20 <= m <= 20:
            E(f"frame {o}: meter {m} outside -20..20")

        narr = f.get("narration")
        if narr and len(narr) > NARRATION_MAX:
            E(f"frame {o}: narration {len(narr)} chars > {NARRATION_MAX}")

        # ---- cast ----
        used_pos, members = set(), set()
        for c in f.get("cast", []):
            if c.get("member") not in cast:
                E(f"frame {o}: cast member {c.get('member')!r} does not exist")
            if c.get("mood") not in moods:
                E(f"frame {o}: mood {c.get('mood')!r} not in {sorted(moods)}")
            p = c.get("position")
            if p not in positions:
                E(f"frame {o}: position {p!r} not in {sorted(positions)}")
            if p in used_pos:
                E(f"frame {o}: two cast members share position {p!r} (M2 R4.1 forbids it)")
            used_pos.add(p)
            members.add(c.get("member"))

        # ---- bubbles ----
        # AT MOST TWO, AND NEVER TWICE FROM ONE SPEAKER. This is a renderer
        # limit, not a style preference. lesson-reader.tsx collects bubbles with
        # `wrap.querySelector('.bubble')` — singular, one per cast member — and
        # its separation pass destructures exactly two. A third bubble, or a
        # second from the same speaker, is never positioned at all: it falls to
        # the CSS default and lands on top of another one.
        #
        # It fails silently and it looks like a layout bug rather than a content
        # one, which is why it belongs here. Caught on lesson 25 frame 10, where
        # a maya/sam/maya exchange rendered as three overlapping boxes.
        #
        # A back-and-forth needs two frames. That is also better comics.
        bubs = f.get("bubbles", []) or []
        if len(bubs) > 2:
            E(f"frame {o}: {len(bubs)} bubbles — the renderer positions at most 2. Split the exchange across two frames")
        speakers = [b.get("speaker") for b in bubs]
        if len(speakers) != len(set(speakers)):
            dupe = next(s for s in speakers if speakers.count(s) > 1)
            E(f"frame {o}: {dupe!r} speaks twice in one frame — only the first bubble is positioned. Use a second frame")

        for b in f.get("bubbles", []):
            t = b.get("text", "")
            if len(t) > BUBBLE_MAX:
                E(f"frame {o}: bubble {len(t)} chars > {BUBBLE_MAX} — {t[:40]!r}...")
            if b.get("kind") not in ("speech", "thought"):
                E(f"frame {o}: bubble kind {b.get('kind')!r} must be speech or thought")
            # M5: a bubble whose speaker is not on screen is a data error.
            if b.get("speaker") not in members:
                E(f"frame {o}: bubble speaker {b.get('speaker')!r} is not in this frame's cast")

        # ---- per-kind payload ----
        p = f.get("payload", {})
        if k == "title" and not (p.get("title") and p.get("kicker")):
            E(f"frame {o}: title frame needs kicker + title")
        if k == "principle":
            if not p.get("title") or not p.get("body"):
                E(f"frame {o}: principle needs title + body")
        if k == "framework":
            if not p.get("name") or not p.get("rungs"):
                E(f"frame {o}: framework needs name + rungs")
        if k == "quiz":
            opts = p.get("options", [])
            if not p.get("question"):
                E(f"frame {o}: quiz needs a question")
            if len(opts) < 2:
                E(f"frame {o}: quiz needs >= 2 options")
            if sum(1 for x in opts if x.get("correct")) != 1:
                E(f"frame {o}: quiz must have exactly one correct option")
            for x in opts:
                if not x.get("feedback"):
                    E(f"frame {o}: option {x.get('key')} has no feedback — every option needs one")
        if k == "lookahead" and not p.get("text"):
            E(f"frame {o}: lookahead needs text")

    # ---- no semicolons in authored prose ----
    # Not a style rule. Every string here ends up inside a single-quoted literal
    # in the SQL that lesson_to_sql.py emits, and the Supabase SQL Editor cuts a
    # statement at a semicolon WITHOUT respecting string literals. A semicolon in
    # a sentence therefore splits the insert, and whatever follows is parsed as
    # SQL — lesson 3 shipped "Users chose the feature; you did not assign it" and
    # the editor answered `ERROR: 42P01: relation "two" does not exist`, having
    # reached "...accounts into two groups..." as bare SQL.
    #
    # The SQL is valid; it is the editor that is wrong. But the editor is how
    # every lesson reaches the database, so this is a hard error. An em dash, a
    # comma or a full stop reads the same and costs nothing.
    def prose(node, path="") :
        """Every authored string that will be embedded in the generated SQL."""
        if isinstance(node, str):
            yield path, node
        elif isinstance(node, dict):
            for k, v in node.items():
                yield from prose(v, f"{path}.{k}" if path else k)
        elif isinstance(node, list):
            for i, v in enumerate(node):
                yield from prose(v, f"{path}[{i}]")

    for scope in ("frames", "revision_cards", "lesson"):
        for path, text in prose(doc.get(scope), scope):
            if ";" in text:
                E(f"semicolon in {path}: {text[:60]!r}… — it splits the INSERT in "
                  f"the Supabase SQL Editor. Use an em dash, comma or full stop")

    cards = doc.get("revision_cards", [])
    if len(cards) != CARDS_EXACT:
        E(f"{len(cards)} revision cards; ARCHITECTURE says exactly {CARDS_EXACT}")
    for i, c in enumerate(cards, 1):
        if not c.get("front") or not c.get("back"):
            E(f"revision card {i} is missing front or back")

    meta = doc.get("meta", {})
    for key in ("concepts_introduced", "situation_summary"):
        if not meta.get(key):
            E(f"meta.{key} is empty — the memory layer reads it (M2 R3.1)")

    if frames and frames[0].get("kind") != "title":
        W("frame 1 is not a title frame")
    if frames and frames[-1].get("kind") != "lookahead":
        W("last frame is not a lookahead")
    unused = kinds - seen_kinds
    if unused:
        W(f"frame kinds never used: {sorted(unused)} (fine for a real lesson, "
          f"but this one is also the renderer fixture)")

    return errs, warns


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    total = 0
    for path in sys.argv[1:]:
        errs, warns = validate(path)
        print(f"\n{os.path.basename(path)}")
        for w in warns:
            print(f"  WARN   {w}")
        for e in errs:
            print(f"  ERROR  {e}")
        if not errs:
            print("  PASS   valid against the stored contract")
        total += len(errs)
    sys.exit(1 if total else 0)
