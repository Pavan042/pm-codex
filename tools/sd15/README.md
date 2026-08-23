# Local SD 1.5 image server

Free scene generation on this machine's GPU. No API key, no quota, no per-image
cost, and nothing a provider can withdraw — which is why it exists. See
`STATE.md` for the two providers this replaced and why.

## Why SD 1.5 specifically

Because of the card. A GTX 1050 Ti has **4 GB of VRAM**, and SD 1.5 is the last
image model that fits there comfortably:

| Model | Params | Fits in 4 GB? |
|---|---|---|
| SD 1.5 | 0.9B | **Yes** — 1.7 GB in fp16, with slicing |
| Z-Image-Turbo | 6B | No — wants ~16 GB |
| FLUX.1 | 12B | Not remotely |

The trade is quality and prompt handling, both of which are real. SD 1.5 is a
2022 model, it reads only 77 tokens, and it takes no reference images.

## Setup

Already done once; these are the steps to repeat it on another machine.

```bash
# Python 3.11 — PyTorch has no 3.14 wheels, and 3.14 is this project's default
py -3.11 -m venv tools/sd15/.venv

# torch from PyTorch's own index, NOT PyPI. The PyPI build is CPU-only and
# would silently run at minutes per image, which looks like a slow GPU rather
# than a missing one.
tools/sd15/.venv/Scripts/python.exe -m pip install torch --index-url https://download.pytorch.org/whl/cu121

tools/sd15/.venv/Scripts/python.exe -m pip install -r tools/sd15/requirements.txt numpy
```

Verify the GPU is actually visible before going further — this is the check that
distinguishes "slow" from "not using the GPU at all":

```bash
tools/sd15/.venv/Scripts/python.exe -c "import torch; print(torch.cuda.is_available(), torch.cuda.get_device_name(0))"
```

Expect `True NVIDIA GeForce GTX 1050 Ti`.

## Running it

```bash
tools/sd15/.venv/Scripts/python.exe tools/sd15/server.py
```

Wait for `[sd15] ready in Ns`. The first run downloads ~2 GB of weights into the
HuggingFace cache (`~/.cache/huggingface`); later runs load from disk in ~20s.

It listens on `http://127.0.0.1:7860`, **loopback only** — there is no
authentication of any kind, so it must not be exposed off this machine.

The CMS calls it automatically when the scene provider is set to `local`.
Override the address with `SD15_URL` in `web/.env.local` if the port changes.

## Endpoints

| | |
|---|---|
| `GET /health` | Is the model loaded? Which device? The CMS uses this to explain a failure before spending ten minutes on it |
| `POST /generate` | `{prompt, negative_prompt, width, height, steps, guidance, seed}` → `{image_base64, seed, seconds, ...}` |

Base64 in the body rather than a file path or URL, so the Next app needs no
shared filesystem and there is no URL to fetch (and therefore no SSRF surface —
same reasoning as the other two providers).

## Style LoRAs — required, not optional

Base SD 1.5 **will not** produce the flat-vector register this project needs. Two
attempts established that: the first came back a photorealistic 3D render, the
second a high-angle photo with pseudo-text on a sign — and the second was *worse*
despite heavier negative prompting. A prior that strong is not beaten by prompt
weighting, only by weights trained on the target style.

Drop `.safetensors` files into `tools/sd15/loras/`. The server discovers them at
startup and lists them at `/health`; the CMS builds its dropdown from that, so
installing a style is a file copy plus a restart. **The directory is gitignored** —
these are hundreds of MB each, under their own upstream licences.

Currently installed (fetched from the HF Hub, mirrors of Civitai uploads):

| File | Size | Notes |
|---|---|---|
| `flat-illustration.safetensors` | 302 MB | The Civitai "flat illustration" LoRA. **Loads UNet-only** — see below |
| `fllustration-v1.safetensors` | 41 MB | Loads as published. Untried at time of writing |

> **Provenance is unverified.** Both are third-party re-uploads, and the licence
> terms of the originals were not confirmed. Fine for local evaluation; **verify
> before any published lesson ships art generated with them.**

### The UNet-only fallback

Current diffusers raises `IndexError: list index out of range` in
`get_peft_kwargs` on kohya-era LoRAs whose text-encoder keys convert to an empty
rank dict. It is a format-versus-library-version mismatch, not a corrupt file.

`apply_lora()` therefore tries the file as published, and on failure retries with
`lora_te_*` keys stripped — the UNet carries most of the visual style. For
`flat-illustration` that keeps 576 of 792 tensors and works. The response says
which path was taken, because "the style is weak" and "half the style never
loaded" have different fixes.

