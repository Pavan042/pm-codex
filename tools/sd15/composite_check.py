"""
Paste a real cast cutout onto candidate backgrounds and look.

WHY THIS EXISTS. tune_style.py judged backgrounds on their own, against a written
description of the cast style. That is one step removed from the question that
matters, and it let an assumption in unexamined: that a dark wall is bad because
the cutouts are light. Nobody checked. A pale figure on a mid-dark wall might
read as deliberate separation rather than as a mismatch — that is exactly what
`scene-fallbacks.ts` says the gradient fallbacks do on purpose ("a bright cutout
on a near-black field separates so...").

So: composite, then decide. No GPU, no model, a few seconds per sheet.

The geometry copies the renderer rather than inventing its own, because a figure
pasted at the wrong scale would make every background look wrong in the same way
and tell us nothing:

    REF_H   = 645   the tallest trimmed cutout, the shared scale denominator
    FIG_PCT = 66    figure height as a percent of stage height

    web/src/components/reader/scene-fallbacks.ts:79-82

Run:
    tools\\sd15\\.venv\\Scripts\\python.exe tools\\sd15\\composite_check.py
"""

import argparse
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
TUNE_DIR = Path(__file__).parent / "tune-out"
BENCH_DIR = Path(__file__).parent / "bench-out"
CUTOUTS = ROOT / "assets" / "cutouts-trimmed"
OUT_DIR = Path(__file__).parent / "tune-out"

# Mirrors scene-fallbacks.ts. Kept in sync by hand and cheap to re-check: if the
# renderer's numbers move, this sheet stops predicting what the reader shows.
REF_H = 645
FIG_PCT = 66

# Two figures, at the two horizontal positions a two-speaker frame uses. One
# figure alone hides the problem that matters most — whether the middle of the
# wall is busy enough to fight a speech bubble.
PLACEMENTS = [("sam", "neutral", 0.30), ("priya", "happy", 0.72)]


def composite(bg_path: Path) -> Image.Image | None:
    """One background with the cast standing on it, or None if it is unreadable."""
    try:
        bg = Image.open(bg_path).convert("RGB")
    except Exception as exc:  # noqa: BLE001
        print(f"  {bg_path.name}: cannot open ({type(exc).__name__})")
        return None

    stage = bg.copy()
    for name, mood, x_frac in PLACEMENTS:
        cut_path = CUTOUTS / name / f"{mood}.png"
        if not cut_path.is_file():
            continue
        cut = Image.open(cut_path).convert("RGBA")
        # Scale through the SHARED denominator, not to a fixed height — that is
        # what keeps a short character short next to a tall one instead of
        # stretching every cutout to the same size.
        target_h = int(stage.height * (FIG_PCT / 100) * (cut.height / REF_H))
        target_w = max(1, round(cut.width * target_h / cut.height))
        cut = cut.resize((target_w, target_h), Image.LANCZOS)
        # Bottom-anchored, which is the whole reason the prompt asks for a clear
        # foreground floor.
        x = int(stage.width * x_frac) - target_w // 2
        stage.paste(cut, (x, stage.height - target_h), cut)
    return stage


def sheet(pairs: list[tuple[str, Path]], out: Path, cols: int = 2) -> bool:
    """A labelled grid of composites. Side by side or it is not a comparison."""
    tiles = []
    for label, path in pairs:
        img = composite(path)
        if img is not None:
            tiles.append((label, img))
    if not tiles:
        return False

    tw, th = tiles[0][1].size
    scale = 520 / tw
    tw, th = int(tw * scale), int(th * scale)
    pad, bar = 12, 22
    rows = (len(tiles) + cols - 1) // cols
    sheet_img = Image.new(
        "RGB", (cols * tw + (cols + 1) * pad, rows * (th + bar) + (rows + 1) * pad), (24, 24, 27)
    )
    draw = ImageDraw.Draw(sheet_img)
    for i, (label, img) in enumerate(tiles):
        r, c = divmod(i, cols)
        x = pad + c * (tw + pad)
        y = pad + r * (th + bar + pad)
        sheet_img.paste(img.resize((tw, th), Image.LANCZOS), (x, y))
        draw.text((x + 2, y + th + 5), label, fill=(210, 210, 215))
    sheet_img.save(out)
    return True


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--key", default="whiteboard", help="which scene key's rows to composite")
    ap.add_argument("--rows", nargs="*", help="row labels to include (prefix match)")
    args = ap.parse_args()

    # tune_style.py writes `{key}--{label}.png`. Globbing on the key rather than on
    # the label keeps two keys' sweeps in one folder without mixing them into one
    # sheet, which would make the comparison meaningless.
    prefix = f"{args.key}--"
    pairs: list[tuple[str, Path]] = []
    for p in sorted(TUNE_DIR.glob(f"{prefix}*.png")):
        label = p.stem[len(prefix) :]
        if args.rows and not any(label.startswith(r) for r in args.rows):
            continue
        pairs.append((label, p))

    if not pairs:
        print(f"No {prefix}*.png in {TUNE_DIR}. Run tune_style.py --key {args.key} first.")
        return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print(f"[composite] {len(pairs)} backgrounds x {len(PLACEMENTS)} figures")
    out = OUT_DIR / f"composite-{args.key}.png"
    if not sheet(pairs, out):
        print("[composite] nothing rendered — are the cutouts in assets/cutouts-trimmed?")
        return 1
    print(f"[composite] wrote {out}")

    # Full-size versions of the rows worth judging closely. A 520px tile is
    # enough to rank; it is not enough to see whether the line weights agree.
    for label, path in pairs:
        img = composite(path)
        if img is not None:
            img.save(OUT_DIR / f"composite-{args.key}--{label}.png")
    return 0


if __name__ == "__main__":
    sys.exit(main())
