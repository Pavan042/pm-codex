-- Migration 001 — add 'frustrated' to the mood set
--
-- Run this in the Supabase SQL Editor ONLY if you have already run
-- 01-schema.sql. A fresh install picks the new mood up from the schema
-- file directly and does not need this.
--
-- Safe to re-run.
--
-- WHY: the cast test produced eight expressions against a six-mood schema.
-- 'sad' was dropped — it rarely fits a workplace curriculum and 'worried'
-- covers most of its uses. 'frustrated' earns its place: it is distinct
-- from 'worried' (blocked and annoyed vs. anxious) and it is one of the
-- most common states in a PM story — a stakeholder who won't move, a
-- launch that slips, a decision relitigated for the third time.
--
-- Postgres cannot edit a CHECK constraint in place, so each is dropped
-- and recreated. Two of them: mood is validated both on the pose sheet
-- and again per frame when a character is cast.

begin;

-- ---------- cast_poses ----------
alter table cast_poses
  drop constraint if exists cast_poses_mood_check;

alter table cast_poses
  add constraint cast_poses_mood_check
  check (mood in ('neutral','happy','think','worried','shock','proud','frustrated'));

-- ---------- frame_cast ----------
alter table frame_cast
  drop constraint if exists frame_cast_mood_check;

alter table frame_cast
  add constraint frame_cast_mood_check
  check (mood in ('neutral','happy','think','worried','shock','proud','frustrated'));

commit;

-- ---------- verify ----------
-- Both rows should list all seven moods:
--
--   select conrelid::regclass as table_name, pg_get_constraintdef(oid)
--   from pg_constraint
--   where conname in ('cast_poses_mood_check','frame_cast_mood_check');
