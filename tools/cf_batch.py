"""Run a queue of Cloudflare image jobs (see cf_image.py).

  python tools/cf_batch.py jobs.json

Each job: {"out": path, "prompt": str, "refs": [paths], "w": int, "h": int, "seed": int}
No refs means a fresh image; refs means "keep these people/this style".
Finished outputs are skipped, so a run can be stopped and restarted. A job whose refs
do not exist yet waits until an earlier job has produced them. Paths are relative to
the jobs file's folder.
"""
import json, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import cf_image

jobs_file = Path(sys.argv[1]).resolve()
base = jobs_file.parent
jobs = json.loads(jobs_file.read_text(encoding="utf-8"))
P = lambda p: base / p

while True:
    todo = [j for j in jobs if not P(j["out"]).exists()]
    if not todo:
        print("ALL DONE", flush=True); break
    ready = [j for j in todo if all(P(r).exists() for r in j.get("refs", []))]
    if not ready:
        print("blocked on missing refs:", [j["out"] for j in todo][:5], flush=True); break
    j = ready[0]
    try:
        refs = [str(P(r)) for r in j.get("refs", [])]
        w, h, seed = j.get("w", 768), j.get("h", 1024), j.get("seed", 7)
        img = cf_image.edit(j["prompt"], refs, w, h, seed) if refs else cf_image.text(j["prompt"], w, h, seed)
        P(j["out"]).parent.mkdir(parents=True, exist_ok=True)
        P(j["out"]).write_bytes(img)
        print(f"ok {j['out']} ({len(todo) - 1} left)", flush=True)
    except Exception as e:
        msg = str(e)
        print(f"error {j['out']}: {msg[:220]}", flush=True)
        if "429" in msg or "neurons" in msg.lower() or "limit" in msg.lower():
            print("STOPPED: daily free allowance reached; rerun tomorrow to finish", flush=True); break
        j["_fails"] = j.get("_fails", 0) + 1
        if j["_fails"] >= 3:
            print(f"giving up on {j['out']}", flush=True); jobs.remove(j)
        time.sleep(5)
