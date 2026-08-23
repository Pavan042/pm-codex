"""
Does SDXL Lightning run on this machine at all? A measurement, not a provider.

WHY THIS EXISTS: SDXL Lightning is a good model and the obvious thing to want.
The received wisdom is that a 4 GB card rules it out, and that is not quite
right — `enable_sequential_cpu_offload()` streams submodules to the GPU one at a
time and the 4 GB stops being the binding constraint. What binds instead is
SYSTEM RAM, because offloading is precisely a decision to hold the weights in
RAM rather than VRAM. SDXL in fp16 is roughly:

    UNet             5.0 GB
    text encoder 1   0.25 GB   (CLIP-L)
    text encoder 2   1.4 GB    (OpenCLIP bigG)
    VAE              0.16 GB
    ------------------------
                    ~6.9 GB

This machine has 8 GB of system RAM total, shared with Windows and a browser. If
the weights do not fit, they go to the pagefile, and a denoise step that reads
gigabytes off an SSD is not "slow" — it is broken in a way that still returns an
image eventually, which is the worst kind of result to design around.

SO THE POINT IS TO GET A NUMBER, and to fail cleanly rather than thrash.

TWO PASSES, WHICH IS THE ONLY REASON THIS MIGHT WORK. Prompt encoding needs the
1.65 GB of text encoders; denoising does not. Running them in the SAME process
means paying for both at once. So:

    stage 1  load ONLY the text encoders, encode the prompt, save embeddings,
             EXIT — which returns 1.65 GB to the OS, properly, because process
             teardown is the one deallocation that always works
    stage 2  load ONLY UNet + VAE, generate from the saved embeddings

That drops peak resident weights from ~6.9 GB to ~5.2 GB. On an 8 GB machine
that is the difference between measuring something and measuring the pagefile.

Each stage runs as a subprocess with a timeout, because a diffusers call that has
gone to swap cannot be interrupted from inside the process running it.

NOT WIRED INTO THE CMS, deliberately. If the verdict comes back usable, wiring it
up is a separate decision with a separate review.

Run it:
    tools\\sd15\\.venv\\Scripts\\python.exe tools\\sdxl-probe\\probe.py

Close Chrome and Notion first — the preflight will tell you if you did not.
"""

import argparse
import ctypes
import ctypes.wintypes
import json
import subprocess
import sys
import time
from pathlib import Path

OUT_DIR = Path(__file__).parent / "out"
EMBEDS = OUT_DIR / "embeds.pt"
IMAGE = OUT_DIR / "sdxl-lightning-4step.png"
VERDICT = OUT_DIR / "verdict.md"

BASE_REPO = "stabilityai/stable-diffusion-xl-base-1.0"
LIGHTNING_REPO = "ByteDance/SDXL-Lightning"
LIGHTNING_LORA = "sdxl_lightning_4step_lora.safetensors"
# SDXL's own fp16 VAE produces NaNs on some inputs, which decode to a BLACK
# IMAGE. That would look exactly like a failed probe while actually being a
# working one, so the community fp16 fix is used instead — a false negative here
# would be worse than the extra 160 MB.
VAE_REPO = "madebyollin/sdxl-vae-fp16-fix"

# SDXL's 16:9 training bucket. The project's SD 1.5 pipeline renders 768x432, but
# SDXL falls apart below about 1 MP, so testing it at 768x432 would measure the
# wrong thing. 1024x576 is 1.4x the pixels, and that is part of the honest cost.
WIDTH, HEIGHT = 1024, 576
STEPS = 4
GUIDANCE = 0.0  # SDXL-Lightning's documented setting: CFG off.

# Same scene as the SD 1.5 bench, so the two are comparable by eye.
PROMPT = (
    "flat vector illustration, flat design, flat colour fill, thin outlines, muted palette, "
    "straight-on eye level view, wall and floor visible, empty room, "
    "an empty office meeting room, a large clean empty whiteboard mounted on the far wall, "
    "nothing written on it, warm grey walls, pale grey-green floor, soft daylight, "
    "one small chair at the far right, wide empty floor across the foreground"
)

SEED = 770815
MIN_FREE_RAM_GB = 5.5
DEFAULT_TIMEOUT = 1800


# ---------------------------------------------------------------------------
# Memory instrumentation via ctypes — no psutil, because this venv does not have
# it and the probe should not need a new dependency to answer a RAM question.
# ---------------------------------------------------------------------------
class MEMORYSTATUSEX(ctypes.Structure):
    _fields_ = [
        ("dwLength", ctypes.c_ulong),
        ("dwMemoryLoad", ctypes.c_ulong),
        ("ullTotalPhys", ctypes.c_ulonglong),
        ("ullAvailPhys", ctypes.c_ulonglong),
        ("ullTotalPageFile", ctypes.c_ulonglong),
        ("ullAvailPageFile", ctypes.c_ulonglong),
        ("ullTotalVirtual", ctypes.c_ulonglong),
        ("ullAvailVirtual", ctypes.c_ulonglong),
        ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
    ]


