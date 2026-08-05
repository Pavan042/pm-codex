"""Dependency-free PNG alpha inspector.

Answers, per file, the question the eyeball cannot:
  - is this genuinely a PNG?
  - does it have an alpha channel at all?
  - what fraction of pixels are fully transparent?
  - are the corners transparent, white, or something else?
  - is there a checkerboard painted behind the figure?

No Pillow. Parses IHDR, inflates IDAT, undoes scanline filtering.
"""

import sys, zlib, struct, os, glob

SIG = b"\x89PNG\r\n\x1a\n"
CHANNELS = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}


def read_chunks(data):
    pos = 8
    while pos < len(data):
        (length,) = struct.unpack(">I", data[pos:pos + 4])
        ctype = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + length]
        yield ctype, body
        pos += 12 + length


def paeth(a, b, c):
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def defilter(raw, width, height, bpp):
    """Undo PNG scanline filters. Returns bytearray of raw pixel data."""
    stride = width * bpp
    out = bytearray(height * stride)
    pos = 0
    prev = bytearray(stride)
    for y in range(height):
        ft = raw[pos]
        pos += 1
        line = bytearray(raw[pos:pos + stride])
        pos += stride
        if ft == 1:
            for i in range(bpp, stride):
                line[i] = (line[i] + line[i - bpp]) & 0xFF
        elif ft == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif ft == 3:
            for i in range(stride):
                left = line[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ft == 4:
            for i in range(stride):
                left = line[i - bpp] if i >= bpp else 0
                ul = prev[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + paeth(left, prev[i], ul)) & 0xFF
        out[y * stride:(y + 1) * stride] = line
        prev = line
    return out


def looks_like_checkerboard(px, w, h, bpp):
    """Sample a coarse grid in the top-left quadrant. A painted checkerboard
    shows up as exactly two light near-grey tones alternating."""
    seen = {}
    step = max(4, min(w, h) // 60)
    for y in range(0, h // 3, step):
        for x in range(0, w // 3, step):
            o = (y * w + x) * bpp
            r, g, b = px[o], px[o + 1], px[o + 2]
            if abs(r - g) <= 4 and abs(g - b) <= 4 and r >= 170:
                seen[r // 8 * 8] = seen.get(r // 8 * 8, 0) + 1
    tones = sorted(seen.items(), key=lambda kv: -kv[1])[:3]
    if len(tones) >= 2:
        a, b = tones[0][0], tones[1][0]
        if 8 <= abs(a - b) <= 60 and tones[1][1] > 8:
            return True, f"two light grey tones {a} / {b}"
    return False, ""


def inspect(path):
    data = open(path, "rb").read()
    name = os.path.basename(os.path.dirname(path)) + "/" + os.path.basename(path)
    if data[:8] != SIG:
        return name, "NOT A PNG", f"magic bytes were {data[:8]!r}"

    ihdr = None
    idat = bytearray()
    has_trns = False
    for ctype, body in read_chunks(data):
        if ctype == b"IHDR":
            ihdr = struct.unpack(">IIBBBBB", body)
        elif ctype == b"IDAT":
            idat += body
        elif ctype == b"tRNS":
            has_trns = True
        elif ctype == b"IEND":
            break

    w, h, depth, ctype_, comp, filt, interlace = ihdr
    nch = CHANNELS[ctype_]
    meta = f"{w}x{h} depth={depth} colourtype={ctype_}"

    if ctype_ not in (4, 6):
        extra = " (tRNS present)" if has_trns else ""
        return name, "NO ALPHA CHANNEL", meta + extra
    if depth != 8:
        return name, "UNSUPPORTED", meta + " (only 8-bit handled)"
    if interlace:
        return name, "UNSUPPORTED", meta + " (interlaced)"

    raw = zlib.decompress(bytes(idat))
    bpp = nch
    px = defilter(raw, w, h, bpp)
    ai = bpp - 1

    total = w * h
    zero = 0
    full = 0
    for o in range(ai, len(px), bpp):
        a = px[o]
        if a == 0:
            zero += 1
        elif a == 255:
            full += 1

    def alpha_at(x, y):
        return px[(y * w + x) * bpp + ai]

    corners = [alpha_at(0, 0), alpha_at(w - 1, 0), alpha_at(0, h - 1), alpha_at(w - 1, h - 1)]
    pct_zero = 100.0 * zero / total
    detail = (f"{meta} | fully transparent {pct_zero:.1f}% | "
              f"fully opaque {100.0*full/total:.1f}% | corners alpha {corners}")

    if zero == 0:
        cb, why = looks_like_checkerboard(px, w, h, bpp)
        if cb:
            return name, "OPAQUE - CHECKERBOARD PAINTED", detail + " | " + why
        return name, "OPAQUE - no real alpha", detail
    if all(c == 0 for c in corners) and pct_zero > 15:
        return name, "REAL ALPHA", detail
    return name, "PARTIAL / SUSPECT", detail


if __name__ == "__main__":
    root = sys.argv[1]
    files = sorted(glob.glob(os.path.join(root, "*", "*.png")))
    verdicts = {}
    for f in files:
        try:
            n, v, d = inspect(f)
        except Exception as e:
            n, v, d = f, "ERROR", repr(e)
        verdicts[v] = verdicts.get(v, 0) + 1
        print(f"{v:32} {n:26} {d}", flush=True)
    print("\n=== SUMMARY ===")
    for v, c in sorted(verdicts.items(), key=lambda kv: -kv[1]):
        print(f"  {c:3}  {v}")
