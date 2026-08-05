-- The Product Manager's Codex — Record cast cutout paths
-- Run AFTER the 28 cutouts have been uploaded to the `assets` bucket.
--
-- Safe to re-run. Idempotent: sets the same 28 paths every time.
--
-- PREREQUISITE — upload the local folders as-is, preserving names:
--
--   assets/cutouts/maya/neutral.png   ->   assets bucket, cast/maya/neutral.png
--   assets/cutouts/sam/shock.png      ->   assets bucket, cast/sam/shock.png
--   ...28 files, 4 folders
--
-- The local layout was chosen to mirror the bucket layout, so this is a drag
-- and drop, not a rename. Then this file fills in all 28 storage_path values
-- in one statement — no per-file SQL, no uuids to copy by hand.
--
-- WHY NO UUID IN THE PATH (a deliberate narrowing of M7 R2.4):
-- The uuid in the spec'd scheme guards two things. Enumeration is not one of
-- them that matters here — the bucket is private and served by signed URL, so
-- there is nothing to enumerate. What it genuinely buys is CACHE BUSTING: if
-- a cutout is ever replaced at the same path, a CDN or a still-valid signed
-- URL can keep serving the old image. That is a real risk once the CMS starts
-- revising artwork, and a non-issue for a one-time manual upload of a settled
-- roster. So: flat paths now, uuid paths when the CMS owns uploads.
--
-- If you DO upload with uuids, skip this file and use the per-row form at the
-- bottom instead.

update cast_poses cp
set storage_path = 'cast/' || cm.key || '/' || cp.mood || '.png'
from cast_members cm
where cm.id = cp.cast_member_id
  and cm.key in ('maya', 'sam', 'dev', 'priya');

-- ---------- verify ----------
-- All 28 drawn, nothing left null:
--
--   select count(*) as poses, count(storage_path) as drawn from cast_poses;
--   -- expect poses = 28, drawn = 28
--
-- Per character, to catch a folder that failed to upload:
--
--   select cm.key, count(*) as moods, count(cp.storage_path) as drawn
--   from cast_members cm
--   join cast_poses cp on cp.cast_member_id = cm.id
--   group by cm.key order by cm.key;
--   -- expect 7 and 7 on every row
--
-- Eyeball the generated paths once before trusting them:
--
--   select cm.key, cp.mood, cp.storage_path
--   from cast_poses cp
--   join cast_members cm on cm.id = cp.cast_member_id
--   order by cm.key, cp.mood;

-- ---------- single-pose form ----------
-- For one replacement later, or if you uploaded with uuid paths:
--
--   update cast_poses
--   set storage_path = 'cast/maya/worried/<uuid>.png'
--   where cast_member_id = (select id from cast_members where key = 'maya')
--     and mood = 'worried';
--
-- IMPORTANT when replacing an image: change the PATH, do not just overwrite
-- the file. A path that stays the same can be served from cache long after
-- the bytes behind it changed — which looks exactly like "the regeneration
-- didn't work" and wastes an afternoon.