class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("cb", ctypes.wintypes.DWORD),
        ("PageFaultCount", ctypes.wintypes.DWORD),
        ("PeakWorkingSetSize", ctypes.c_size_t),
        ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
        ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t),
        ("PeakPagefileUsage", ctypes.c_size_t),
    ]


def ram() -> dict:
    stat = MEMORYSTATUSEX()
    stat.dwLength = ctypes.sizeof(stat)
    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat))
    return {
        "total_gb": round(stat.ullTotalPhys / 1e9, 2),
        "free_gb": round(stat.ullAvailPhys / 1e9, 2),
        "load_pct": stat.dwMemoryLoad,
    }


def process_memory() -> dict:
    counters = PROCESS_MEMORY_COUNTERS()
    counters.cb = ctypes.sizeof(counters)
    ctypes.windll.psapi.GetProcessMemoryInfo(
        ctypes.windll.kernel32.GetCurrentProcess(), ctypes.byref(counters), counters.cb
    )
    return {
        # The number that decides the verdict: how much this process actually
        # held in RAM at its worst.
        "peak_working_set_gb": round(counters.PeakWorkingSetSize / 1e9, 2),
        "peak_pagefile_gb": round(counters.PeakPagefileUsage / 1e9, 2),
        # Hard paging shows up here. A few thousand faults is normal startup;
        # millions means the denoise loop was reading off the disk.
        "page_faults": counters.PageFaultCount,
    }


def log(stage: str, msg: str) -> None:
    print(f"[{stage}] {msg}", flush=True)


# ---------------------------------------------------------------------------
# Stage 1 — encode the prompt, then die so the encoders are really gone.
# ---------------------------------------------------------------------------
def stage_encode() -> int:
    import torch
    from diffusers import StableDiffusionXLPipeline

    log("encode", f"ram at start: {ram()}")
    log("encode", "loading text encoders only (unet=None, vae=None)")
    started = time.time()

    # Passing None for a component tells from_pretrained to skip loading it.
    # Without this the 5 GB UNet arrives before a single token is encoded, and on
    # this machine that alone is the whole experiment over.
    pipe = StableDiffusionXLPipeline.from_pretrained(
        BASE_REPO,
        unet=None,
        vae=None,
        torch_dtype=torch.float16,
        variant="fp16",
        use_safetensors=True,
    )
    log("encode", f"loaded in {time.time() - started:.1f}s · ram {ram()}")

    # SDXL needs the pooled embedding as well as the sequence one, and both text
    # encoders contribute. Let the pipeline's own encode_prompt do it rather than
    # reimplementing which hidden layer to take.
    with torch.no_grad():
        prompt_embeds, _, pooled, _ = pipe.encode_prompt(
            prompt=PROMPT,
            prompt_2=None,
            device="cpu",
            num_images_per_prompt=1,
            # Guidance is 0 for SDXL-Lightning, so there is no negative branch to
            # encode. Asking for one would cost time and produce a tensor that is
            # never subtracted from anything.
            do_classifier_free_guidance=False,
        )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    torch.save({"prompt_embeds": prompt_embeds, "pooled": pooled}, EMBEDS)

    stats = process_memory()
    log("encode", f"saved {EMBEDS.name} · peak working set {stats['peak_working_set_gb']} GB")
    print(json.dumps({"stage": "encode", "ok": True, **stats, "ram": ram()}))
    return 0


