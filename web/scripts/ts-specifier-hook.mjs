/**
 * Lets a plain `node` script import the app's TypeScript modules unchanged.
 *
 * WHY THIS EXISTS. `scripts/generate-covers.mjs` needs the cover prompts, and
 * those live in `src/lib/images/prompt-cover.ts` because the app needs them too.
 * Node 24 runs TypeScript directly — type stripping is on by default — so the
 * file itself is not the problem. Its IMPORTS are: TypeScript under
 * `moduleResolution: bundler` writes `from './prompt-sd15'`, and Node's ESM
 * resolver requires a real filename.
 *
 * THREE WAYS OUT, AND WHY THIS ONE. The alternatives were to duplicate the
 * prompt text into a .mjs (two copies of measured prompt vocabulary that agree
 * today and drift silently — the exact failure prompt-cover.ts guards against
 * with its own assertions), or to set `allowImportingTsExtensions` and write
 * `./prompt-sd15.ts` in app code (one file importing unlike every other file in
 * src/, to suit a script). A twenty-line resolver keeps both the single source
 * of truth and the codebase's import style, and it is confined to scripts/.
 *
 * Deliberately narrow: relative specifiers only, only when the extensionless
 * path resolves to a real `.ts` file, plus the `@/` alias from tsconfig. It
 * cannot invent a module that does not exist, so a genuine typo is still an
 * error rather than something this quietly papers over.
 */
import { statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const SRC = path.resolve(import.meta.dirname, '..', 'src');

/** A path that exists AND is a file — a directory named `foo.ts` must not match. */
function isFile(p) {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

/**
 * `import 'server-only'` throws outside a React Server Component, and modules
 * like lib/images/localsd.ts open with it. The guard is doing its job — it stops
 * a module that talks to a private bucket being pulled into browser code — and
 * this script is about as server-side as code gets: a Node process holding the
 * secret key, driving a loopback GPU server. So it is answered rather than
 * defeated, with a module that exports nothing.
 */
const SERVER_ONLY_SHIM = 'data:text/javascript,';

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'server-only') {
    return { url: SERVER_ONLY_SHIM, shortCircuit: true };
  }

  // `@/lib/...` -> <web>/src/lib/... , matching tsconfig's paths entry.
  if (specifier.startsWith('@/')) {
    const base = path.join(SRC, specifier.slice(2));
    for (const ext of ['', '.ts', '.tsx', '.mjs', '.js', '/index.ts']) {
      if (isFile(base + ext)) return nextResolve(pathToFileURL(base + ext).href, context);
    }
  }

  // './prompt-sd15' -> './prompt-sd15.ts', but only if that file is really there.
  if (specifier.startsWith('.') && context.parentURL && !path.extname(specifier)) {
    const candidate = fileURLToPath(new URL(specifier, context.parentURL)) + '.ts';
    if (isFile(candidate)) return nextResolve(pathToFileURL(candidate).href, context);
  }

  return nextResolve(specifier, context);
}
