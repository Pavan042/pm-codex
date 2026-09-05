-- ============================================================
-- 005 · PER-LESSON COVER ART
-- ============================================================
-- Run in the Supabase SQL Editor, after 01-schema.sql. Safe to re-run.
--
-- WHY THIS EXISTS. The shelf card's thumbnail was the lesson's OPENING SCENE —
-- `readCovers()` in web/src/lib/lessons.ts takes the first frame that has one.
-- Scenes are a shared library of thirty empty rooms, deliberately reusable, and
-- a lesson almost always opens in an office. So twenty-six lessons resolved to
-- five images, eleven of them to the same `office-openplan`:
--
--     11  office-openplan
--      8  meeting-room
--      4  office-desk-cluster
--      2  office-empty-evening
--      1  whiteboard-wall
--
-- A shelf of twenty-six cards showing five pictures is a shelf where the art
-- carries no information. That is not a rendering bug — the read path is doing
-- exactly what it says — it is a missing asset class. A scene answers "what room
-- is this frame in", which is a question about compositing. A cover answers
-- "which lesson is this", which is a question about telling cards apart, and the
-- two want different pictures.
--
-- WHY COLUMNS ON `lessons` RATHER THAN A `covers` TABLE. A cover is 1:1 with a
-- lesson, has no key of its own, is never shared, and is never composited on.
-- Everything that made `scenes` a table — a stable key, reuse across lessons,
-- a library browsable independently of any lesson — is absent here. Four columns
-- is the whole shape.
--
-- ADDITIVE ONLY. Nothing existing is touched, and a lesson with no cover still
-- renders: the read path falls back to the opening scene exactly as before, and
-- a lesson with neither falls back to the scene gradient. Both older paths stay
-- first-class (M7 R5.4), so this migration cannot take a picture away from a
-- card that had one.

alter table lessons add column if not exists cover_path   text;
alter table lessons add column if not exists cover_prompt text;
alter table lessons add column if not exists cover_seed   text;
alter table lessons add column if not exists cover_model  text;

comment on column lessons.cover_path is
  'Storage path of this lesson''s own cover art, as covers/<slug>/<uuid>.webp. '
  'NULL means the card falls back to the opening frame''s scene. Served through '
  '/api/art, which allowlists this column — a path that merely exists in the '
  'bucket is not servable.';

comment on column lessons.cover_prompt is
  'The subject segment sent to the image model — the only part that varies. '
  'Stored so a cover can be reproduced or nudged without re-deriving it.';

comment on column lessons.cover_seed is
  'Text, not int: providers disagree on the type, and this one has to survive '
  'the provider changing. With cover_prompt and cover_model it is the whole '
  'reproduction record.';

comment on column lessons.cover_model is
  'The provider model id as sent, e.g. local:stable-diffusion-v1-5.';

-- No index. `cover_path` is only ever read alongside the lesson row itself, and
-- the one query that filters on it (the allowlist in /api/art) reads every
-- non-null value in a twenty-six row table.