### Strength is the main dial

`SD15_LORA_SCALE` in `web/src/lib/images/prompt-sd15.ts`, overridable per
generation in the CMS. **Now measured** — it was an untested guess for most of
this file's life. Observed on `office-desk-cluster` at 28 steps, guidance 9.5:

| Scale | Result |
|---|---|
| 0.8 | Style exactly right. But isometric floating island, people at the desks, lime palette, pseudo-text |
| 0.6 | People/green/text gone, camera near eye level. But weaker flat-vector conviction and, with the old prompt, a void backdrop instead of a room |
| 0.7 | The old default — an untested midpoint, chosen because the two failures point opposite ways |

Then re-measured on `whiteboard` and `office-openplan` at a fixed seed, 8 steps,
**guidance 1.5** (`tools/sd15/tune-out/`):

| Scale | Result |
|---|---|
| 0.7 | Flat enough, but the room comes back **empty** — no whiteboard, no desks |
| 1.0 | Whiteboard, desks, chairs, plants, and flatter fills than 0.7. **Current default** |

Those two tables do not contradict each other so much as belong to different
regimes. The 0.8 failures — isometric, populated, lime — are the LoRA's own priors
escaping while it loses a fight to the photographic text prior at guidance 9.5. At
guidance 1.5 the LoRA is not fighting the text, so it can run at full strength
without those priors taking over. **A scale that was dangerous at high guidance is
the best one at low guidance.**

A LoRA brings its own compositional priors, and for flat-design office art those
priors are *isometric* and *populated* — both of which fight this project's
requirements directly. That is what the reordered negative prompt is for, which is
also why the guidance ≤ 1 recipes are not used (see below).

## Few-step generation — Hyper-SD

Six ByteDance Hyper-SD LoRAs, 269 MB each, fetched by `fetch_loras.py`. They
distil SD 1.5 down to 1–12 steps from the 28-step baseline. **Better provenance
than the two style LoRAs above** — first-party ByteDance uploads under a stated
licence, rather than Civitai mirrors whose licence terms are unverified. Confirm
that licence before shipping published art either way.

Name a speed LoRA and the server derives the scheduler, step count and guidance
from its `RECIPES` table, so nothing hand-tunes three fields per request:

| Speed LoRA | Scheduler | Steps | Guidance | Measured |
|---|---|---|---|---|
| *(none)* | DPM++ 2M | 28 | 9.5 | **~173s** |
| `Hyper-SD15-1step` | TCD, `eta=1.0` | 1 | 0 | 37s |
| `Hyper-SD15-2steps` | DDIM trailing | 2 | 0 | 45s |
| `Hyper-SD15-4steps` | DDIM trailing | 4 | 0 | 61s |
| `Hyper-SD15-8steps` | DDIM trailing | 8 | 0 | **94s — the default** |
| `Hyper-SD15-8steps-CFG` | DDIM trailing | 8 | 7.5 | 96s |
| `Hyper-SD15-12steps-CFG` | DDIM trailing | 12 | 7.5 | 130s |

Trailing timestep spacing is not optional — the model card says so in capitals.
Timings are 768x432 on the 1050 Ti and scale ~`30s + 8.3s/step`; that ~30s fixed
floor is unexplained and `enable_attention_slicing()` is the suspect.

### The CFG trap, and why the numbers above are not what the app sends

**`guidance_scale <= 1` disables classifier-free guidance, and with CFG off the
negative prompt does nothing at all.** Not "less" — nothing. diffusers never runs
the unconditional pass that a negative prompt steers away from. That is ~55 tokens
of prohibitions (no people, no pseudo-text, no isometric floor, no blown-out
window behind a figure) silently ceasing to apply, and it is invisible: the image
looks fine until the day it comes back with three seated strangers in it. The
server reports `negative_prompt_applied: false` for exactly this reason.

So four of the six documented recipes above would ship with a dead negative
prompt. **The app overrides them to guidance 1.5** — `SD15_FEWSTEP_GUIDANCE`, the
cheapest value that still clears the server's `guidance > 1.0` test. Measured on
two keys at a fixed seed, the flat style survives 1.5 and the negative prompt
comes back to life.

The obvious alternative is the `-CFG` variants, which hold guidance 5–8 by
design. They lose, for a reason that took a while to see:

### The inverted finding: high guidance is what was breaking the style

