"""
Pre-download everything probe.py needs, without loading any of it.

WHY THIS IS SEPARATE FROM THE PROBE. The probe refuses to run below 5.5 GB of
free RAM, and that refusal is correct — running anyway measures the pagefile
rather than SDXL. But the ~7 GB download is gated behind that refusal even
though it needs no RAM at all, only disk and time. So the first honest attempt
at SDXL on this machine looks like: free the RAM, start the probe, then wait
half an hour for a download while the freed RAM sits idle and Windows gradually
fills it back up again.

Splitting the fetch out means the download happens whenever, and the probe —
once there is room to run it — starts generating within seconds of being asked.

ONLY THE fp16 VARIANT IS FETCHED. The default SDXL repo carries both fp32 and
fp16 weights and the fp32 ones are 10 GB this machine will never load; asking
for `*.fp16.safetensors` halves the download and the disk footprint. The
allow-list also skips the .bin duplicates of every .safetensors file, which is
most of the rest.

Safe to re-run: everything lands in the shared HuggingFace cache and an already
complete file is verified rather than re-fetched.

Run it:
    tools\\sd15\\.venv\\Scripts\\python.exe tools\\sdxl-probe\\fetch_weights.py
"""

import sys
import time

from huggingface_hub import hf_hub_download, snapshot_download

BASE_REPO = "stabilityai/stable-diffusion-xl-base-1.0"
LIGHTNING_REPO = "ByteDance/SDXL-Lightning"
LIGHTNING_LORA = "sdxl_lightning_4step_lora.safetensors"
VAE_REPO = "madebyollin/sdxl-vae-fp16-fix"

# Everything the pipeline reads, and nothing else. The two text encoders and the
# UNet are fetched in their fp16 variant only; the tokenizers and the scheduler
# are small JSON.
BASE_ALLOW = [
    "model_index.json",
    "scheduler/*",
    "tokenizer/*",
    "tokenizer_2/*",
    "text_encoder/config.json",
    "text_encoder/*.fp16.safetensors",
    "text_encoder_2/config.json",
    "text_encoder_2/*.fp16.safetensors",
    "unet/config.json",
    "unet/*.fp16.safetensors",
    # The VAE config is needed even though the weights come from VAE_REPO —
    # from_pretrained still reads the base repo's folder structure.
    "vae/config.json",
    "vae/*.fp16.safetensors",
]


def main() -> int:
    started = time.time()

    print(f"1/3  {BASE_REPO} (fp16 variant only)", flush=True)
    snapshot_download(BASE_REPO, allow_patterns=BASE_ALLOW)

    print(f"2/3  {LIGHTNING_REPO} · {LIGHTNING_LORA}", flush=True)
    hf_hub_download(LIGHTNING_REPO, LIGHTNING_LORA)

    print(f"3/3  {VAE_REPO}", flush=True)
    snapshot_download(VAE_REPO, allow_patterns=["config.json", "*.safetensors"])

    print(f"\ndone in {time.time() - started:.0f}s — probe.py will now start without downloading.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
