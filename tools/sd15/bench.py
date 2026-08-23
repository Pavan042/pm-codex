"""
Benchmark the Hyper-SD few-step LoRAs against the 28-step baseline.

THE QUESTION THIS ANSWERS: an 8-step image arrives in about a third of the time
a 28-step one does, but a step-distillation LoRA is not free. Two things can
degrade, and they degrade for different reasons:

  1. DETAIL, because fewer denoise steps is less refinement. Expected, gradual,
     and a fair trade.
  2. EVERY PROHIBITION, because the four non-CFG variants require guidance 0 and
     guidance <= 1 turns classifier-free guidance off — which makes the negative
     prompt inert. Not gradual. People and pseudo-text come straight back.

So this does not score images; it puts them side by side AT A FIXED SEED so the
difference is the variant and not the noise, and prints what each one actually
ran. Judging is a human job — that is what the contact sheet is for.

WHAT IT TALKS TO: the running server, over loopback, rather than loading its own
pipeline. Two copies of SD 1.5 do not fit in 4 GB, and reusing the resident one
means the timings are the timings the CMS would get.

Run it (server must already be up):
    tools\\sd15\\.venv\\Scripts\\python.exe tools\\sd15\\bench.py

    --keys whiteboard          only one scene key
    --seed 12345               a different fixed seed
    --controls                 include the style-LoRA-off control row
"""

import argparse
import base64
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

HOST = "http://127.0.0.1:7860"
OUT_DIR = Path(__file__).parent / "bench-out"

# A fixed seed is the whole method. Different seeds produce different rooms, and
# comparing a 4-step room against a 28-step DIFFERENT room says nothing.
DEFAULT_SEED = 770815

STYLE_LORA = "flat-illustration.safetensors"
STYLE_SCALE = 0.7

# ---------------------------------------------------------------------------
# Prompt fixture.
#
# COPIED from web/src/lib/images/prompt-sd15.ts, WHICH REMAINS THE SOURCE OF
# TRUTH. Duplicated rather than imported because that file is TypeScript and this
# is a Python venv; if the two disagree, prompt-sd15.ts is right and this is
# stale. Re-copy before trusting a comparison after any prompt change.
# ---------------------------------------------------------------------------
STYLE_PREFIX = (
    "flat vector illustration, flat design, flat colour fill, thin outlines, muted palette, "
    "straight-on eye level view, wall and floor visible, empty room"
)

NEGATIVE = (
    "isometric, isometric view, axonometric, 3/4 view, aerial view, top-down, birds eye view, "
    "floating island, floating platform, vignette, oval frame, white background, empty void, "
    "people, person, man, woman, worker, employee, figure, face, crowd, silhouette, sitting, seated person, "
    "photorealistic, photograph, photo, realistic, 3d render, cgi, octane, unreal engine, "
    "architectural rendering, raytracing, glossy, reflections, "
    "text, letters, words, numbers, writing, handwriting, signage, label, logo, watermark, signature, ui, screen content, "
    "floor-to-ceiling windows, glass wall, city view, skyline, cityscape, skyscraper, bright window, sunlight, "
    "gradient, texture, grain, shading, ambient occlusion, "
    "harsh shadows, strong directional light, lens flare, bokeh, depth of field, "
    "high angle, low angle, aerial view, tilted, dutch angle, fisheye, wide-angle distortion, "
    "desks in the foreground, furniture in the foreground, objects in the foreground, clutter on the floor, "
    "bright green, lime green, saturated green, "
    "deep teal, rust orange, light blue, saturated colours, busy, detailed, ornate"
)

WHITEBOARD_EXTRA = (
    "monitor, computer, screen, display, phone, smartphone, tablet, laptop, device mockup, "
    "ui, user interface, dashboard, website, app, chat bubbles, icons, buttons, "
    "marker strokes, diagrams, arrows, boxes, grids, sticky notes, post-it notes, magnets, "
    "smudges, half-erased ink, pens, markers, erasers, drawings on the board"
)

