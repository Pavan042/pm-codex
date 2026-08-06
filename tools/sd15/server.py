"""
Local Stable Diffusion 1.5 image server for the Codex CMS.

WHY THIS IS A SERVER AND NOT A SCRIPT: loading SD 1.5 onto a GPU takes 20-40
seconds. A CLI invoked per image would pay that every time and dominate the
actual 30-second generation. The model loads once here and stays resident.

WHY IT IS NOT PART OF THE NEXT APP: PyTorch is Python, and this project runs
Python 3.14 where PyTorch has no wheels. It lives in its own 3.11 virtualenv
under tools/sd15/.venv, deliberately separate from the pure-stdlib scripts in
tools/ that the rest of the project relies on.

TUNED FOR 4 GB OF VRAM (a GTX 1050 Ti), which is the whole reason SD 1.5 is the
right model here rather than anything newer:

  fp16 weights          halves ~3.4 GB down to ~1.7 GB
  attention slicing     computes attention in chunks instead of one big tensor
  VAE slicing           decodes the latent in strips; the decode, not the
                        denoise, is what OOMs a 4 GB card at 768x432
  no safety checker     it is a second model in VRAM, and every prompt here is
                        an empty office. Kept off deliberately, not by accident.

Run it:
    tools\\sd15\\.venv\\Scripts\\python.exe tools\\sd15\\server.py

First run downloads ~2 GB of weights to the HuggingFace cache. No token needed:
SD 1.5 is an open checkpoint.
"""

import base64
import io
import os
import sys
import time
from pathlib import Path

MODEL_ID = os.environ.get("SD15_MODEL", "stable-diffusion-v1-5/stable-diffusion-v1-5")
PORT = int(os.environ.get("SD15_PORT", "7860"))

# LoRA weights, dropped in as files. Discovered at startup rather than
# configured, so adding a style is a file copy and a restart — no code change.
#
# WHY THESE ARE NEEDED: base SD 1.5's prior for "office" is a stock photograph.
# Two attempts at the flat-vector register came back as a 3D architectural
# render and then a high-angle photo with pseudo-text on a sign, and the second
# was WORSE despite heavier negative prompting. A prior that strong is not
# beaten by prompt weighting; it is beaten by weights trained on the target
# style. See STATE.md.
LORA_DIR = Path(__file__).parent / "loras"
# Bound to loopback ONLY. This server has no authentication of any kind and
# will happily generate whatever it is asked to; it must not be reachable off
# this machine.
HOST = "127.0.0.1"

# The token budget that shapes web/src/lib/images/prompt-sd15.ts.
CLIP_LIMIT = 77

try:
    import torch
    from diffusers import StableDiffusionPipeline, DPMSolverMultistepScheduler
    from fastapi import FastAPI
    from fastapi.responses import JSONResponse
    from pydantic import BaseModel
    from safetensors.torch import load_file
    import uvicorn
except ImportError as exc:  # pragma: no cover - setup guidance, not logic
    sys.exit(
        f"Missing dependency: {exc.name}\n"
        "Install into this venv:\n"
        "  tools\\sd15\\.venv\\Scripts\\python.exe -m pip install -r tools\\sd15\\requirements.txt\n"
    )


def log(msg: str) -> None:
    print(f"[sd15] {msg}", flush=True)


class GenerateRequest(BaseModel):
    prompt: str
    negative_prompt: str = ""
    width: int = 768
    height: int = 432
    steps: int = 28
    guidance: float = 7.5
    seed: int | None = None
    # Filename inside tools/sd15/loras/, or None for base SD 1.5.
    lora: str | None = None
    # How hard to apply it. ~0.6-1.0 is the useful band: below that the base
    # model's photographic prior wins again, above ~1.2 the style eats the
    # content and rooms stop being rooms.
    lora_scale: float = 0.8


pipe = None
device = "cuda" if torch.cuda.is_available() else "cpu"
# Which LoRA is currently applied, so a repeat request does not reload it.
# Swapping costs a second or two; reloading it every image would be wasteful.
active_lora: str | None = None


def available_loras() -> list[str]:
    if not LORA_DIR.is_dir():
        return []
    return sorted(p.name for p in LORA_DIR.glob("*.safetensors"))


