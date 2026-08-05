"""Measure the opaque bounding box of each cutout.

M7 R2.4 requires consistent scale and eyeline across a pose sheet, and
consistent relative height across the roster. Both are measurable from the
alpha channel: the figure's bounding box IS the figure.

Reuses the PNG parser from png_alpha.py.
"""

import sys, os, glob
from png_alpha import SIG, CHANNELS, read_chunks, defilter
import zlib, struct

ALPHA_MIN = 16  # ignore near-transparent antialiasing fringe


def bbox(path):
    data = open(path, "rb").read()
    idat = bytearray()
    for ctype, body in read_chunks(data):
        if ctype == b"IHDR":
            w, h, depth, ct, comp, filt, il = struct.unpack(">IIBBBBB", body)
        elif ctype == b"IDAT":
            idat += body
        elif ctype == b"IEND":
            break
    bpp = CHANNELS[ct]
    px = defilter(zlib.decompress(bytes(idat)), w, h, bpp)
    ai = bpp - 1

    top, bot, left, right = h, -1, w, -1
    for y in range(h):
        row = y * w
        found = False
        for x in range(w):
            if px[(row + x) * bpp + ai] >= ALPHA_MIN:
                found = True
                if x < left:
                    left = x
                if x > right:
                    right = x
        if found:
            if y < top:
                top = y
            bot = y
    return w, h, left, right, top, bot


if __name__ == "__main__":
    root = sys.argv[1]
    rows = []
    for f in sorted(glob.glob(os.path.join(root, "*", "*.png"))):
        char = os.path.basename(os.path.dirname(f))
        mood = os.path.basename(f)[:-4]
        w, h, l, r, t, b = bbox(f)
        rows.append((char, mood, t, b, b - t + 1, l, r, r - l + 1))

    print(f"{'char':7} {'mood':11} {'top':>5} {'bottom':>7} {'height':>7} {'width':>6}")
    print("-" * 52)
    bychar = {}
    for char, mood, t, b, ht, l, r, wd in rows:
        print(f"{char:7} {mood:11} {t:5} {b:7} {ht:7} {wd:6}")
        bychar.setdefault(char, []).append((mood, t, b, ht))

    print("\n=== PER-CHARACTER CONSISTENCY (M7 R2.4 scale + eyeline) ===")
    print(f"{'char':7} {'top spread':>11} {'foot spread':>12} {'height spread':>14}")
    for char, v in bychar.items():
        tops = [x[1] for x in v]
        bots = [x[2] for x in v]
        hts = [x[3] for x in v]
        print(f"{char:7} {max(tops)-min(tops):11} {max(bots)-min(bots):12} {max(hts)-min(hts):14}")

    print("\n=== ROSTER RELATIVE HEIGHT (expect sam tallest, priya shortest) ===")
    avg = sorted(((sum(x[3] for x in v) / len(v), c) for c, v in bychar.items()), reverse=True)
    for a, c in avg:
        print(f"  {c:7} mean figure height {a:7.1f} px")
