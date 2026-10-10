"""Free illustration generation on Cloudflare Workers AI (10,000 neurons/day free).

Stdlib only, like the other tools here. Reads CF_ACCOUNT_ID and CF_API_TOKEN from
web/.env.local (gitignored) or the environment.

  python tools/cf_image.py text  <out.png> "<prompt>" [--w 768 --h 1024 --seed 7 --steps 4]
      FLUX.1 [schnell]: a new image from a prompt. Used for master references and scenes.
  python tools/cf_image.py edit  <out.png> "<prompt>" --ref a.png [--ref b.png] [--w 768 --h 1024 --seed 7]
      FLUX.2 [klein 4B]: an image conditioned on up to 4 reference images. This is what keeps
      a character the same person across every expression.
  python tools/cf_batch.py jobs.json runs a whole queue of these.

Budget, from Cloudflare's pricing page (2026-10): schnell at 768x1024, 4 steps ~ 58 neurons;
klein-4b at 768x1024 with one reference ~ 120 neurons. So a day's free allowance is roughly
170 new images or 80 reference edits.
"""
import argparse, base64, json, os, sys, urllib.error, urllib.request, uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHNELL = "@cf/black-forest-labs/flux-1-schnell"
KLEIN = "@cf/black-forest-labs/flux-2-klein-4b"


def creds():
    env = dict(os.environ)
    f = ROOT / "web" / ".env.local"
    if f.exists():
        for line in f.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                k, v = line.split("=", 1)
                env.setdefault(k.strip(), v.strip().strip('"').strip("'"))
    acc, tok = env.get("CF_ACCOUNT_ID"), env.get("CF_API_TOKEN")
    if not acc or not tok:
        sys.exit("CF_ACCOUNT_ID / CF_API_TOKEN missing (web/.env.local)")
    return acc, tok


def post(model, data, content_type):
    acc, tok = creds()
    req = urllib.request.Request(
        f"https://api.cloudflare.com/client/v4/accounts/{acc}/ai/run/{model}",
        data=data, method="POST",
        headers={"Authorization": f"Bearer {tok}", "Content-Type": content_type})
    try:
        with urllib.request.urlopen(req, timeout=240) as r:
            body = r.read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read()[:400].decode('utf-8', 'replace')}")
    j = json.loads(body)
    img = (j.get("result") or {}).get("image")
    if not img:
        raise RuntimeError("no image in response: " + body[:300].decode("utf-8", "replace"))
    return base64.b64decode(img)


def multipart(fields, files):
    b = uuid.uuid4().hex
    out = bytearray()
    for k, v in fields.items():
        out += f"--{b}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode()
    for k, path in files:
        p = Path(path)
        mime = "image/png" if p.suffix.lower() == ".png" else "image/jpeg"
        out += f"--{b}\r\nContent-Disposition: form-data; name=\"{k}\"; filename=\"{p.name}\"\r\nContent-Type: {mime}\r\n\r\n".encode()
        out += p.read_bytes() + b"\r\n"
    out += f"--{b}--\r\n".encode()
    return bytes(out), f"multipart/form-data; boundary={b}"


def text(prompt, w=768, h=1024, seed=7, steps=4):
    """A new image with no references. klein rather than schnell: schnell on Workers AI
    takes only a prompt and step count, so it cannot do portrait or 16:9."""
    fields = {"prompt": prompt, "width": str(w), "height": str(h), "seed": str(seed)}
    data, ct = multipart(fields, [])
    return post(KLEIN, data, ct)


def edit(prompt, refs, w=768, h=1024, seed=7):
    fields = {"prompt": prompt, "width": str(w), "height": str(h), "seed": str(seed)}
    data, ct = multipart(fields, [(f"input_image_{i}", r) for i, r in enumerate(refs)])
    return post(KLEIN, data, ct)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["text", "edit"])
    ap.add_argument("out")
    ap.add_argument("prompt")
    ap.add_argument("--ref", action="append", default=[])
    ap.add_argument("--w", type=int, default=768)
    ap.add_argument("--h", type=int, default=1024)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--steps", type=int, default=4)
    a = ap.parse_args()
    img = text(a.prompt, a.w, a.h, a.seed, a.steps) if a.mode == "text" else edit(a.prompt, a.ref, a.w, a.h, a.seed)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_bytes(img)
    print("saved", a.out, len(img), "bytes")


if __name__ == "__main__":
    main()
