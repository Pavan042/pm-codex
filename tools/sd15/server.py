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

TWO KINDS OF LoRA, IN TWO SLOTS. A *style* LoRA changes what the image looks
like; a *speed* LoRA (ByteDance's Hyper-SD) changes how many steps it takes to
get there. They stack, so both are loaded as separate named adapters and
combined with `set_adapters`. See RECIPES below — the server, not the caller,
decides scheduler/steps/guidance for a given speed LoRA, because each one needs
a different trio and making the CMS carry that would guarantee drift.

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

# Filename prefix that marks a step-distillation LoRA rather than a style one.
# Both live in the same directory; the prefix is what sorts them into the two
# slots, so installing either is still a file copy plus a restart.
SPEED_PREFIX = "Hyper-SD15-"

# Speed LoRAs are applied at full strength. The Hyper-SD model card calls plain
# `fuse_lora()` with no scale argument for the SD 1.5 examples — unlike its
# FLUX/SD3 sections, which use 0.125 — so 1.0 is the documented value. Turning
# this down does not make the image "less fast", it makes the distillation
# partially applied, which is a worse image at the same step count.
SPEED_SCALE = 1.0

try:
    import torch
    from diffusers import (
        DDIMScheduler,
        DPMSolverMultistepScheduler,
        StableDiffusionImg2ImgPipeline,
        StableDiffusionPipeline,
        TCDScheduler,
    )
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


# ---------------------------------------------------------------------------
# Recipes: what each speed LoRA needs in order to work at all.
# ---------------------------------------------------------------------------
#
# A step-distillation LoRA is not a quality dial. Each one is trained for a
# specific scheduler, a specific step count and a specific guidance scale, and
# running it outside those is not "slightly off" — a 4-step LoRA at 28 steps
# with guidance 9.5 is a smeared mess. So the server owns the trio and the
# caller names a file. web/src/lib/images/localsd.ts sends no steps/guidance at
# all unless a human is deliberately overriding.
#
# THE GUIDANCE COLUMN IS THE ONE THAT MATTERS FOR THIS PROJECT. Guidance <= 1
# switches classifier-free guidance off, and with CFG off a NEGATIVE PROMPT DOES
# NOTHING WHATSOEVER. SD15_NEGATIVE in web/src/lib/images/prompt-sd15.ts is ~55
# tokens of "no people, no text, no isometric" and it is the main thing keeping
# these rooms usable. So the four guidance=0 variants are here to be measured,
# not to ship; the two CFG-preserved ones are the candidates. `generate()`
# refuses to let that happen silently — see the inert-negative warning.
#
# `timestep_spacing="trailing"` on DDIM is not optional. The model card says
# "Ensure ddim scheduler timestep spacing set as trailing !!!" and it is the
# difference between working and washed out.
RECIPES: dict[str | None, dict] = {
    # No speed LoRA: exactly the behaviour this server had before few-step LoRAs
    # existed, so the default path cannot regress.
    #
    # DPM++ 2M replaces the stock scheduler because it converges in ~25 steps
    # where the default PNDM wants 50 — on this card, 30 seconds versus a minute.
    #
    # Guidance 9.5 rather than the diffusers default of 7.5: at 7.5 the first
    # attempt ignored the flat-vector instruction entirely in favour of the
    # model's photographic prior. Much above ~12 on SD 1.5 gives the blown-out
    # oversaturated look, which fights the muted palette, so 9.5 is near the
    # usable ceiling rather than a value to keep raising.
    None: {"scheduler": "dpm++2m", "steps": 28, "guidance": 9.5, "eta": 0.0},
    # The unified LoRA. The card documents TCDScheduler with eta=1.0 and notes
    # "Lower eta results in more detail for multi-steps inference", so eta is
    # worth turning if 1 step is too soft. Nominally supports 1-8 steps.
    "Hyper-SD15-1step-lora.safetensors": {
        "scheduler": "tcd", "steps": 1, "guidance": 0.0, "eta": 1.0,
    },
    # N-step LoRAs: DDIM + trailing, steps matched to the filename, guidance 0.
    "Hyper-SD15-2steps-lora.safetensors": {
        "scheduler": "ddim-trailing", "steps": 2, "guidance": 0.0, "eta": 0.0,
    },
    "Hyper-SD15-4steps-lora.safetensors": {
        "scheduler": "ddim-trailing", "steps": 4, "guidance": 0.0, "eta": 0.0,
    },
    "Hyper-SD15-8steps-lora.safetensors": {
        "scheduler": "ddim-trailing", "steps": 8, "guidance": 0.0, "eta": 0.0,
    },
    # THE TWO CFG-PRESERVED VARIANTS, and the only ones that can ship here.
    #
    # GUIDANCE 7.5 IS A STARTING POINT, NOT A DOCUMENTED VALUE. ByteDance ships
    # no code example for the SD 1.5 CFG LoRAs — the model card gives only "5~8
    # guidance scales" and a recommendation to make the 8-step CFG LoRA "a
    # standard configuration". 7.5 sits at the top of that band because this
    # project's non-distilled baseline wanted 9.5, i.e. it needs guidance on the
    # high side to beat the photographic prior. Expect to tune it; the scheduler
    # is also a guess, inherited from the N-step rows.
    "Hyper-SD15-8steps-CFG-lora.safetensors": {
        "scheduler": "ddim-trailing", "steps": 8, "guidance": 7.5, "eta": 0.0,
    },
    "Hyper-SD15-12steps-CFG-lora.safetensors": {
        "scheduler": "ddim-trailing", "steps": 12, "guidance": 7.5, "eta": 0.0,
    },
}

# For a Hyper-SD15-* file with no row above — a new release dropped into the
# directory. Deliberately conservative and flagged, rather than guessed at
# silently.
UNKNOWN_SPEED_RECIPE = {"scheduler": "ddim-trailing", "steps": 8, "guidance": 0.0, "eta": 0.0}


def log(msg: str) -> None:
    print(f"[sd15] {msg}", flush=True)


class GenerateRequest(BaseModel):
    prompt: str
    negative_prompt: str = ""
    width: int = 768
    height: int = 432
    # None means "use the recipe". The CMS leaves these unset so that choosing a
    # speed LoRA is a single decision rather than three that have to agree.
    steps: int | None = None
    guidance: float | None = None
    seed: int | None = None
    # Filename inside tools/sd15/loras/, or None for base SD 1.5.
    lora: str | None = None
    # How hard to apply it. ~0.6-1.0 is the useful band: below that the base
    # model's photographic prior wins again, above ~1.2 the style eats the
    # content and rooms stop being rooms.
    lora_scale: float = 0.8
    # A Hyper-SD step-distillation LoRA, or None for the full 28-step path.
    speed_lora: str | None = None


class RestyleRequest(GenerateRequest):
    """
    Redraw an image that already has the right composition.

    WHY THIS ENDPOINT EXISTS. Four models were benched on the covers that need a
    quantity, an absence or a comparison, and every one of them failed to compose
    the picture (tools/cover_cases.py has the table). The composition problem was
    then solved OUTSIDE the model, by drawing the covers as SVG — exact counts,
    exact positions, every time. What the drawings lack is this project's
    register: they are diagrams, and the thirty scene backgrounds are not.

    So the two halves are split. The SVG decides WHAT IS WHERE and SD 1.5 decides
    WHAT IT LOOKS LIKE, which is the half SD 1.5 is genuinely good at — the
    flat-illustration LoRA is why the scenes look the way they do. Neither side
    is being asked to do the thing it cannot.
    """

    init_image_base64: str = ""
    # How far to travel from the drawing. THE ONLY DIAL THAT MATTERS HERE:
    #   ~0.3  barely touched — still obviously a diagram
    #   ~0.5  keeps every shape and count, restyles surfaces  <- the useful band
    #   ~0.7  starts inventing objects, and the counts stop being trustworthy
    # Above ~0.75 this is generation with extra steps and the whole point is lost.
    strength: float = 0.5


pipe = None
device = "cuda" if torch.cuda.is_available() else "cpu"
# Which LoRAs are currently applied, so a repeat request does not reload them.
# Swapping costs a second or two; reloading every image would be wasteful.
active_lora: str | None = None
# Built lazily on first /restyle, sharing the text2img pipeline's weights.
img2img = None
active_speed: str | None = None
# The pipeline's scheduler config AS SHIPPED, kept because every swap builds
# from it. Building DDIM from a DPM++ config instead would carry solver-specific
# keys across and rely on from_config quietly dropping them.
base_scheduler_config = None
scheduler_cache: dict[str, object] = {}
active_scheduler: str | None = None


def available_loras() -> list[str]:
    """Style LoRAs — everything in the directory that is not a speed LoRA."""
    if not LORA_DIR.is_dir():
        return []
    return sorted(p.name for p in LORA_DIR.glob("*.safetensors") if not p.name.startswith(SPEED_PREFIX))


def available_speed_loras() -> list[str]:
    """Step-distillation LoRAs, ordered by step count rather than alphabetically."""
    if not LORA_DIR.is_dir():
        return []
    found = [p.name for p in LORA_DIR.glob("*.safetensors") if p.name.startswith(SPEED_PREFIX)]
    # "12steps" sorts before "2steps" as a string, which would put the slowest
    # option second in the CMS dropdown. Order by the recipe's step count.
    return sorted(found, key=lambda n: (recipe_for(n)["steps"], n))


def recipe_for(speed: str | None) -> dict:
    return RECIPES.get(speed, UNKNOWN_SPEED_RECIPE) if speed else RECIPES[None]


def use_scheduler(kind: str) -> None:
    """
    Swap the sampler, building each one once from the original config.

    Instances are cached and reused: diffusers calls `set_timesteps` at the start
    of every run, so a scheduler carries no state worth discarding between
    requests.
    """
    global active_scheduler
    if kind == active_scheduler:
        return

    if kind not in scheduler_cache:
        if kind == "dpm++2m":
            scheduler_cache[kind] = DPMSolverMultistepScheduler.from_config(base_scheduler_config)
        elif kind == "ddim-trailing":
            scheduler_cache[kind] = DDIMScheduler.from_config(
                base_scheduler_config, timestep_spacing="trailing"
            )
        elif kind == "tcd":
            scheduler_cache[kind] = TCDScheduler.from_config(base_scheduler_config)
        else:
            raise ValueError(f"unknown scheduler {kind!r}")

    pipe.scheduler = scheduler_cache[kind]
    active_scheduler = kind
    log(f"scheduler={kind}")


def _load_one_lora(name: str, adapter: str) -> tuple[bool, str | None]:
    """
    Load one LoRA file under a given adapter name.

    Returns `(loaded, warning)`. THESE TWO ARE INDEPENDENT, and conflating them is
    a bug this function has already had once: the UNet-only fallback below is a
    PARTIAL SUCCESS — it returns a warning *and* a live adapter. A caller that
    reads "warning" as "nothing loaded" will leave the adapter registered but
    never weight it, so the LoRA silently applies at the wrong scale while the
    response claims it was not applied at all.

    Kohya-format files (which is what most published LoRAs are) are converted by
    diffusers on load, so `lora_unet_...` keys work without preprocessing.
    """
    path = LORA_DIR / name
    if not path.is_file():
        return False, f"LoRA {name!r} not found in {LORA_DIR}"

    # 1. As published.
    try:
        pipe.load_lora_weights(str(LORA_DIR), weight_name=name, adapter_name=adapter)
        log(f"{adapter}={name}")
        return True, None
    except Exception as exc:  # noqa: BLE001
        first_error = f"{type(exc).__name__}: {exc}"
        # A load that fails part-way leaves the adapter name registered, and the
        # retry below would then fail with a misleading "already in use".
        try:
            pipe.delete_adapters([adapter])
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
            return False, f"could not load LoRA {name!r} ({first_error}); it has no UNet weights at all"

        pipe.load_lora_weights(unet_only, adapter_name=adapter)
        log(f"{adapter}={name} (unet-only, dropped {dropped} text-encoder tensors)")
        # True: the adapter IS live and must be weighted by the caller.
        return True, (
            f"{name} would not load as published ({first_error}); applied its UNet weights only, "
            f"dropping {dropped} text-encoder tensors. The effect will be slightly weaker than intended."
        )
    except Exception as exc:  # noqa: BLE001
        try:
            pipe.delete_adapters([adapter])
        except Exception:  # noqa: BLE001
            pass
        return False, (
            f"could not load LoRA {name!r} as published ({first_error}) or UNet-only "
            f"({type(exc).__name__}: {exc})"
        )


def apply_loras(style: str | None, style_scale: float, speed: str | None) -> list[str]:
    """
    Put the requested pair of LoRAs in place. Returns warnings, possibly empty.

    A failed STYLE LoRA is reported and generation continues on base SD 1.5 — an
    image with the wrong look is worth more than no image, as long as the
    response says which one you got. A failed SPEED LoRA is different in kind and
    the caller must treat it as fatal: 4 steps at guidance 0 without the
    distillation applied is not a worse picture, it is noise. `generate()`
    enforces that by comparing `active_speed` against what was asked for.
    """
    global active_lora, active_speed
    warnings: list[str] = []

    if (style, speed) != (active_lora, active_speed):
        # `unload_lora_weights()` drops EVERY adapter, so a change to either slot
        # means reloading both. peft's `delete_adapters` could remove just one,
        # but it interacts awkwardly with the UNet-only fallback above, and a
        # reload is a second or two against a multi-second generation. Predictable
        # beats clever here.
        if active_lora is not None or active_speed is not None:
            try:
                pipe.unload_lora_weights()
            except Exception as exc:  # noqa: BLE001
                log(f"warning: unload failed: {exc}")
            active_lora = active_speed = None

        # Speed first, so its adapter index is stable across style changes.
        if speed is not None:
            loaded, warning = _load_one_lora(speed, "speed")
            if warning:
                warnings.append(warning)
            if loaded:
                active_speed = speed

        if style is not None:
            loaded, warning = _load_one_lora(style, "style")
            if loaded:
                active_lora = style
                if warning:
                    warnings.append(warning)
            elif warning:
                warnings.append(f"{warning} Generated without the style LoRA.")

    # Re-weighted every request, because the scale can change without the files
    # changing — and that case is cheap.
    names: list[str] = []
    weights: list[float] = []
    if active_speed is not None:
        names.append("speed")
        weights.append(SPEED_SCALE)
    if active_lora is not None:
        names.append("style")
        weights.append(style_scale)

    if names:
        try:
            pipe.set_adapters(names, adapter_weights=weights)
        except Exception as exc:  # noqa: BLE001
            warnings.append(f"could not weight adapters {names}: {type(exc).__name__}: {exc}")

    if active_speed is not None and active_lora is not None:
        # Worth saying once per swap rather than assuming: the style LoRA here
        # loads UNet-only, and stacking a UNet-only adapter with a fully-loaded
        # distillation adapter is not a combination either upstream project
        # tests.
        log("note: stacking a style LoRA with a speed LoRA — combination is untested upstream")

    return warnings


def load_pipeline():
    """Load once, at startup, so the first request is not 60 seconds slower."""
    global pipe, base_scheduler_config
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

    p = p.to(device)
    if device == "cuda":
        p.enable_attention_slicing()
        # On the vae rather than the pipeline: the pipeline-level
        # `enable_vae_slicing()` is deprecated in diffusers 0.39 and removed in
        # 0.40, and this venv is one minor version away from that.
        p.vae.enable_slicing()

    pipe = p
    # Captured before any swap, and the source every scheduler is built from.
    base_scheduler_config = p.scheduler.config
    use_scheduler(RECIPES[None]["scheduler"])

    log(f"ready in {time.time() - started:.1f}s")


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


def recipe_table() -> list[dict]:
    """
    What the CMS needs to build its speed-LoRA dropdown without duplicating
    RECIPES in TypeScript — including `keeps_negative`, which is the only fact a
    reviewer actually has to understand before picking one.
    """
    table = []
    for name in available_speed_loras():
        r = recipe_for(name)
        table.append(
            {
                "file": name,
                "scheduler": r["scheduler"],
                "steps": r["steps"],
                "guidance": r["guidance"],
                "keeps_negative": r["guidance"] > 1.0,
                "known": name in RECIPES,
            }
        )
    return table


@app.get("/health")
def health():
    base = recipe_for(None)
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
        # Same again for step-distillation LoRAs, plus the recipe each implies.
        "speed_loras": available_speed_loras(),
        "active_speed_lora": active_speed,
        "recipes": recipe_table(),
        "baseline": {
            "scheduler": base["scheduler"],
            "steps": base["steps"],
            "guidance": base["guidance"],
        },
    }