SUBJECTS = {
    # The project's hardest key: it failed twice in opposite directions, and its
    # prior for "whiteboard" is one covered in writing — i.e. the key most
    # dependent on the negative prompt, which makes it the one that exposes an
    # inert negative fastest.
    "whiteboard": (
        "an empty office meeting room, a large clean empty whiteboard mounted on the far wall, "
        "nothing written on it, warm grey walls, pale grey-green floor, soft daylight, "
        "one small chair at the far right, wide empty floor across the foreground"
    ),
    # A plain, well-behaved key for comparison, so a failure can be attributed to
    # the variant rather than to the scene being difficult.
    "office-openplan": (
        "a long open-plan office, rows of desks receding into the distance, warm grey walls, "
        "pale grey-green floor, light wood desktops, soft daylight from tall windows, "
        "desks far away in the upper half, wide empty floor across the whole foreground"
    ),
}

NEGATIVE_EXTRA = {"whiteboard": WHITEBOARD_EXTRA}


def negative_for(key: str) -> str:
    extra = NEGATIVE_EXTRA.get(key)
    return f"{NEGATIVE}, {extra}" if extra else NEGATIVE


def prompt_for(key: str) -> str:
    return f"{STYLE_PREFIX}, {SUBJECTS[key]}"


def get_json(path: str):
    with urllib.request.urlopen(f"{HOST}{path}", timeout=10) as res:
        return json.load(res)


