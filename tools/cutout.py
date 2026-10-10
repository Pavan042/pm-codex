"""Cut characters off their white backgrounds: clean edges, no trapped white, no floor shadow.

  python cutout.py <in-dir> <out-dir> [--model isnet-anime] [--check <dark-preview-dir>]

Needs Pillow, numpy and rembg (pip install "rembg[cpu]"); runs on the CPU, free.

Three passes, because each fixes a different failure the first version shipped with:

  1. SEGMENT  rembg's model decides what is the person. Flood-filling white from the border,
              which v1 did, cannot see white that is enclosed by the figure (the gap between an
              arm and the head), so those gaps stayed white. A segmentation model can.
  2. SHADOW   the generated art has a soft grey floor shadow under the feet that the model
              tends to keep. Any low-saturation light pixel that is reachable from the border
              without crossing linework is background, shadow included; white sneakers survive
              because their outline encloses them.
  3. FRINGE   edge pixels are part white. Un-mixing white out of them (decontamination) and
              pulling the alpha in by a pixel removes the pale halo against dark scenes.

Then trims so the feet touch the bottom edge, which is how the player scales and places them.
"""
import argparse, sys
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

MARGIN = 6
KEEP_CANVAS = False


def border_flood(mask):
    """Pixels of `mask` connected to the image border (4-connectivity)."""
    h, w = mask.shape
    out = np.zeros_like(mask)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if mask[y, x] and not out[y, x]: out[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if mask[y, x] and not out[y, x]: out[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not out[ny, nx]:
                out[ny, nx] = True; q.append((ny, nx))
    return out


def cut(src, dst, session, remove):
    im = Image.open(src).convert("RGB")
    rgb = np.asarray(im).astype(np.float32)

    # 1. segment
    alpha = np.asarray(remove(im, session=session, only_mask=True).convert("L")).astype(np.float32) / 255

    # 2. shadow + any background the model kept: light, colourless, and reachable from the border
    light = rgb.min(axis=2) >= 165
    grey = (rgb.max(axis=2) - rgb.min(axis=2)) <= 22
    bg = border_flood(light & grey)
    alpha[bg] = 0
    # Enclosed pure white the model was unsure about (a gap between arm and head that it
    # half-kept). Only where the model's own confidence is low: a white ID badge, a blouse
    # or a sneaker is enclosed pure white too, and the model is confident those are person.
    pure = (rgb.min(axis=2) >= 250) & (alpha > 0)
    if pure.any():
        from scipy import ndimage
        lab, n = ndimage.label(pure)
        for i in range(1, n + 1):
            region = lab == i
            if region.sum() > 400 and alpha[region].mean() < 0.6:
                alpha[region] = 0

    # 3. fringe: pull in by a pixel, soften, then un-mix white from the semi-transparent edge
    a8 = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    a = np.asarray(a8).astype(np.float32) / 255
    edge = (a > 0.02) & (a < 0.98)
    safe = np.maximum(a, 0.02)[..., None]
    clean = np.where(edge[..., None], np.clip((rgb - (1 - safe) * 255) / safe, 0, 255), rgb)

    out = np.dstack([clean, a * 255]).astype(np.uint8)
    ys, xs = np.where(a > 0.05)
    h, w = a.shape
    if KEEP_CANVAS:
        # Same canvas for every pose: only the empty band under the feet goes. The
        # player sizes a figure from its image height, so a raised arm must not
        # make the image taller (and the figure smaller) than the resting pose.
        box = (0, 0, w, min(h, ys.max() + 2))
    else:
        box = (max(0, xs.min() - MARGIN), max(0, ys.min() - MARGIN), min(w, xs.max() + MARGIN), min(h, ys.max() + 2))
    res = Image.fromarray(out, "RGBA").crop(box)
    res.save(dst, optimize=True)
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src"); ap.add_argument("dst")
    ap.add_argument("--model", default="isnet-anime")
    ap.add_argument("--check", help="also write each cutout over a dark backdrop here, for review")
    ap.add_argument("--only", help="substring filter on file paths")
    ap.add_argument("--keep-canvas", action="store_true", help="keep the full canvas, trim only below the feet (what the player needs)")
    a = ap.parse_args()
    global KEEP_CANVAS
    KEEP_CANVAS = a.keep_canvas
    from rembg import new_session, remove
    session = new_session(a.model)
    src, dst = Path(a.src), Path(a.dst)
    for f in sorted(src.rglob("*.png")):
        if a.only and a.only not in str(f): continue
        o = dst / f.relative_to(src)
        o.parent.mkdir(parents=True, exist_ok=True)
        res = cut(f, o, session, remove)
        if a.check:
            c = Path(a.check) / f.relative_to(src)
            c.parent.mkdir(parents=True, exist_ok=True)
            bgimg = Image.new("RGBA", res.size, (24, 26, 44, 255))
            bgimg.alpha_composite(res)
            bgimg.convert("RGB").save(c.with_suffix(".jpg"), quality=88)
        print("cut", o.relative_to(dst), flush=True)


if __name__ == "__main__":
    main()