@app.post("/restyle")
def restyle(req: RestyleRequest):
    """Img2img over a supplied composition. Shares the loaded pipeline's weights."""
    global img2img
    if pipe is None:
        return JSONResponse({"error": "pipeline not loaded"}, status_code=503)
    if not req.init_image_base64:
        return JSONResponse({"error": "init_image_base64 is required"}, status_code=422)

    warnings: list[str] = []
    recipe = recipe_for(req.speed_lora)
    steps = req.steps if req.steps is not None else recipe["steps"]
    guidance = req.guidance if req.guidance is not None else recipe["guidance"]
    warnings.extend(apply_loras(req.lora, req.lora_scale, req.speed_lora))

    try:
        use_scheduler(recipe["scheduler"])
    except ValueError as exc:
        return JSONResponse({"error": str(exc)}, status_code=500)

    cfg_on = guidance > 1.0
    if not cfg_on and req.negative_prompt.strip():
        warnings.append(
            f"guidance is {guidance}, so classifier-free guidance is OFF and THE NEGATIVE PROMPT "
            "HAD NO EFFECT. Use a -CFG- speed LoRA if it matters."
        )

    # img2img spends only `steps * strength` actual steps — at 8 steps and 0.5
    # that is four, which is below what any of these recipes was tuned for. Say
    # so rather than returning a mushy image and letting it read as the method
    # failing.
    effective = int(steps * req.strength)
    if effective < 4:
        warnings.append(
            f"{steps} steps at strength {req.strength} is only ~{effective} real steps. "
            f"Raise --steps; img2img spends steps*strength, not steps."
        )

    if img2img is None:
        # Shares every weight with the loaded text2img pipeline — components are
        # passed by reference, so this costs no VRAM and inherits whichever LoRAs
        # apply_loras() has fused.
        img2img = StableDiffusionImg2ImgPipeline(**pipe.components)

    # Re-pinned on EVERY request, not just at construction. apply_loras() swaps
    # adapters on the shared UNet between calls, and a freshly loaded adapter
    # arrives on the CPU — so the second request into this endpoint died with
    # "found at least two devices, cuda:0 and cpu" deep inside a matmul while the
    # first had succeeded. Cheap when everything is already resident.
    img2img.to(device)

    # Imported here rather than at module scope: every other import in this file
    # is stdlib or deferred into load(), and PIL arrives as a diffusers
    # dependency rather than a declared one.
    from PIL import Image

    init = Image.open(io.BytesIO(base64.b64decode(req.init_image_base64))).convert("RGB")
    init = init.resize((req.width, req.height), Image.LANCZOS)

    seed = req.seed if req.seed is not None else int(torch.randint(0, 2**31 - 1, (1,)).item())
    generator = torch.Generator(device=device).manual_seed(seed)

    started = time.time()
    log(f"restyling {req.width}x{req.height} strength={req.strength} steps={steps} seed={seed}")
    try:
        prompt_embeds, negative_embeds = encode_long_prompt(
            req.prompt, req.negative_prompt if cfg_on else ""
        )
        result = img2img(
            prompt_embeds=prompt_embeds,
            negative_prompt_embeds=negative_embeds if cfg_on else None,
            image=init,
            strength=req.strength,
            num_inference_steps=steps,
            guidance_scale=guidance,
            generator=generator,
        )
    except torch.cuda.OutOfMemoryError:
        torch.cuda.empty_cache()
        return JSONResponse({"error": "CUDA OOM; try a smaller size"}, status_code=507)
    except Exception as exc:  # noqa: BLE001
        return JSONResponse({"error": f"{type(exc).__name__}: {exc}"}, status_code=500)

    buffer = io.BytesIO()
    result.images[0].save(buffer, format="PNG")
    return {
        "image_base64": base64.b64encode(buffer.getvalue()).decode("ascii"),
        "mime_type": "image/png",
        "seed": seed,
        "steps": steps,
        "guidance": guidance,
        "strength": req.strength,
        "negative_applied": cfg_on,
        "warnings": warnings,
        "seconds": round(time.time() - started, 1),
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

    if req.speed_lora and req.speed_lora not in available_speed_loras():
        return JSONResponse(
            {
                "error": (
                    f"speed LoRA {req.speed_lora!r} is not installed. Run "
                    "tools\\sd15\\fetch_loras.py and restart this server — they are discovered "
                    "at startup, not per request."
                )
            },
            status_code=422,
        )

    warnings: list[str] = []
    recipe = recipe_for(req.speed_lora)
    if req.speed_lora and req.speed_lora not in RECIPES:
        warnings.append(
            f"No recipe is known for {req.speed_lora!r}, so it ran on the generic few-step "
            f"settings ({UNKNOWN_SPEED_RECIPE['steps']} steps, guidance "
            f"{UNKNOWN_SPEED_RECIPE['guidance']}, {UNKNOWN_SPEED_RECIPE['scheduler']}). Add a row "
            "to RECIPES in tools/sd15/server.py once its documented settings are known."
        )

    # An explicit value still wins — that is how the bench sweeps a variant off
    # its nominal step count — but nothing sends these by default.
    steps = req.steps if req.steps is not None else recipe["steps"]
    guidance = req.guidance if req.guidance is not None else recipe["guidance"]

    lora_warnings = apply_loras(req.lora, req.lora_scale, req.speed_lora)
    warnings.extend(lora_warnings)

    # Fatal, unlike a style LoRA that would not load. Without the distillation
    # applied, this recipe's step count and guidance produce noise rather than a
    # worse picture, and returning that as a successful image would be a lie.
    if req.speed_lora and active_speed != req.speed_lora:
        return JSONResponse(
            {
                "error": (
                    f"the speed LoRA {req.speed_lora!r} could not be applied, and "
                    f"{steps} steps at guidance {guidance} without it produces noise rather than "
                    f"an image. Refusing to generate. Detail: {' '.join(lora_warnings) or 'unknown'}"
                )
            },
            status_code=500,
        )

    try:
        use_scheduler(recipe["scheduler"])
    except ValueError as exc:
        return JSONResponse({"error": str(exc)}, status_code=500)

    # THE INERT NEGATIVE PROMPT, said out loud. diffusers runs classifier-free
    # guidance only when guidance_scale > 1; below that the negative embeddings
    # are never subtracted from anything. Every prohibition in SD15_NEGATIVE
    # simply stops applying, and the symptom — people and pseudo-text back in the
    # rooms — looks like a bad model rather than a disabled mechanism. Same class
    # of invisible failure as a silently truncated prompt, and it gets the same
    # treatment.
    cfg_on = guidance > 1.0
    if not cfg_on and req.negative_prompt.strip():
        warnings.append(
            f"guidance is {guidance}, which turns classifier-free guidance OFF — so THE NEGATIVE "
            "PROMPT HAD NO EFFECT AT ALL. Nothing suppressed people, text, or isometric framing in "
            "this image. That is inherent to this LoRA, not a bug: use one of the -CFG- variants if "
            "the negative prompt matters."
        )

    seed = req.seed if req.seed is not None else int(torch.randint(0, 2**31 - 1, (1,)).item())
    generator = torch.Generator(device=device).manual_seed(seed)

    started = time.time()
    log(
        f"generating {req.width}x{req.height} steps={steps} seed={seed} guidance={guidance} "
        f"speed={active_speed or 'none'} style={active_lora or 'none'}"
    )

    try:
        # With CFG off the negative is encoded but never used, and padding the
        # positive to match a long negative's chunk count would pad it with empty
        # windows for nothing. Encode against an empty negative instead, and pass
        # none, so "unused" is explicit rather than relying on diffusers to
        # ignore it.
        prompt_embeds, negative_embeds = encode_long_prompt(
            req.prompt, req.negative_prompt if cfg_on else ""
        )
        result = pipe(
            prompt_embeds=prompt_embeds,
            negative_prompt_embeds=negative_embeds if cfg_on else None,
            width=req.width,
            height=req.height,
            num_inference_steps=steps,
            guidance_scale=guidance,
            # Only consumed by schedulers whose `step` accepts it (DDIM, TCD);
            # diffusers drops it for the rest, so it is safe to always pass.
            eta=recipe["eta"],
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
        "speed_lora": active_speed,
        # What actually ran, so a revision records the real settings rather than
        # whatever the caller guessed.
        "scheduler": active_scheduler,
        "steps": steps,
        "guidance": guidance,
        "negative_prompt_applied": cfg_on,
        # Kept as a single string for backwards compatibility with the CMS, which
        # reads `warning`; the list is there for anything that wants the detail.
        "warning": " ".join(warnings) if warnings else None,
        "warnings": warnings,
        "width": image.width,
        "height": image.height,
        "seconds": round(elapsed, 1),
    }


if __name__ == "__main__":
    load_pipeline()
    styles = available_loras()
    speeds = available_speed_loras()
    log(f"style loras: {', '.join(styles) if styles else '(none — base SD 1.5 only)'}")
    log(f"speed loras: {', '.join(speeds) if speeds else '(none — 28-step path only)'}")
    log(f"listening on http://{HOST}:{PORT}")
    uvicorn.run(app, host=HOST, port=PORT, log_level="warning")
