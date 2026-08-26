# The Product Manager's Codex

A PM curriculum where a lesson is a short illustrated story — comic-style frames
with a recurring cast composited over generated backgrounds, speech bubbles, a
running Judgment meter, and full-screen principle, framework and quiz cards.

**Live:** https://pm-codex-eight.vercel.app

## State

- 26 lessons across all 12 modules of Volume I, 359 frames, L100 to L400
- 30 scene backgrounds and 28 cast cutouts, all generated locally on SD 1.5
- Per-learner generation cost is zero: lessons are authored once and published,
  and no model runs when a learner opens one

Read `STATE.md` before changing anything. It records what is built, what is
verified, and the traps already paid for.

## Running it

```bash
cd web && npm run dev
```

Needs `web/.env.local` — see `web/.env.example`. The CMS at `/cms` has no auth
yet and is disabled in production builds by `assertCmsOpen()`.