# ---------------------------------------------------------------------------
# Stage 2 — the actual measurement.
# ---------------------------------------------------------------------------
def stage_generate() -> int:
    import torch
    from diffusers import AutoencoderKL, EulerDiscreteScheduler, StableDiffusionXLPipeline
    from huggingface_hub import hf_hub_download

    if not EMBEDS.is_file():
        log("generate", f"no embeddings at {EMBEDS}; stage 1 did not finish")
        return 1

    log("generate", f"ram at start: {ram()}")
    saved = torch.load(EMBEDS, weights_only=True)

    log("generate", "loading unet + vae only (text encoders left out)")
    started = time.time()
    vae = AutoencoderKL.from_pretrained(VAE_REPO, torch_dtype=torch.float16)
    pipe = StableDiffusionXLPipeline.from_pretrained(
        BASE_REPO,
        vae=vae,
        # Already encoded in stage 1. Leaving these out is what keeps this
        # process under ~5.2 GB instead of ~6.9 GB.
        text_encoder=None,
        text_encoder_2=None,
        tokenizer=None,
        tokenizer_2=None,
        torch_dtype=torch.float16,
        variant="fp16",
        use_safetensors=True,
    )
    log("generate", f"pipeline in {time.time() - started:.1f}s · ram {ram()}")

    log("generate", f"applying {LIGHTNING_LORA}")
    pipe.load_lora_weights(hf_hub_download(LIGHTNING_REPO, LIGHTNING_LORA))
    # Fused rather than kept as an adapter: this process generates exactly one
    # image and then exits, so there is nothing to swap, and fusing is what the
    # SDXL-Lightning card documents. Must happen BEFORE offload hooks are
    # installed, while the weights are still plainly reachable.
    pipe.fuse_lora()

    # Euler + trailing at guidance 0 is SDXL-Lightning's documented recipe. The
    # step count must match the checkpoint: a 4-step LoRA at 20 steps is worse,
    # not better.
    pipe.scheduler = EulerDiscreteScheduler.from_config(
        pipe.scheduler.config, timestep_spacing="trailing"
    )

    # NOT .to("cuda"). Sequential offload owns device placement, and moving the
    # pipeline first would defeat it by requiring all 5 GB in VRAM at once.
    pipe.enable_sequential_cpu_offload()
    pipe.vae.enable_tiling()
    log("generate", f"offload enabled · ram {ram()}")

    generator = torch.Generator(device="cpu").manual_seed(SEED)
    log("generate", f"generating {WIDTH}x{HEIGHT} · {STEPS} steps · guidance {GUIDANCE}")
    gen_started = time.time()

    try:
        result = pipe(
            prompt_embeds=saved["prompt_embeds"],
            pooled_prompt_embeds=saved["pooled"],
            width=WIDTH,
            height=HEIGHT,
            num_inference_steps=STEPS,
            guidance_scale=GUIDANCE,
            generator=generator,
        )
    except torch.cuda.OutOfMemoryError as exc:
        torch.cuda.empty_cache()
        print(json.dumps({"stage": "generate", "ok": False, "reason": f"CUDA OOM: {exc}", **process_memory()}))
        return 1
    except MemoryError as exc:
        print(json.dumps({"stage": "generate", "ok": False, "reason": f"host OOM: {exc}", **process_memory()}))
        return 1

    seconds = time.time() - gen_started
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    result.images[0].save(IMAGE)

    stats = process_memory()
    log("generate", f"done in {seconds:.1f}s · {stats}")
    print(
        json.dumps(
            {
                "stage": "generate", "ok": True, "seconds": round(seconds, 1),
                "width": WIDTH, "height": HEIGHT, "steps": STEPS,
                "image": str(IMAGE), **stats, "ram": ram(),
            }
        )
    )
    return 0