def apply_lora(name: str | None, scale: float) -> str | None:
    """
    Swap to a LoRA, or back to base. Returns a warning string, or None.

    Kohya-format files (which is what most published LoRAs are) are converted by
    diffusers on load, so `lora_unet_...` keys work without preprocessing.
    """
    global active_lora

    if name == active_lora and name is not None:
        # Already loaded; only the weight may have changed, which is cheap.
        try:
            pipe.set_adapters(["style"], adapter_weights=[scale])
        except Exception as exc:  # noqa: BLE001
            return f"could not re-weight LoRA: {exc}"
        return None

    if active_lora is not None:
        try:
            pipe.unload_lora_weights()
        except Exception as exc:  # noqa: BLE001
            log(f"warning: unload failed: {exc}")
        active_lora = None

    if name is None:
        return None

    path = LORA_DIR / name
    if not path.is_file():
        return f"LoRA {name!r} not found in {LORA_DIR}; generated on base SD 1.5 instead"

    # 1. As published.
    try:
        pipe.load_lora_weights(str(LORA_DIR), weight_name=name, adapter_name="style")
        pipe.set_adapters(["style"], adapter_weights=[scale])
        active_lora = name
        log(f"lora={name} scale={scale}")
        return None
    except Exception as exc:  # noqa: BLE001
        first_error = f"{type(exc).__name__}: {exc}"
        # A load that fails part-way leaves the adapter name registered, and the
        # retry below would then fail with a misleading "already in use".
        try:
            pipe.unload_lora_weights()
        except Exception:  # noqa: BLE001
            pass

    # 2. UNet only.
    #
    # Current diffusers raises `IndexError: list index out of range` in
    # get_peft_kwargs on kohya-era LoRAs whose text-encoder keys convert to an
    # empty rank dict — a format-versus-version mismatch, not a corrupt file.
    # The UNet half carries most of the visual style, so dropping `lora_te_*` and
    # loading the rest beats refusing: verified to work on
    # flat-illustration.safetensors, 576 of 792 tensors kept.
    try:
        state = load_file(str(path))
        unet_only = {k: v for k, v in state.items() if not k.startswith("lora_te")}
        dropped = len(state) - len(unet_only)
        if not unet_only:
            return f"could not load LoRA {name!r} ({first_error}); it has no UNet weights at all"

        pipe.load_lora_weights(unet_only, adapter_name="style")
        pipe.set_adapters(["style"], adapter_weights=[scale])
        active_lora = name
        log(f"lora={name} scale={scale} (unet-only, dropped {dropped} text-encoder tensors)")
        return (
            f"{name} would not load as published ({first_error}); applied its UNet weights only, "
            f"dropping {dropped} text-encoder tensors. The style will be slightly weaker than intended."
        )
    except Exception as exc:  # noqa: BLE001
        try:
            pipe.unload_lora_weights()
        except Exception:  # noqa: BLE001
            pass
        active_lora = None
        # Reported rather than fatal: an image on base SD 1.5 is worth more than
        # a failed request, as long as the response says which one you got.
        return (
            f"could not load LoRA {name!r} as published ({first_error}) or UNet-only "
            f"({type(exc).__name__}: {exc}); generated on base SD 1.5 instead"
        )


def load_pipeline():
    """Load once, at startup, so the first request is not 60 seconds slower."""
    global pipe
    log(f"torch {torch.__version__}, device={device}")
    if device == "cuda":
        log(f"gpu={torch.cuda.get_device_name(0)} vram={torch.cuda.get_device_properties(0).total_memory / 1e9:.1f}GB")
    else:
        log("WARNING: no CUDA device. This will work on CPU but take minutes per image.")

    dtype = torch.float16 if device == "cuda" else torch.float32
    log(f"loading {MODEL_ID} ({dtype}) — first run downloads ~2GB")
    started = time.time()

    p = StableDiffusionPipeline.from_pretrained(
        MODEL_ID,
        torch_dtype=dtype,
        # A second model in 4 GB of VRAM, guarding against a risk this workload
        # does not have. Every prompt is an empty room.
        safety_checker=None,
        requires_safety_checker=False,
    )

    # DPM++ 2M converges in ~25 steps where the default PNDM wants 50. On this
    # card that is the difference between 30 seconds and a minute per image.
    p.scheduler = DPMSolverMultistepScheduler.from_config(p.scheduler.config)

    p = p.to(device)
    if device == "cuda":
        p.enable_attention_slicing()
        p.enable_vae_slicing()

    log(f"ready in {time.time() - started:.1f}s")
    pipe = p


