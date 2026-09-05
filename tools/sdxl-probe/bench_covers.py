"""
SDXL on the four cover prompts in tools/cover_cases.py. A comparison, not a provider.

WHY BASE SDXL AND NOT LIGHTNING. tools/sdxl-probe/probe.py measured SDXL-Lightning
at 27.3 s/image, and that number is not usable here: Lightning is guidance-
distilled and documented to run at CFG 0, which makes the negative prompt INERT.
This project enforces "no people, no text, no lettering" almost entirely through
the negative — STATE.md records the same trap for the Hyper-SD speed LoRAs on SD
1.5 — so a bench at CFG 0 would measure a model that cannot obey the one
constraint every cover depends on. Base SDXL at real guidance is slower and is
the only honest comparison.

WHAT IS BEING COMPARED, and it is one thing. Every candidate gets the same four
subjects, the same style sentence and the same negative, all imported from
tools/cover_cases.py. The four are covers SD 1.5 failed on, and all four fail the
same way — quantity, absence, comparison. Aesthetics are judged second, because
style is fixable with a LoRA and an encoder that cannot count is not.

THE RESULT, kept because the weights are 8 GB and someone will be tempted again:
SDXL scored 0/4, the same as SD 1.5, while producing by far the best-LOOKING
images of any candidate — flat, muted, near the house style with no LoRA at all.
Asked for "a two-pan balance scale" it drew FRYING PANS ON A STOVE. It is a
better renderer and the same bag-of-words reader, so it does not fix covers. It
was run WITHOUT a style LoRA, which is fair to it: the failure was adherence,
which no style LoRA addresses. `--lora` remains for anyone testing the register.

Run it:
    tools\\sd15\\.venv\\Scripts\\python.exe tools\\sdxl-probe\\bench_covers.py
"""

import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from cover_cases import CASES, NEGATIVE, STYLE  # noqa: E402  the shared test, see tools/cover_cases.py

OUT_DIR = Path(__file__).parent / "out-covers"
REPO = "stabilityai/stable-diffusion-xl-base-1.0"
VAE_REPO = "madebyollin/sdxl-vae-fp16-fix"

WIDTH, HEIGHT = 1024, 576
STEPS = 30
GUIDANCE = 7.0  # real CFG, so NEGATIVE applies — the entire reason for this file


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seeds", type=int, default=2)
    ap.add_argument("--steps", type=int, default=STEPS)
    ap.add_argument("--lora", help="path to a flat-vector SDXL LoRA .safetensors")
    ap.add_argument("--lora-scale", type=float, default=0.8)
    args = ap.parse_args()

    import torch
    from diffusers import AutoencoderKL, StableDiffusionXLPipeline

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # The stock fp16 VAE emits NaNs that decode to a BLACK IMAGE — which would
    # read as a failed bench rather than a broken decoder. Same fix, same reason,
    # as probe.py.
    vae = AutoencoderKL.from_pretrained(VAE_REPO, torch_dtype=torch.float16)
    pipe = StableDiffusionXLPipeline.from_pretrained(
        REPO, vae=vae, torch_dtype=torch.float16, variant="fp16", use_safetensors=True
    )

    if args.lora:
        pipe.load_lora_weights(args.lora)
        pipe.fuse_lora(lora_scale=args.lora_scale)
        print(f"style LoRA fused at {args.lora_scale}: {Path(args.lora).name}")

    # The 5 GB UNet does not fit in 4.3 GB of VRAM. Sequential offload streams it
    # submodule by submodule from the 34 GB of system RAM, which is exactly the
    # thing that was impossible on this machine at 8 GB.
    pipe.enable_sequential_cpu_offload()
    pipe.enable_vae_slicing()

    total, count = 0.0, 0
    for key, subject in CASES.items():
        for s in range(args.seeds):
            t0 = time.time()
            image = pipe(
                prompt=STYLE + subject,
                negative_prompt=NEGATIVE,
                num_inference_steps=args.steps,
                guidance_scale=GUIDANCE,
                width=WIDTH,
                height=HEIGHT,
                generator=torch.Generator("cpu").manual_seed(770815 + s),
            ).images[0]
            secs = time.time() - t0
            total += secs
            count += 1
            image.save(OUT_DIR / f"{key}--{s + 1}.png")
            print(f"  {key} v{s + 1}: {secs:.0f}s", flush=True)

    print(f"\n{count} images, {total / max(count, 1):.0f}s each on average -> {OUT_DIR}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
