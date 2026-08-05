-- The Product Manager's Codex — Cast Seed
-- Milestone 7, Part 2 (see spec/M7-image-pipeline.md R2.3, assets/cast-prompts.md)
--
-- Run AFTER 01-schema.sql AND db/migrations/001-add-frustrated-mood.sql.
-- Safe to re-run: uses ON CONFLICT to update rather than duplicate.
--
-- WHAT THIS IS: the cast roster and the empty pose sheet — not the artwork.
-- Same pattern as 03-seed-scenes.sql: every row exists with `storage_path`
-- NULL, and generation fills the paths in. 01-schema.sql comments that
-- column as nullable for exactly this reason.
--
-- WHY SEED THE POSES BEFORE THE IMAGES EXIST: it turns "which cutouts still
-- need drawing?" into a query instead of a memory exercise, and it means the
-- mood CHECK constraint is exercised now rather than at upload time. 28 rows
-- is the whole first roster (M7 R2.3).
--
-- The character descriptions live in assets/cast-prompts.md, not here. That
-- file is the generation contract; this is the database index. Keeping the
-- prose in one place is why the cast has stayed consistent.

-- ============================================================
-- THE ROSTER
-- ============================================================
-- Four characters: a protagonist plus three supporting, chosen so that the
-- three recurring workplace tensions each have a face — commercial pressure,
-- technical reality, and design/senior judgement.

insert into cast_members (id, key, name, role, bio, is_recurring) values
  (1, 'maya',  'Maya',  'Product Manager, 3 yrs',
      'The protagonist. Carries most lessons and acts as the reader''s proxy — competent, still learning, makes the mistake the lesson is about.',
      true),

  (2, 'sam',   'Sam',   'Commercial counterpart',
      'Sales or commercial side. The one who brings the request, the deadline, or the customer promise that has already been made.',
      true),

  (3, 'dev',   'Dev',   'Engineer',
      'The reality check. Surfaces cost, constraint and the thing that will break — usually the character who is right and inconvenient.',
      true),

  (4, 'priya', 'Priya', 'Design lead',
      'The senior voice. Applies pressure, asks the question nobody asked, and holds the standard. Where the lesson''s judgement often comes from.',
      true)

on conflict (id) do update set
  key          = excluded.key,
  name         = excluded.name,
  role         = excluded.role,
  bio          = excluded.bio,
  is_recurring = excluded.is_recurring;

select setval(pg_get_serial_sequence('cast_members', 'id'),
              (select max(id) from cast_members));

-- ============================================================
-- THE POSE SHEET — 4 characters × 7 moods = 28 rows
-- ============================================================
-- storage_path stays NULL until a cutout has been generated, passed the
-- dark-background transparency test, and been uploaded to the private
-- bucket (M8 R5.5). See assets/prompts/ for the generation prompts.
--
-- The cross join keeps this honest: every character gets every mood, and
-- the mood list cannot silently drift out of step with the CHECK constraint
-- because there is only one copy of it.

insert into cast_poses (cast_member_id, mood)
select cm.id, m.mood
from cast_members cm
cross join (values
    ('neutral'),
    ('happy'),
    ('think'),
    ('worried'),
    ('shock'),
    ('proud'),
    ('frustrated')
  ) as m(mood)
where cm.key in ('maya', 'sam', 'dev', 'priya')
on conflict (cast_member_id, mood) do nothing;
-- DO NOTHING, not DO UPDATE: if a pose already carries a storage_path,
-- re-running this seed must leave it completely alone.

-- ---------- verify ----------
-- Four characters, 28 poses, nothing drawn yet:
--
--   select count(*) as poses, count(storage_path) as drawn from cast_poses;
--   -- expect poses = 28, drawn = 0
--
-- The generation worklist — shrinks as cutouts are approved and uploaded:
--
--   select cm.key, cp.mood
--   from cast_poses cp
--   join cast_members cm on cm.id = cp.cast_member_id
--   where cp.storage_path is null
--   order by cm.id, cp.id;
--
-- Progress per character, once uploads begin:
--
--   select cm.key,
--          count(*) as moods,
--          count(cp.storage_path) as drawn
--   from cast_members cm
--   join cast_poses cp on cp.cast_member_id = cm.id
--   group by cm.key
--   order by cm.key;
--
-- Recording an approved cutout:
--
--   update cast_poses
--   set storage_path = 'cast/maya/frustrated/<uuid>.png'
--   where cast_member_id = (select id from cast_members where key = 'maya')
--     and mood = 'frustrated';
