"""
Tune the few-step background to sit under the vector cast.

THE TARGET IS NOT "NICE", IT IS "MATCHES THE CUTOUTS". assets/cast-prompts.md
locks the cast style, and the backgrounds have to agree with it:

    Clean uniform 3px dark outline. Simple flat colour fill, no gradients, no
    shading beyond one soft tone for form. ... not cartoonish or childlike —
    an adult professional, not a mascot.

Look at assets/cutouts-trimmed/sam/neutral.png and three things stand out that
the current background prompt does not ask for:

  1. THE CUTOUTS ARE LIGHT AND HIGH-KEY. The 28-step baseline produces dark
     photographic rooms. A pale-blue figure on a dark grey room reads as pasted
     on no matter how good either half is.
  2. THE CUTOUTS HAVE CRISP DARK OUTLINES. The current prefix asks for "thin
     outlines"; the cast has bold uniform ones. A background with no line work
     under a figure with heavy line work looks like two different media.
  3. THE PALETTE IS MUTED AND COOL — pale blue, navy, one warm brown accent.
     The flattest bench images came out saturated mint-teal, which competes.

WHY THIS IS A SEPARATE SCRIPT FROM bench.py: that one answered "how fast", at a
fixed prompt, and it is worth being able to re-run unchanged. This one answers
"does it match", and the axes are different — style LoRA, its scale, the prefix
wording, and guidance.

THE GUIDANCE ROWS ARE THE INTERESTING ONES. bench.py established that guidance 0
gives flat style and a dead negative prompt, while guidance 7.5 gives a
photograph and a live one. Nobody tested BETWEEN those. `cfg_on` in server.py is
`guidance > 1.0`, so guidance 1.5 is the cheapest possible CFG — enough to
reactivate the negative prompt, maybe too little to summon the photographic
prior. If that works it is strictly better than either end.

Run it (server must be up):
    tools\\sd15\\.venv\\Scripts\\python.exe tools\\sd15\\tune_style.py
"""

import argparse
import base64
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import bench  # noqa: E402  - reuses its HTTP helpers, subjects and negative prompt

OUT_DIR = Path(__file__).parent / "tune-out"

# The bench winner: flat fills at 1.8x the baseline's speed. Held fixed so this
# sweep varies style and nothing else.
SPEED_LORA = "Hyper-SD15-8steps-lora.safetensors"

# ---------------------------------------------------------------------------
# Prefix variants. `current` is what prompt-sd15.ts ships today; the others are
# built from the cast prefix's own vocabulary, because the cast file is the
# authority on what this world looks like and reusing its words is more likely to
# land in the same place than inventing new ones.
# ---------------------------------------------------------------------------
PREFIXES = {
    "current": (
        "flat vector illustration, flat design, flat colour fill, thin outlines, muted palette, "
        "straight-on eye level view, wall and floor visible, empty room"
    ),
    # Adds the three things the cutouts have and the current prefix omits: dark
    # outlines, an explicit no-gradient rule, and a light high-key palette.
    "cast": (
        "flat vector illustration, clean uniform dark outlines, simple flat colour fill, "
        "no gradients, no shading, muted desaturated palette, soft pale colours, bright and light, "
        "straight-on eye level view, wall and floor visible, empty room"
    ),
    # Pushes the line work harder still. If `cast` is close but soft, this says
    # whether more outline vocabulary helps or tips into cartoon.
    "cast-bold": (
        "flat vector illustration, bold clean dark outlines, crisp line art, flat colour fill, "
        "no gradients, no texture, no shading, muted pale palette, light and airy, off-white walls, "
        "straight-on eye level view, wall and floor visible, empty room"
    ),
    # `cast` MINUS THE PALETTE WORDS, which rows C-I measured to be inert. Every
    # row asked for "muted desaturated palette, soft pale colours, bright and
    # light" and every row returned a dark saturated teal wall — because at
    # guidance 0-2.5 the text barely steers at all, so palette adjectives cost
    # ~11 tokens and buy nothing. `cast` runs ~46 tokens against CLIP's 77, so
    # prefix + a ~40-token subject chunks; this one fits in a single chunk.
    #
    # The hypothesis is that dropping proven-dead tokens is free. It might not be:
    # a token with no visible effect on the wall colour is not necessarily a token
    # with no effect on anything, and "flat colour fill" and "soft pale colours"
    # may be reinforcing each other. That is what this row is for.
    "cast-trim": (
        "flat vector illustration, clean uniform dark outlines, simple flat colour fill, "
        "no gradients, no shading, straight-on eye level view, wall and floor visible, empty room"
    ),
}

