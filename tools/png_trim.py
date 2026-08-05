"""Trim cutouts to their figure, preserving relative scale and floor alignment.

WHY THIS IS NEEDED
The generated cutouts are 1408x768 canvases with the figure floating in the
middle of ~94% transparent pixels. Two consequences, both found by compositing
a real frame:

  1. CSS positions the CANVAS, not the figure. A cutout set to `left: 4%` still
     renders near centre, so left/mid/right cast positions do nothing.
  2. Feet align within a character (0px spread) but not across the roster —
     697, 700, 711, 715. Two characters in one frame stand on different floors.

Cropping each image to its own alpha bounding box plus a uniform margin fixes
both, and does so WITHOUT flattening the height differences that make Sam read
as tall and Priya as short:

  - Pixel scale is untouched, so a 633px Sam stays 633px and a 594px Maya stays
    594px. Placed with bottom edges on a common floor, relative height is
    correct by construction.
  - Feet land a fixed margin above the bottom edge in every file, so a shared
    floor line actually is shared.

It also removes ~90% of the bytes. These are CDN-served on every frame, so that
is not a rounding error.

Writes to a sibling directory; never edits the originals in place.

  python tools/png_trim.py assets/cutouts assets/cutouts-trimmed
"""

import sys, os, glob, zlib, struct

SIG = b"\x89PNG\r\n\x1a\n"
MARGIN = 6          # uniform transparent margin, keeps antialiasing intact
ALPHA_MIN = 16      # ignore near-transparent fringe when finding the figure

from png_alpha import CHANNELS, read_chunks, defilter


def load_rgba(path):
    data = open(path, "rb").read()
    if data[:8] != SIG:
        raise ValueError("not a PNG")
    idat = bytearray()
    for ctype, body in read_chunks(data):
        if ctype == b"IHDR":
            w, h, depth, ct, comp, filt, il = struct.unpack(">IIBBBBB", body)
        elif ctype == b"IDAT":
            idat += body
        elif ctype == b"IEND":
            break
    if ct != 6 or depth != 8 or il:
        raise ValueError(f"need 8-bit RGBA non-interlaced (got type={ct} depth={depth})")
    px = defilter(zlib.decompress(bytes(idat)), w, h, 4)
    return w, h, px


def bbox(w, h, px):
    top, bot, left, right = h, -1, w, -1
    for y in range(h):
        base = y * w
        hit = False
        for x in range(w):
            if px[(base + x) * 4 + 3] >= ALPHA_MIN:
                hit = True
                if x < left:
                    left = x
                if x > right:
                    right = x
        if hit:
            if y < top:
                top = y
            bot = y
    return left, right, top, bot


def crop(w, h, px, l, r, t, b):
    nw, nh = r - l + 1, b - t + 1
    out = bytearray(nw * nh * 4)
    for y in range(nh):
        srow = ((t + y) * w + l) * 4
        drow = y * nw * 4
        out[drow:drow + nw * 4] = px[srow:srow + nw * 4]
    return nw, nh, out


def write_png(path, w, h, px):
    def chunk(tag, body):
        c = struct.pack(">I", len(body)) + tag + body
        return c + struct.pack(">I", zlib.crc32(tag + body) & 0xFFFFFFFF)

    raw = bytearray()
    stride = w * 4
    for y in range(h):
        raw.append(0)                                  # filter type 0 (None)
        raw += px[y * stride:(y + 1) * stride]
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    body = SIG + chunk(b"IHDR", ihdr) \
               + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) \
               + chunk(b"IEND", b"")
    open(path, "wb").write(body)


if __name__ == "__main__":
    src_root, dst_root = sys.argv[1], sys.argv[2]
    files = sorted(glob.glob(os.path.join(src_root, "*", "*.png")))
    if not files:
        sys.exit(f"no PNGs found under {src_root}")

    print(f"{'file':26} {'was':>12} {'now':>12} {'figure h':>9} {'bytes':>14}")
    print("-" * 78)
    total_before = total_after = 0
    for f in files:
        char = os.path.basename(os.path.dirname(f))
        name = os.path.basename(f)
        w, h, px = load_rgba(f)
        l, r, t, b = bbox(w, h, px)
        L = max(0, l - MARGIN); R = min(w - 1, r + MARGIN)
        T = max(0, t - MARGIN); B = min(h - 1, b + MARGIN)
        nw, nh, out = crop(w, h, px, L, R, T, B)

        outdir = os.path.join(dst_root, char)
        os.makedirs(outdir, exist_ok=True)
        dst = os.path.join(outdir, name)
        write_png(dst, nw, nh, out)

        sb, sa = os.path.getsize(f), os.path.getsize(dst)
        total_before += sb; total_after += sa
        print(f"{char + '/' + name:26} {f'{w}x{h}':>12} {f'{nw}x{nh}':>12} "
              f"{b - t + 1:>9} {sb // 1024:>6}k -> {sa // 1024:>4}k")

    print("-" * 78)
    pct = 100 * (1 - total_after / total_before)
    print(f"{'TOTAL':26} {total_before // 1024:>28}k -> {total_after // 1024}k  ({pct:.1f}% smaller)")
    print("\nFeet now sit exactly", MARGIN, "px above the bottom edge in every file,")
    print("so aligning bottom edges puts every character on one floor line.")
    print("Pixel scale is untouched, so relative heights are preserved.")