def encode_long_prompt(prompt: str, negative: str):
    """
    Get past CLIP's 77-token ceiling without silently truncating.

    diffusers raises no error and prints only a warning when a prompt is too
    long — it just drops the tail, which for our prompts would discard exactly
    the constraints that matter. This chunks the token ids into 75-token windows
    (77 minus BOS and EOS), encodes each, and concatenates along the sequence
    axis. Positive and negative are padded to the same number of chunks because
    classifier-free guidance subtracts one from the other and the shapes must
    agree.

    Adherence still degrades past two chunks. This raises the ceiling; it does
    not remove the reason to keep prompts short.
    """
    tokenizer, encoder = pipe.tokenizer, pipe.text_encoder
    max_chunk = tokenizer.model_max_length - 2  # room for BOS + EOS

    def chunk_ids(text: str):
        ids = tokenizer(text, truncation=False, add_special_tokens=False).input_ids
        if not ids:
            ids = []
        return [ids[i : i + max_chunk] for i in range(0, len(ids), max_chunk)] or [[]]

    pos_chunks, neg_chunks = chunk_ids(prompt), chunk_ids(negative)
    # Equalise chunk counts so the two embeddings can be subtracted.
    while len(pos_chunks) < len(neg_chunks):
        pos_chunks.append([])
    while len(neg_chunks) < len(pos_chunks):
        neg_chunks.append([])

    def embed(chunks):
        out = []
        for ids in chunks:
            padded = [tokenizer.bos_token_id] + ids + [tokenizer.eos_token_id]
            padded += [tokenizer.eos_token_id] * (tokenizer.model_max_length - len(padded))
            padded = padded[: tokenizer.model_max_length]
            tensor = torch.tensor([padded], device=device)
            with torch.no_grad():
                out.append(encoder(tensor)[0])
        return torch.cat(out, dim=1)

    return embed(pos_chunks), embed(neg_chunks)


app = FastAPI(title="Codex SD 1.5")


@app.get("/health")
def health():
    return {
        "ok": pipe is not None,
        "model": MODEL_ID,
        "device": device,
        "gpu": torch.cuda.get_device_name(0) if device == "cuda" else None,
        "clip_token_limit": CLIP_LIMIT,
        # The CMS builds its style dropdown from this, so dropping a file into
        # tools/sd15/loras/ and restarting is the whole install procedure.
        "loras": available_loras(),
        "active_lora": active_lora,
    }


@app.post("/generate")
def generate(req: GenerateRequest):
    if pipe is None:
        return JSONResponse({"error": "pipeline not loaded"}, status_code=503)

    # The VAE downsamples by 8, so anything else is a hard failure deep in the
    # stack rather than a clear message here.
    if req.width % 8 or req.height % 8:
        return JSONResponse(
            {"error": f"width and height must be multiples of 8, got {req.width}x{req.height}"},
            status_code=422,
        )

    seed = req.seed if req.seed is not None else int(torch.randint(0, 2**31 - 1, (1,)).item())
    generator = torch.Generator(device=device).manual_seed(seed)

    lora_warning = apply_lora(req.lora, req.lora_scale)

    started = time.time()
    log(f"generating {req.width}x{req.height} steps={req.steps} seed={seed} guidance={req.guidance}")

    try:
        prompt_embeds, negative_embeds = encode_long_prompt(req.prompt, req.negative_prompt)
        result = pipe(
            prompt_embeds=prompt_embeds,
            negative_prompt_embeds=negative_embeds,
            width=req.width,
            height=req.height,
            num_inference_steps=req.steps,
            guidance_scale=req.guidance,
            generator=generator,
        )
    except torch.cuda.OutOfMemoryError:
        torch.cuda.empty_cache()
        return JSONResponse(
            {
                "error": (
                    f"CUDA out of memory at {req.width}x{req.height}. This card has 4GB; "
                    "try 640x360, or lower steps. VRAM has been released."
                )
            },
            status_code=507,
        )
    except Exception as exc:  # noqa: BLE001 - surface the real cause to the CMS
        return JSONResponse({"error": f"{type(exc).__name__}: {exc}"}, status_code=500)

    image = result.images[0]
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    elapsed = time.time() - started
    log(f"done in {elapsed:.1f}s")

    return {
        "image_base64": base64.b64encode(buffer.getvalue()).decode("ascii"),
        "mime_type": "image/png",
        "seed": seed,
        "model": MODEL_ID,
        # Reported, not assumed: the CMS records this on the revision, and a
        # LoRA that silently failed to load must not be recorded as applied.
        "lora": active_lora,
        "lora_scale": req.lora_scale if active_lora else None,
        "warning": lora_warning,
        "width": image.width,
        "height": image.height,
        "seconds": round(elapsed, 1),
    }


if __name__ == "__main__":
    load_pipeline()
    found = available_loras()
    log(f"loras available: {', '.join(found) if found else '(none — base SD 1.5 only)'}")
    log(f"listening on http://{HOST}:{PORT}")
    uvicorn.run(app, host=HOST, port=PORT, log_level="warning")