FLAT = "flat-illustration.safetensors"
FLLU = "fllustration-v1.safetensors"

# ---------------------------------------------------------------------------
# The matrix, written out rather than generated as a full cross product — a
# cross product here would be 54 runs at ~95s, and most of the cells answer
# nothing. Each row below exists to isolate one variable against row 1.
# ---------------------------------------------------------------------------
MATRIX = [
    # (label,                  style lora, scale, prefix,      guidance override)
    ("A-bench-reference",      FLAT, 0.7, "current",   None),   # reproduces the bench winner
    ("B-flat-scale-1.0",       FLAT, 1.0, "current",   None),   # does more style LoRA help?
    ("C-cast-prefix",          FLAT, 0.7, "cast",      None),   # does the prefix alone help?
    ("D-cast-prefix-1.0",      FLAT, 1.0, "cast",      None),   # both together
    ("E-cast-bold-1.0",        FLAT, 1.0, "cast-bold", None),   # harder line vocabulary
    ("F-fllu-cast-0.7",        FLLU, 0.7, "cast",      None),   # the other style LoRA
    ("G-fllu-cast-1.0",        FLLU, 1.0, "cast",      None),
    # Guidance between 0 and 7.5. `cfg_on` is `guidance > 1.0`, so 1.5 is the
    # cheapest CFG that revives the negative prompt.
    ("H-cast-1.0-g1.5",        FLAT, 1.0, "cast",      1.5),
    ("I-cast-1.0-g2.5",        FLAT, 1.0, "cast",      2.5),
    ("J-fllu-cast-1.0-g2.5",   FLLU, 1.0, "cast",      2.5),
    # ---- Confirmation rows, added after H won on `whiteboard` -----------------
    # H is one image on one key. Two ways it could be a fluke rather than a
    # finding, and both are cheap to check:
    #   K  the same config, judged again — run this with --key office-openplan to
    #      ask whether H generalises or whether `whiteboard` got lucky. Shipping a
    #      default tuned on a single key is how you find out in production.
    #   L  H minus the inert palette words. Fits one CLIP chunk instead of two.
    ("K-confirm-H",            FLAT, 1.0, "cast",      1.5),
    ("L-cast-trim-g1.5",       FLAT, 1.0, "cast-trim", 1.5),
]


