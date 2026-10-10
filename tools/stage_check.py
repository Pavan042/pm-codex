"""
Composite the cast into every room exactly as the player places them, so scale
can be checked by eye before anything ships.

  tools/sd15/.venv/Scripts/python tools/stage_check.py [out.jpg]

Reads the room calibration from web/src/lib/codex/scene-stage.ts (PERSON and
SCENE_ROOM) and applies the same maths as the player: the room is zoomed by
PERSON / person about its floor (zoom > 1) or its bottom edge (zoom < 1), and
Maya and Priya stand at PERSON of the image height on the resulting floor line.
Every figure in the sheet should be the same size, and look right beside the
furniture. Writes design/redesign/stage-check.jpg by default.
"""
import re
import sys
from pathlib import Path
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / 'web'
src = (WEB / 'src/lib/codex/scene-stage.ts').read_text(encoding='utf8')
PERSON = float(re.search(r'export const PERSON = ([\d.]+)', src).group(1))
ROOMS = {k: (float(f), float(p)) for k, f, p in
         re.findall(r"'([a-z-]+)': \{ floor: ([\d.]+), person: ([\d.]+) \}", src)}
REF_H, CANVAS = 645, 680          # cutout canvas vs the reference height (cast.tsx)


def stage(floor, person):
    z = PERSON / person
    return (z, floor, floor) if z >= 1 else (z, 1.0, 1 - (1 - floor) * z)


def render(key, floor, person, W=1344, H=768):
    room = Image.open(WEB / f'public/art/scenes/{key}.webp').convert('RGB')
    z, origin, feet = stage(floor, person)
    base = room.filter(ImageFilter.GaussianBlur(26)).point(lambda v: int(v * .5))
    big = room.resize((round(W * z), round(H * z)), Image.LANCZOS)
    ox, oy = W / 2 - W * z / 2, origin * H - origin * H * z
    base.paste(big, (round(ox), round(oy)))
    for name, x in (('maya', 0.16), ('priya', 0.84)):
        fig = Image.open(WEB / f'public/art/cast/{name}/neutral.webp').convert('RGBA')
        th = round(PERSON * H * CANVAS / REF_H)
        fig = fig.resize((round(fig.width * th / fig.height), th), Image.LANCZOS)
        base.paste(fig, (round(x * W - fig.width / 2), round(feet * H - th)), fig)
    return base.resize((672, 384))


def main(out):
    tiles = [render(k, f, p) for k, (f, p) in ROOMS.items()]
    sheet = Image.new('RGB', (1344, 384 * ((len(tiles) + 1) // 2)))
    for i, t in enumerate(tiles):
        sheet.paste(t, ((i % 2) * 672, (i // 2) * 384))
    sheet.save(out, quality=82)
    print(f'{len(tiles)} rooms, PERSON={PERSON} -> {out}')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'design/redesign/stage-check.jpg')
