"""
Fetch the Hyper-SD few-step LoRAs into tools/sd15/loras/.

WHY A SCRIPT AND NOT SIX BROWSER DOWNLOADS: the server discovers LoRAs by
scanning that directory (see `available_loras` in server.py), so installing a
model is a file copy. Six files at 269 MB each is exactly the kind of repetition
worth doing once, in a form that is idempotent and re-runnable on another
machine.

WHAT THESE ARE: ByteDance's Hyper-SD, a step-distillation LoRA. Ordinary SD 1.5
needs ~28 denoise steps; these are trained so that 1-12 steps land in roughly
the same place. On this card that is the difference between ~40s and ~12s per
image.

THE CFG SPLIT IS THE WHOLE POINT, so read this before picking one:

  Hyper-SD15-{1,2,4,8}step(s)-lora     require guidance_scale=0
  Hyper-SD15-{8,12}steps-CFG-lora      hold guidance 5-8

`guidance_scale=0` switches classifier-free guidance OFF, and with CFG off a
NEGATIVE PROMPT DOES NOTHING AT ALL. This project's negative prompt is the ~55
tokens in web/src/lib/images/prompt-sd15.ts that keep people, pseudo-text and
isometric floors out of every room, and tools/sd15/README.md calls it
load-bearing. So the four non-CFG variants are downloaded to measure, not to
ship; the two CFG-preserved ones are the candidates.

PROVENANCE, which is better here than for the two style LoRAs already installed:
these come from ByteDance's own repo under its stated licence, not a third-party
Civitai mirror. Still confirm the licence before shipping published art.

Run it:
    tools\\sd15\\.venv\\Scripts\\python.exe tools\\sd15\\fetch_loras.py
"""

import sys
from pathlib import Path

REPO = "ByteDance/Hyper-SD"
LORA_DIR = Path(__file__).parent / "loras"

# Verified against https://huggingface.co/api/models/ByteDance/Hyper-SD — every
# one is 269 MB, so the whole set is ~1.6 GB. The directory is gitignored
# (.gitignore:30), so none of this enters the repository.
FILES = [
    "Hyper-SD15-1step-lora.safetensors",
    "Hyper-SD15-2steps-lora.safetensors",
    "Hyper-SD15-4steps-lora.safetensors",
    "Hyper-SD15-8steps-lora.safetensors",
    "Hyper-SD15-8steps-CFG-lora.safetensors",
    "Hyper-SD15-12steps-CFG-lora.safetensors",
]

try:
    from huggingface_hub import hf_hub_download
except ImportError:
    sys.exit(
        "huggingface_hub is missing. It ships as a diffusers dependency, so this\n"
        "probably means the wrong interpreter:\n"
        "  tools\\sd15\\.venv\\Scripts\\python.exe tools\\sd15\\fetch_loras.py\n"
    )


def main() -> int:
    LORA_DIR.mkdir(parents=True, exist_ok=True)
    print(f"[fetch] into {LORA_DIR}")

    downloaded = skipped = failed = 0

    for name in FILES:
        target = LORA_DIR / name
        # Idempotent by design: this script is the documented install step and
        # will be re-run after any change to the list.
        if target.is_file() and target.stat().st_size > 0:
            print(f"[fetch] have  {name} ({target.stat().st_size / 1e6:.0f} MB)")
            skipped += 1
            continue

        print(f"[fetch] get   {name}")
        try:
            hf_hub_download(repo_id=REPO, filename=name, local_dir=str(LORA_DIR))
        except Exception as exc:  # noqa: BLE001
            # One failure must not abandon the other five — a partial set is
            # still usable, and the summary says what is missing.
            print(f"[fetch] FAIL  {name}: {type(exc).__name__}: {exc}")
            failed += 1
            continue
        downloaded += 1

    total = sum(p.stat().st_size for p in LORA_DIR.glob("*.safetensors"))
    print(
        f"\n[fetch] {downloaded} downloaded, {skipped} already present, {failed} failed. "
        f"{LORA_DIR.name}/ now holds {total / 1e9:.2f} GB"
    )

    if failed:
        print("[fetch] re-run to retry the failures; completed files are skipped.")
        return 1

    print("[fetch] restart server.py — LoRAs are discovered at startup, not per request.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
