/**
 * Is the local SD 1.5 server up?
 *
 * A server component rather than a button: unlike the Gemini model check this
 * costs nothing, answers in milliseconds, and is the single most likely reason a
 * generation fails. Something that is usually fine and occasionally the whole
 * problem belongs on the page, not behind a click.
 */
import { localSdHealth } from '@/lib/images/localsd';

export async function LocalSdStatus() {
  const health = await localSdHealth();

  if (health.up) {
    return (
      <div className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm">
        <span className="text-success">Local SD 1.5 is ready</span>
        <span className="ml-2 text-xs text-dim">
          {health.model} on {health.gpu ?? health.device}
          {health.device === 'cpu' && ' — CPU only, expect minutes per image rather than seconds'}
        </span>
        <div className="mt-1.5 text-xs">
          {health.loras.length > 0 ? (
            <span className="text-dim">
              Style LoRAs: <span className="font-mono text-ink">{health.loras.join(', ')}</span>
            </span>
          ) : (
            <span className="text-warn">
              No style LoRA installed. Base SD 1.5 reliably ignores the flat-vector direction and draws a
              photographic office — drop a <code>.safetensors</code> into <code>tools/sd15/loras/</code> and
              restart the server.
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm">
      <div className="text-warn">Local SD 1.5 is not running — free generation is unavailable.</div>
      <p className="mt-1 text-xs text-dim">{health.reason}</p>
      <pre className="mt-2 overflow-x-auto rounded-md bg-stage/60 px-3 py-2 font-mono text-[11px] text-dim">
        tools\sd15\.venv\Scripts\python.exe tools\sd15\server.py
      </pre>
      <p className="mt-1.5 text-[11px] text-dim/70">
        Wait for <code>ready</code> before generating. The first run downloads ~2 GB of weights.
      </p>
    </div>
  );
}
