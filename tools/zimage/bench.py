"""
Z-Image-Turbo on the same four covers. The third candidate, and the best-founded one.

WHY THIS MODEL, after SDXL and PixArt both failed. The four test covers all turn
on quantity, absence or comparison, and the results so far separate cleanly by
ONE property — what encodes the prompt:

    SD 1.5      CLIP, 77 tokens          0 / 4
    SDXL        CLIP x2, 77 tokens       0 / 4   ("two-pan balance scale" -> frying pans)
    PixArt-S    T5-XXL, real sentences   1 clean, 2 partial, 1 fail

The jump is the encoder, not the size or the year: SDXL is the newer, larger,
better-looking model and it scored the same zero as SD 1.5. Z-Image goes a step
further than PixArt — its text encoder is a full LLM (Qwen) rather than T5, which
is the strongest prompt-understanding available in a model this size.

FOUR REASONS IT SUITS THIS PROJECT SPECIFICALLY, beyond the encoder:

  1. web/src/lib/images/fal.ts ALREADY TARGETS Z-IMAGE-TURBO. The hosted provider
     this project chose and the local model here are the same weights, so a
     prompt that works locally works there and vice versa. Nothing else on the
     shortlist has that property.
  2. A flat-vector-illustration LoRA exists for it. PixArt's fatal weakness was
     having no style-lock path at all, and STATE.md calls the style LoRA
     mandatory.
  3. Turbo is 8 steps against PixArt's 20, on a 6B model — so despite being ten
     times PixArt's transformer it should not be ten times slower.
  4. Apache-2.0. FLUX.1-dev, the other high-adherence option, is non-commercial
     and this site is live.

THE THING TO WATCH, and the reason this file checks it explicitly: Turbo variants
are usually guidance-distilled, and a distilled model ignores the negative
prompt. That is how SDXL-Lightning was disqualified, and STATE.md records the
same trap for SD 1.5's Hyper-SD LoRAs. This project enforces "no people, no text"
almost entirely through the negative, so `--guidance` is exposed and the run
prints what it used. If the negative turns out to be inert, that is a finding
about the model, not a bug here.

Run it:
    tools\\sd15\\.venv\\Scripts\\python.exe tools\\zimage\\bench.py
"""

import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from cover_cases import CASES, NEGATIVE, STYLE  # noqa: E402  the shared test, see tools/cover_cases.py

OUT_DIR = Path(__file__).parent / "out"
REPO = "Tongyi-MAI/Z-Image-Turbo"

WIDTH, HEIGHT = 1024, 576
STEPS = 8          # the Turbo distillation's documented count
GUIDANCE = 1.0     # overridden by --guidance; see the header on why this matters


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seeds", type=int, default=2)
    ap.add_argument("--steps", type=int, default=STEPS)
    ap.add_argument("--guidance", type=float, default=GUIDANCE)
    ap.add_argument("--dtype", choices=["bf16", "fp32", "fp16"], default="bf16")
    args = ap.parse_args()

    import torch
    from diffusers import ZImagePipeline

    # fp16 IS NOT THE SAFE DEFAULT HERE, and the first run proved it: every image
    # came back pure black. Z-Image is trained in bf16, whose exponent range fp16
    # does not have, so activations overflow to inf, propagate as NaN and decode
    # to a black frame. It fails SILENTLY — no warning, no error, exit code 0 —
    # which is the worst possible failure for a bench, because a black picture
    # looks like a verdict about the model rather than a broken numeric format.
    #
    # This card (Pascal, compute 6.1) has no bf16 tensor cores, so bf16 here is
    # emulated and slower than fp16 would have been. That is the correct trade:
    # a slow real image beats a fast black one. torch.cuda.is_bf16_supported()
    # returns True on this card and cannot be used to decide — it reports
    # emulation, not hardware.
    DTYPES = {"bf16": torch.bfloat16, "fp32": torch.float32, "fp16": torch.float16}
    dtype = DTYPES[args.dtype]

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    print(f"loading {REPO} (6B + LLM encoder) in {args.dtype}", flush=True)
    t0 = time.time()
    pipe = ZImagePipeline.from_pretrained(REPO, torch_dtype=dtype)

    # 6B of transformer plus an LLM encoder will not fit in 4.3 GB of VRAM.
    # Sequential offload streams them from the 34 GB of system RAM — the same
    # mechanism the SDXL probe measured at zero page faults on this machine.
    pipe.enable_sequential_cpu_offload()
    # Guarded rather than called: not every pipeline class defines it, and
    # ZImagePipeline does not. At 1024x576 the VAE is not the memory problem
    # anyway — the 6B transformer is — so its absence costs nothing here.
    if hasattr(pipe, "enable_vae_slicing"):
        pipe.enable_vae_slicing()
    print(f"  loaded in {time.time() - t0:.0f}s", flush=True)

    # Stated rather than assumed. At guidance 1.0 there is no negative branch to
    # subtract, so NEGATIVE is inert whatever it contains.
    applied = args.guidance > 1.0
    print(f"  guidance {args.guidance} -> negative prompt "
          f"{'APPLIES' if applied else 'IS INERT'}\n", flush=True)

    total, count = 0.0, 0
    blanks: list[str] = []
    for key, subject in CASES.items():
        for s in range(args.seeds):
            t0 = time.time()
            image = pipe(
                prompt=STYLE + subject,
                negative_prompt=NEGATIVE if applied else None,
                num_inference_steps=args.steps,
                guidance_scale=args.guidance,
                width=WIDTH,
                height=HEIGHT,
                generator=torch.Generator("cpu").manual_seed(770815 + s),
            ).images[0]
            secs = time.time() - t0
            total += secs
            count += 1
            image.save(OUT_DIR / f"{key}--{s + 1}.png")

            # Say it out loud. A NaN decode is indistinguishable from a bad
            # generation in a directory listing, and the whole point of a bench
            # is that its output can be trusted as evidence about the MODEL.
            black = image.convert("L").getextrema() == (0, 0)
            flag = "  <-- BLACK FRAME (numeric overflow, not a model verdict)" if black else ""
            print(f"  {key} v{s + 1}: {secs:.0f}s{flag}", flush=True)
            if black:
                blanks.append(key)

    print(f"\n{count} images, {total / max(count, 1):.0f}s each -> {OUT_DIR}")

    if blanks:
        print(f"\n{len(blanks)} of {count} images came back BLACK. These are NUMERIC")
        print("failures, not model failures — nothing here says anything about whether")
        print(f"{REPO} can draw these covers. Re-run with --dtype fp32 before concluding.")
        return 1

    print("\nJudge adherence first: does the picture show the quantity or comparison")
    print("the prompt asked for? Style is the second question and the fixable one.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