The 9.5 baseline was chosen to push *harder* toward "flat vector illustration",
on the theory that the photographic prior needed overpowering. It does the
opposite. Guidance amplifies the **whole text direction**, and SD 1.5's prior for
"office meeting room" is a photograph — so raising it amplifies the photograph and
drowns the style LoRA, which on this diffusers version only ever loaded its UNet
half anyway. Measured at a fixed seed: guidance 9.5 gives dark photographic rooms;
guidance 0–1.5 gives the flat vector rooms this project has been asking for since
the beginning. **The negative prompt was never what held the style together — the
style LoRA was, and high guidance was fighting it.**

Which is why the 8-step LoRA at guidance 1.5 beats the 28-step baseline on *both*
axes at once, rather than trading quality for speed as expected: ~95s against
~173s, and the flat fills the baseline never produced at all.

### Matching the cast, not matching taste

The backgrounds have to sit under the vector cutouts in `assets/cutouts-trimmed/`,
so the target is `assets/cast-prompts.md` — "clean uniform 3px dark outline, simple
flat colour fill, no gradients". `tune_style.py` sweeps prefix wording × LoRA scale
× guidance; `composite_check.py` then pastes real cutouts onto the candidates at
the renderer's own geometry, because judging a background on its own is one step
removed from the question that matters.

Two things that sweep got wrong on the first pass, both worth knowing:

- **A dark wall is an asset, not a defect.** The sweep was written asserting that
  dark rooms would make the pale figures look pasted on. Compositing showed the
  opposite — the dark wall separates them cleanly, and the *bright empty* rooms
  are the ones where the cast floats in a void. `scene-fallbacks.ts` already knew
  this; its gradients are deliberately "lifted well off black" for the same
  reason.
- **The palette words cannot be trimmed, even though they do nothing visible.**
  "muted desaturated palette, soft pale colours, bright and light" never changed
  the wall colour in any row from guidance 0 to 2.5, so they looked like ~11 free
  tokens. Removing them made the palette *more* saturated and emptied the rooms.
  Whatever they do, it is not what they say.

## The 4 GB accommodations

All three are in `server.py` and none is optional on this card:

- **fp16 weights** — halves ~3.4 GB to ~1.7 GB
- **attention slicing** — attention in chunks rather than one large tensor
- **VAE slicing** — decodes the latent in strips. The decode, not the denoise, is
  what OOMs a 4 GB card at 768x432
- **safety checker off** — it is a second model in VRAM guarding against a risk
  this workload does not have. Every prompt is an empty office.

`DPM++ 2M` replaces the default scheduler: it converges in ~25 steps where PNDM
wants 50, which on this card is 30 seconds versus a minute.

## The 77-token ceiling

CLIP's text encoder takes 77 tokens — roughly 50-60 words. diffusers **does not
error** on a longer prompt; it warns and drops the tail. For our prompts that
would silently discard the camera geometry and every prohibition, which is the
dangerous kind of failure.

`encode_long_prompt()` chunks the token ids into 75-token windows, encodes each,
and concatenates. Positive and negative are padded to equal chunk counts because
classifier-free guidance subtracts one from the other.

That raises the ceiling; it does not remove the reason to stay under it.
Adherence falls off steeply past two chunks, which is why
`web/src/lib/images/prompt-sd15.ts` keeps a separate condensed vocabulary
instead of sending the long authored prose.

## Resolution

768x432 — true 16:9, both dimensions multiples of 8 (the VAE downsamples by 8).

SD 1.5 was trained at 512x512 and duplicates furniture and doorways as you move
away from that pixel count. 768x432 is 0.33 MP against 512x512's 0.26 MP, close
enough to stay coherent. 1024x576 is where the duplication starts in earnest; if
the stage wants more pixels, upscale a good 768x432 rather than generating large.

## Things that will go wrong

| Symptom | Cause |
|---|---|
| `CUDA out of memory` | Something else is using the GPU. Close it, or drop to 640x360 — the server returns 507 and releases VRAM rather than dying |
| Minutes per image | torch is the CPU build. Re-check `torch.cuda.is_available()` |
| A person in the scene | The negative prompt lost. Regenerate with a new seed first; only then edit the prompt |
| Duplicated desks or a second doorway | Resolution too far from 512x512, or too much prompt |
| Text on a whiteboard | Add the specific artefact to `SD15_NEGATIVE_EXTRA` for that key. Naming the thing you fear is what works |

---

*This document is AI-generated and must be reviewed and approved before business
or regulatory use.*