# ---------------------------------------------------------------------------
# Orchestrator.
# ---------------------------------------------------------------------------
def run_stage(stage: str, timeout: int) -> tuple[int, dict | None, str]:
    """Each stage is a subprocess so it can be timed out and so its memory is
    genuinely released when it ends."""
    proc = subprocess.run(
        [sys.executable, str(Path(__file__).resolve()), "--stage", stage],
        capture_output=True,
        text=True,
        timeout=None if timeout <= 0 else timeout,
    )
    payload = None
    for line in reversed(proc.stdout.splitlines()):
        line = line.strip()
        if line.startswith("{"):
            try:
                payload = json.loads(line)
                break
            except json.JSONDecodeError:
                continue
    return proc.returncode, payload, proc.stdout + proc.stderr


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=["encode", "generate"], help="internal; run one stage in-process")
    ap.add_argument("--timeout", type=int, default=DEFAULT_TIMEOUT, help="seconds for the generate stage, 0 for none")
    ap.add_argument("--force", action="store_true", help="run even if free RAM is below the threshold")
    args = ap.parse_args()

    if args.stage == "encode":
        return stage_encode()
    if args.stage == "generate":
        return stage_generate()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    mem = ram()
    print("=" * 72)
    print("SDXL Lightning feasibility probe")
    print("=" * 72)
    print(f"RAM: {mem['free_gb']} GB free of {mem['total_gb']} GB ({mem['load_pct']}% in use)")
    print(f"Need roughly {MIN_FREE_RAM_GB} GB free — UNet 5.0 + VAE 0.16 plus room to work.\n")

    if mem["free_gb"] < MIN_FREE_RAM_GB and not args.force:
        print(
            f"STOPPING: {mem['free_gb']} GB free is below the {MIN_FREE_RAM_GB} GB threshold.\n\n"
            "Close Chrome and Notion — between them they are usually most of the gap — and\n"
            "stop the SD 1.5 server if it is running, then try again.\n\n"
            "This is a refusal on purpose. Running anyway would push the weights into the\n"
            "pagefile, and the number that came back would measure your SSD rather than\n"
            "SDXL. Pass --force if you want that anyway.\n"
        )
        VERDICT.write_text(
            "# SDXL Lightning probe — did not run\n\n"
            f"Refused at preflight: {mem['free_gb']} GB free of {mem['total_gb']} GB, "
            f"below the {MIN_FREE_RAM_GB} GB needed.\n\n"
            "SDXL fp16 needs ~5.2 GB resident even with the text encoders run in a separate\n"
            "pass. That is the binding constraint on this machine — not the 4 GB of VRAM,\n"
            "which sequential offload works around.\n",
            encoding="utf-8",
        )
        return 2

    results: dict[str, dict | None] = {}

    for stage, timeout in (("encode", 900), ("generate", args.timeout)):
        print(f"--- stage: {stage} (timeout {timeout or 'none'}s) ---")
        started = time.time()
        try:
            code, payload, output = run_stage(stage, timeout)
        except subprocess.TimeoutExpired:
            print(f"TIMED OUT after {timeout}s.\n")
            results[stage] = {"ok": False, "reason": f"timed out after {timeout}s"}
            break

        tail = "\n".join(output.strip().splitlines()[-12:])
        print(tail)
        print(f"--- {stage}: exit {code} in {time.time() - started:.1f}s ---\n")

        results[stage] = payload or {"ok": code == 0, "reason": "no JSON summary"}
        if code != 0:
            break

    gen = results.get("generate") or {}
    ok = bool(gen.get("ok"))

    lines = ["# SDXL Lightning on this machine — measured", ""]
    lines.append(f"- RAM: **{mem['total_gb']} GB total**, {mem['free_gb']} GB free at preflight  ")
    lines.append(f"- Target: {WIDTH}x{HEIGHT}, {STEPS} steps, guidance {GUIDANCE} (SDXL-Lightning 4-step LoRA)  ")
    lines.append("")

    if ok:
        faults = gen.get("page_faults", 0)
        paged = faults > 5_000_000
        lines += [
            "## It ran",
            "",
            f"| | |",
            f"|---|---|",
            f"| Seconds per image | **{gen.get('seconds')}** |",
            f"| Peak working set | {gen.get('peak_working_set_gb')} GB |",
            f"| Peak pagefile | {gen.get('peak_pagefile_gb')} GB |",
            f"| Page faults | {faults:,} |",
            "",
            f"Heavy paging: **{'yes' if paged else 'no'}**. "
            + (
                "The number above is mostly disk latency, not compute — treat it as a "
                "floor on how bad it gets, not a usable speed."
                if paged
                else "The weights stayed resident, so this is a real compute number."
            ),
            "",
            f"Image: `{IMAGE.name}`. Compare it against the SD 1.5 bench sheets before "
            "concluding anything about quality.",
        ]
    else:
        reason = gen.get("reason") or (results.get("encode") or {}).get("reason") or "see output above"
        lines += [
            "## It did not run",
            "",
            f"Reason: {reason}",
            "",
            "This is the expected outcome and the reason it was worth measuring rather than",
            "asserting. SDXL fp16 needs ~5.2 GB resident with the text encoders split into a",
            "separate pass, against 8 GB of system RAM shared with the OS.",
            "",
            "**The 4 GB of VRAM is not what stops it** — `enable_sequential_cpu_offload()`",
            "handles that. Offloading just moves the problem from VRAM to RAM, and there is",
            "less headroom in RAM than the VRAM figure suggests.",
        ]

    lines += [
        "",
        "## What to do instead",
        "",
        "Few-step generation is available on SD 1.5 via ByteDance's Hyper-SD LoRAs, which",
        "are 269 MB each and run in the existing pipeline. See `tools/sd15/bench-out/results.md`",
        "for measured timings. Note the CFG caveat: the 1/2/4/8-step variants need guidance 0,",
        "which makes the negative prompt inert.",
        "",
        "---",
        "",
        "*Generated by tools/sdxl-probe/probe.py and must be reviewed before business or",
        "regulatory use.*",
    ]

    VERDICT.write_text("\n".join(lines), encoding="utf-8")
    print("=" * 72)
    print(f"VERDICT: {'ran' if ok else 'did not run'} — written to {VERDICT}")
    print("=" * 72)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