def prompt_with(prefix_key: str, scene_key: str) -> str:
    return f"{PREFIXES[prefix_key]}, {bench.SUBJECTS[scene_key]}"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--key", default="whiteboard", choices=list(bench.SUBJECTS))
    ap.add_argument("--seed", type=int, default=bench.DEFAULT_SEED)
    ap.add_argument("--only", nargs="*", help="run just these labels (prefix match)")
    args = ap.parse_args()

    try:
        health = bench.get_json("/health")
    except Exception as exc:  # noqa: BLE001
        print(f"Cannot reach the server at {bench.HOST} ({type(exc).__name__}: {exc}).")
        return 1

    installed = set(health.get("loras") or [])
    if SPEED_LORA not in (health.get("speed_loras") or []):
        print(f"{SPEED_LORA} is not installed. Run fetch_loras.py and restart the server.")
        return 1

    rows = [r for r in MATRIX if not args.only or any(r[0].startswith(p) for p in args.only)]
    # A style LoRA named in the matrix but absent from disk would otherwise fail
    # ten minutes into the run.
    for label, style, _, _, _ in rows:
        if style not in installed:
            print(f"{label}: style LoRA {style} is not in loras/ — {sorted(installed)}")
            return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print(f"[tune] {args.key} · seed {args.seed} · {SPEED_LORA} · {len(rows)} runs\n")

    results = []
    started_all = time.time()

    for i, (label, style, scale, prefix_key, guidance) in enumerate(rows, 1):
        print(f"[tune] {i}/{len(rows)}  {label} … ", end="", flush=True)
        payload = {
            "prompt": prompt_with(prefix_key, args.key),
            "negative_prompt": bench.negative_for(args.key),
            "width": 768,
            "height": 432,
            "seed": args.seed,
            "lora": style,
            "lora_scale": scale,
            "speed_lora": SPEED_LORA,
            # Only sent when the row is deliberately testing a guidance other than
            # the recipe's. Omitting it is what lets the recipe apply.
            **({"guidance": guidance} if guidance is not None else {}),
        }
        body, error = bench.post_generate(payload)
        if error:
            print(f"FAILED ({error[:80]})")
            results.append({"label": label, "file": None, "error": error, "style": style,
                            "scale": scale, "prefix": prefix_key})
            continue

        # The KEY IS IN THE FILENAME. It was not at first, and with a second key
        # added for the confirmation rows that would have silently overwritten the
        # first key's PNGs with the second's under the same label — the exact
        # failure this whole script exists to avoid, since the comparison would
        # then be between two images that are not what their labels say.
        path = OUT_DIR / f"{args.key}--{label}.png"
        path.write_bytes(base64.b64decode(body["image_base64"]))
        neg = body["negative_prompt_applied"]
        print(f"{body['seconds']}s  g{body['guidance']}  neg {'on' if neg else 'OFF'}")
        results.append({
            "label": label, "file": str(path), "error": None, "style": style, "scale": scale,
            "prefix": prefix_key, "guidance": body["guidance"], "seconds": body["seconds"],
            "negative_applied": neg,
        })

    total = time.time() - started_all

    # Reuse the bench's sheet builder by shaping rows the way it expects.
    sheet_rows = [
        {
            "key": args.key, "file": r["file"], "style": r["style"],
            "variant": f"{r['label']} {r['style'].split('.')[0][:12]}@{r['scale']} {r['prefix']}",
            "steps": 8, "guidance": r.get("guidance", "-"), "seconds": r.get("seconds", "-"),
            "negative_applied": r.get("negative_applied"),
        }
        for r in results
    ]
    sheet = OUT_DIR / f"tune-{args.key}.png"
    if bench.contact_sheet(sheet_rows, args.key, sheet):
        print(f"\n[tune] wrote {sheet}")

    lines = [
        f"# Background style tuning — {args.key}",
        "",
        f"- Speed LoRA held fixed at `{SPEED_LORA}` (8 steps, the bench winner)  ",
        f"- Seed `{args.seed}` — fixed, so every difference is the row and not the noise  ",
        f"- {len(rows)} runs in {total / 60:.1f} min",
        "",
        "Target is `assets/cast-prompts.md`: clean uniform dark outline, flat colour fill,",
        "no gradients, muted palette, light and high-key. Compare against",
        "`assets/cutouts-trimmed/sam/neutral.png`, not against taste.",
        "",
        "| Row | Style LoRA | Scale | Prefix | Guid | Sec | neg |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in results:
        if r["error"]:
            lines.append(f"| {r['label']} | {r['style']} | {r['scale']} | {r['prefix']} | — | FAILED | — |")
            continue
        neg = "**on**" if r["negative_applied"] else "**OFF**"
        lines.append(
            f"| {r['label']} | `{r['style']}` | {r['scale']} | `{r['prefix']}` | "
            f"{r['guidance']} | {r['seconds']} | {neg} |"
        )

    lines += [
        "",
        "## What to look for, in priority order",
        "",
        "1. **Value match.** Is the room light enough that a pale-blue figure does not look",
        "   pasted onto it? This is the one the 28-step baseline fails worst.",
        "2. **Line work.** Are there visible dark outlines on the wall/floor edges, like the",
        "   cutouts have? No outlines means two different media in one frame.",
        "3. **Flatness.** Flat fills, or gradients and soft shadows creeping back in?",
        "4. **Palette.** Muted enough to sit behind a character, or saturated mint that",
        "   competes with them?",
        "5. **Foreground floor.** Still clear enough for a cutout to stand on?",
        "",
        "A row that wins on 1-4 and loses on 5 is not a winner; the floor is what the whole",
        "compositing step depends on.",
        "",
        "---",
        "",
        "*Generated by tools/sd15/tune_style.py and must be reviewed before business or",
        "regulatory use.*",
    ]
    (OUT_DIR / f"results-{args.key}.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"[tune] wrote {OUT_DIR / f'results-{args.key}.md'} · {total / 60:.1f} min")
    return 0


if __name__ == "__main__":
    sys.exit(main())
