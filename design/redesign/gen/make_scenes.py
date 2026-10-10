"""Build scenes.json: all 12 scene keys the published lessons use, in the cast's style."""
import json
from pathlib import Path

HERE = Path(__file__).parent
SCENES = {
    "office-openplan": "a wide open-plan office floor mid-morning, rows of desks receding into the distance, large windows with a soft city skyline, plants, pendant lamps",
    "office-desk-cluster": "a close view of a small cluster of three office workstations with monitors, a laptop, coffee mugs and a potted plant, warm daylight",
    "office-empty-evening": "the same open-plan office empty after hours, overhead lights off, screens dark, one warm desk lamp glowing, deep blue dusk and city lights through the windows",
    "meeting-room": "a glass-walled meeting room with a long wooden table and office chairs, a blank wall screen showing only a simple rising line chart, nothing written",
    "one-to-one": "a small quiet side room set for two people: two comfortable chairs facing each other at a low round table, a plant, a window with soft light",
    "corridor-chat": "an office corridor at a breakout edge, a long hallway with glass doors set back, a couple of lounge chairs and a plant, open floor in the middle",
    "stairwell": "an office stairwell landing between floors, concrete steps rising, a metal handrail, a tall window, nobody around",
    "home-desk": "a tidy desk at home in daylight, a window with light curtains, one chair, a laptop, a bookshelf and a plant",
    "canteen": "a bright office canteen with long shared tables and chairs, a serving counter in the background, pendant lights",
    "whiteboard": "a large blank wiped-clean whiteboard on an office wall with a marker tray, a small table beside it, the board completely empty",
    "whiteboard-wall": "a workshop room with a wall of whiteboards covered in coloured sticky notes, arrows and simple boxes seen from a distance, nothing readable, a table with markers",
    "call": "a desk set up for a video call: a monitor with a small webcam, a ring light, headphones, a plant, a window behind",
}
STYLE = ("Drawn in exactly the same flat illustration style as the reference images: bold clean dark outlines, "
         "flat colour fills with soft cel shading, warm muted palette, simplified shapes, not photorealistic, "
         "but do not include the people from the references")
jobs = [{
    "out": f"scenes2/{k}.png", "refs": ["cast/maya/neutral.png", "cast/priya/neutral.png"], "w": 1344, "h": 768, "seed": 12,
    "prompt": (f"A wide interior background illustration of {d}. No people at all, completely empty of people. {STYLE}. "
               "Eye-level camera. Open empty floor across the lower 40 percent of the image so people can be placed standing in the foreground. "
               "No text, no signs, no logos, no readable writing anywhere."),
} for k, d in SCENES.items()]
(HERE / "scenes.json").write_text(json.dumps(jobs, indent=1), encoding="utf-8")
print(len(jobs), "scene jobs")
