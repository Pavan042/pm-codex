-- The Product Manager's Codex — Curriculum Seed
-- Milestone 1, R2.1 (see spec/M1-foundations.md)
--
-- Run AFTER 01-schema.sql, in the Supabase SQL Editor.
-- Safe to re-run: uses ON CONFLICT to update rather than duplicate.
--
-- Fields left NULL below are ones the project brief does not specify
-- (volume subtitles/descriptions/outcomes, module core questions).
-- Fill them in as you write them — nothing here is invented.

-- ============================================================
-- ALL 9 VOLUMES
-- ============================================================

insert into volumes (id, number, title, subtitle, description, outcome, difficulty_range) values
  (1, 1, 'Understanding Humans Before Products', null, null,
      'Build product judgment by understanding human behavior before learning product frameworks.',
      'L100-L500'),
  (2, 2, 'Understanding Products',            null, null, null, 'L200-L500'),
  (3, 3, 'Building Products',                 null, null, null, 'L300-L500'),
  (4, 4, 'Measuring Products',                null, null, null, 'L300-L500'),
  (5, 5, 'Growth, Retention & Monetization',  null, null, null, 'L300-L600'),
  (6, 6, 'Organizations & Leadership',        null, null, null, 'L400-L600'),
  (7, 7, 'Business, Finance & Strategy',      null, null, null, 'L400-L700'),
  (8, 8, 'AI & Future of Product',            null, null, null, 'L400-L700'),
  (9, 9, 'Master Product Leader',             null, null, null, 'L500-L700')
on conflict (id) do update set
  number           = excluded.number,
  title            = excluded.title,
  difficulty_range = excluded.difficulty_range;

-- Keep the auto-increment counter past our explicit IDs
select setval(pg_get_serial_sequence('volumes','id'), (select max(id) from volumes));

-- ============================================================
-- VOLUME I MODULES (12)
-- ============================================================
-- The 12 modules Volume I is organised into. The curriculum is
-- open-ended (see spec/ARCHITECTURE.md, "Canonical figures") — no lesson
-- total is asserted here, and estimated_lessons stays NULL until a module
-- has actually been authored.
-- core_question / difficulty / estimated_lessons left NULL until specified.
--
-- review_status IS SET EXPLICITLY. The schema defaults it to 'draft', and
-- the RLS policy "approved modules readable" exposes only
-- review_status = 'approved' — so a seeded module left at the default is
-- invisible to every learner, silently, with no error anywhere. These 12
-- are the brief's own module list, already approved by a human, so they
-- are seeded as approved.

insert into modules (id, volume_id, number, title, core_question, difficulty, estimated_lessons, review_status) values
  ( 1, 1,  1, 'Seeing Reality',    null, null, null, 'approved'),
  ( 2, 1,  2, 'Why Humans Change', null, null, null, 'approved'),
  ( 3, 1,  3, 'Decision Making',   null, null, null, 'approved'),
  ( 4, 1,  4, 'Trust',             null, null, null, 'approved'),
  ( 5, 1,  5, 'Jobs & Progress',   null, null, null, 'approved'),
  ( 6, 1,  6, 'Attention',         null, null, null, 'approved'),
  ( 7, 1,  7, 'Identity',          null, null, null, 'approved'),
  ( 8, 1,  8, 'Value',             null, null, null, 'approved'),
  ( 9, 1,  9, 'Systems',           null, null, null, 'approved'),
  (10, 1, 10, 'Human Systems',     null, null, null, 'approved'),
  (11, 1, 11, 'Synthesis',         null, null, null, 'approved'),
  (12, 1, 12, 'Capstone',          null, null, null, 'approved')
on conflict (id) do update set
  volume_id     = excluded.volume_id,
  number        = excluded.number,
  title         = excluded.title,
  review_status = excluded.review_status;

select setval(pg_get_serial_sequence('modules','id'), (select max(id) from modules));

-- ============================================================
-- WHAT RUNS NEXT — AND WHY THE ORDER MATTERS
-- ============================================================
--   01-schema.sql        tables, indexes, RLS        (already run)
--   02-seed-curriculum.sql  volumes + modules        (this file)
--   03-seed-scenes.sql   the scene library           <-- BEFORE any lesson
--   04-seed-cast.sql     cast_members + cast_poses   <-- BEFORE any lesson
--   then, and only then, lesson seeds
--
-- Scenes and cast come first because a lesson cannot be authored against an
-- empty asset library. A premise casts a protagonist from cast_members and
-- sets itself in a scene from scenes; lessons.premise_protagonist is a
-- foreign key to cast_members, and every frame's scene_id and cast member
-- must already exist or generation fails validation.
-- See spec/M7-image-pipeline.md (build order) and spec/M2-generation-engine.md R1.2.

-- ============================================================
-- NOTE ON MODULE NAMES
-- ============================================================
-- Volume I's module list above follows the curriculum as actually written,
-- which differs from the original project brief in two places:
--   Module 8  is 'Value'         (the brief said 'Emotion')
--   Module 10 is 'Human Systems' (the brief said 'Groups')
-- The written curriculum wins. Recorded here so the difference reads as a
-- decision rather than a typo.