def post_generate(payload: dict, timeout: int = 900):
    body = json.dumps(payload).encode()
    req = urllib.request.Request(
        f"{HOST}/generate", data=body, headers={"content-type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return json.load(res), None
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode(errors="replace")[:500]
        try:
            detail = json.loads(detail).get("error", detail)
        except Exception:  # noqa: BLE001
            pass
        return None, f"HTTP {exc.code}: {detail}"
    except Exception as exc:  # noqa: BLE001
        return None, f"{type(exc).__name__}: {exc}"


def build_matrix(keys: list[str], speed_loras: list[str], controls: bool) -> list[dict]:
    """
    The sweep. Every speed variant WITH the style LoRA, on every key — that is the
    comparison that matters, because shipping without a style LoRA is not an
    option this project has.

    The control row exists for one narrow question: with guidance 0 the negative
    prompt is dead, so is the style LoRA the thing holding the line, or the
    negative? Running a couple of configs with the style LoRA off answers it, and
    it only needs one key.
    """
    matrix = []
    for key in keys:
        for speed in [None] + speed_loras:
            matrix.append({"key": key, "speed": speed, "style": STYLE_LORA})

    if controls and keys:
        control_key = keys[0]
        for speed in [None] + speed_loras[:2]:
            matrix.append({"key": control_key, "speed": speed, "style": None})

    return matrix


def label_for(entry: dict) -> str:
    speed = entry["speed"]
    name = speed.replace("Hyper-SD15-", "").replace("-lora.safetensors", "") if speed else "baseline-28step"
    style = "style" if entry["style"] else "nostyle"
    return f"{entry['key']}__{name}__{style}"


def contact_sheet(rows: list[dict], key: str, path: Path) -> bool:
    """
    One sheet per scene key, tiles captioned with what actually ran.

    Worth the dependency because the comparison is visual and 17 separate PNGs in
    a folder is not a comparison — the whole point is seeing the 4-step and
    28-step versions of the SAME room next to each other.
    """
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError:
        return False

    tiles = [r for r in rows if r["key"] == key and r.get("file")]
    if not tiles:
        return False

    tw, th = 384, 216       # half of 768x432
    caption = 26
    cols = min(3, len(tiles))
    import math

    grid_rows = math.ceil(len(tiles) / cols)
    pad = 8

    sheet = Image.new(
        "RGB",
        (cols * tw + (cols + 1) * pad, grid_rows * (th + caption) + (grid_rows + 1) * pad),
        (24, 24, 27),
    )
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype("arial.ttf", 12)
    except Exception:  # noqa: BLE001
        font = ImageFont.load_default()

    for i, row in enumerate(tiles):
        c, r = i % cols, i // cols
        x = pad + c * (tw + pad)
        y = pad + r * (th + caption + pad)
        try:
            img = Image.open(row["file"]).convert("RGB").resize((tw, th))
            sheet.paste(img, (x, y + caption))
        except Exception:  # noqa: BLE001
            draw.rectangle([x, y + caption, x + tw, y + caption + th], fill=(60, 20, 20))

        neg = "neg ON" if row.get("negative_applied") else "neg OFF"
        text = (
            f"{row['variant']}  ·  {row['steps']}st  g{row['guidance']}  ·  "
            f"{row['seconds']}s  ·  {neg}  ·  {'style' if row['style'] else 'no style'}"
        )
        draw.text((x + 2, y + 6), text, fill=(230, 230, 235), font=font)

    sheet.save(path)
    return True


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--keys", nargs="*", default=list(SUBJECTS), choices=list(SUBJECTS))
    ap.add_argument("--seed", type=int, default=DEFAULT_SEED)
    ap.add_argument("--controls", action="store_true", help="also run with the style LoRA off")
    args = ap.parse_args()

    try:
        health = get_json("/health")
    except Exception as exc:  # noqa: BLE001
        print(
            f"Cannot reach the server at {HOST} ({type(exc).__name__}: {exc}).\n"
            "Start it first:\n"
            "  tools\\sd15\\.venv\\Scripts\\python.exe tools\\sd15\\server.py\n"
        )
        return 1

    speed_loras = health.get("speed_loras") or []
    if not speed_loras:
        print(
            "The server reports no speed LoRAs. Run tools\\sd15\\fetch_loras.py and RESTART it —\n"
            "they are discovered at startup, not per request.\n"
        )
        return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    matrix = build_matrix(args.keys, speed_loras, args.controls)

    print(f"[bench] {health.get('gpu')} · seed {args.seed} · {len(matrix)} generations")
    print(f"[bench] speed loras: {len(speed_loras)} · out: {OUT_DIR}\n")

    rows: list[dict] = []
    started_all = time.time()

    for i, entry in enumerate(matrix, 1):
        label = label_for(entry)
        print(f"[bench] {i}/{len(matrix)}  {label} … ", end="", flush=True)

        payload = {
            "prompt": prompt_for(entry["key"]),
            "negative_prompt": negative_for(entry["key"]),
            "width": 768,
            "height": 432,
            "seed": args.seed,
            "lora": entry["style"],
            "lora_scale": STYLE_SCALE,
            "speed_lora": entry["speed"],
            # steps and guidance deliberately omitted: the server's RECIPES table
            # is what is being tested, so letting the bench pick them would test
            # the bench instead.
        }
        wall = time.time()
        body, error = post_generate(payload)
        wall = time.time() - wall

        variant = (
            entry["speed"].replace("Hyper-SD15-", "").replace("-lora.safetensors", "")
            if entry["speed"]
            else "baseline-28step"
        )

        if error:
            print(f"FAILED  ({error[:90]})")
            rows.append(
                {
                    "key": entry["key"], "variant": variant, "style": entry["style"],
                    "steps": "-", "guidance": "-", "scheduler": "-", "seconds": "-",
                    "wall": round(wall, 1), "negative_applied": None, "file": None,
                    "warnings": [error],
                }
            )
            continue

        path = OUT_DIR / f"{label}.png"
        path.write_bytes(base64.b64decode(body["image_base64"]))

        print(
            f"{body['seconds']}s  ({body['steps']}st g{body['guidance']} "
            f"{body['scheduler']}, neg {'on' if body['negative_prompt_applied'] else 'OFF'})"
        )

        rows.append(
            {
                "key": entry["key"],
                "variant": variant,
                "style": entry["style"],
                "steps": body["steps"],
                "guidance": body["guidance"],
                "scheduler": body["scheduler"],
                "seconds": body["seconds"],
                "wall": round(wall, 1),
                "negative_applied": body["negative_prompt_applied"],
                "file": str(path),
                "warnings": body.get("warnings") or [],
            }
        )

    total = time.time() - started_all

    # ---- results.md -------------------------------------------------------
    lines = [
        "# Hyper-SD few-step benchmark",
        "",
        f"- GPU: `{health.get('gpu')}`  ",
        f"- Seed: `{args.seed}` — fixed, so differences are the variant and not the noise  ",
        f"- Style LoRA: `{STYLE_LORA}` @ {STYLE_SCALE}  ",
        f"- {len(matrix)} generations in {total / 60:.1f} min",
        "",
        "`seconds` is the server's own figure and EXCLUDES LoRA loading, which is the",
        "steady-state number the CMS would see. `wall` includes the swap and the HTTP",
        "round trip, so the gap between them is swap cost.",
        "",
        "**`neg` is the column that decides whether a variant is usable here.** OFF means",
        "guidance <= 1 disabled classifier-free guidance, so every prohibition in",
        "`SD15_NEGATIVE` was inert for that row.",
        "",
        "| Scene | Variant | Style | Steps | Guid | Scheduler | Sec | Wall | neg |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        neg = "—" if r["negative_applied"] is None else ("**on**" if r["negative_applied"] else "**OFF**")
        lines.append(
            f"| {r['key']} | `{r['variant']}` | {'yes' if r['style'] else 'no'} | {r['steps']} | "
            f"{r['guidance']} | {r['scheduler']} | {r['seconds']} | {r['wall']} | {neg} |"
        )

    speedups = [r for r in rows if isinstance(r["seconds"], (int, float))]
    base = next((r["seconds"] for r in speedups if r["variant"] == "baseline-28step" and r["style"]), None)
    if base:
        lines += ["", "## Speedup against the 28-step baseline", "", "| Variant | Sec | Speedup | Negative prompt |", "|---|---|---|---|"]
        seen = set()
        for r in speedups:
            if not r["style"] or r["variant"] in seen:
                continue
            seen.add(r["variant"])
            lines.append(
                f"| `{r['variant']}` | {r['seconds']} | {base / r['seconds']:.1f}x | "
                f"{'works' if r['negative_applied'] else '**inert**'} |"
            )

    warned = [r for r in rows if r["warnings"]]
    if warned:
        lines += ["", "## Warnings reported by the server", ""]
        for r in warned:
            lines.append(f"**{r['key']} · {r['variant']} · {'style' if r['style'] else 'no style'}**")
            for w in r["warnings"]:
                lines.append(f"- {w}")
            lines.append("")

    lines += [
        "",
        "## What a human still has to decide",
        "",
        "Nothing above scores an image. Open the contact sheets and check, per row:",
        "",
        "1. Is anyone in the room? Is there text on a wall or a whiteboard?",
        "2. Is the camera at eye level, or has the isometric prior returned?",
        "3. Is the foreground floor clear enough for a cast cutout to stand on?",
        "4. Is it still flat vector, or has it drifted toward a render?",
        "",
        "A row that fails 1 or 3 is unusable regardless of how fast it was.",
        "",
        "---",
        "",
        "*This document is generated by tools/sd15/bench.py and must be reviewed before",
        "business or regulatory use.*",
    ]

    (OUT_DIR / "results.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"\n[bench] wrote {OUT_DIR / 'results.md'}")

    for key in args.keys:
        sheet = OUT_DIR / f"contact-{key}.png"
        if contact_sheet(rows, key, sheet):
            print(f"[bench] wrote {sheet}")
        else:
            print(f"[bench] no contact sheet for {key} (Pillow missing, or every row failed)")

    print(f"[bench] done in {total / 60:.1f} min")
    return 0


if __name__ == "__main__":
    sys.exit(main())
