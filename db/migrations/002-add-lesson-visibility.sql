-- Migration 002 — per-lesson public/members visibility
--
-- Run in the Supabase SQL Editor. Safe to re-run.
--
-- WHY: ARCHITECTURE.md claims the read path is "indexable by search engines",
-- but every select policy was granted `to authenticated` — and a crawler is an
-- anonymous visitor. Published lessons were therefore invisible to Google. The
-- schema and the architecture doc wanted different things.
--
-- Rather than choose all-public or all-private, visibility becomes a SECOND AXIS
-- alongside status, decided per lesson and changeable at any time:
--
--                  status = draft        status = published
--   members        nobody sees it        signed-in learners only
--   public         nobody sees it        anyone, including crawlers
--
-- Both axes are column values, so flipping one lesson from members to public
-- (or back) after go-live is a single UPDATE. No migration, no deploy, no policy
-- edit. That is the point of doing it this way.
--
-- DEFAULT IS 'members', deliberately. A new lesson must never become publicly
-- readable because someone forgot to set a field. Publishing is opt-in twice:
-- once to publish, once to expose.

begin;

-- ---------- the column ----------
alter table lessons
  add column if not exists visibility text not null default 'members';

alter table lessons
  drop constraint if exists lessons_visibility_check;

alter table lessons
  add constraint lessons_visibility_check
  check (visibility in ('public', 'members'));

-- The anon policies below filter on (status, visibility) on every read, so the
-- pair needs an index. Partial, because rows that are not published can never
-- satisfy either policy.
create index if not exists idx_lessons_public
  on lessons (visibility)
  where status = 'published';

-- ---------- anonymous read: the curriculum spine ----------
-- Needed so a crawler or a not-yet-signed-up reader can navigate to a lesson.
-- These carry no learner data — they are the table of contents.

drop policy if exists "volumes readable by anon" on volumes;
create policy "volumes readable by anon" on volumes
  for select to anon using (true);

drop policy if exists "approved modules readable by anon" on modules;
create policy "approved modules readable by anon" on modules
  for select to anon using (review_status = 'approved');

-- ---------- anonymous read: public lessons only ----------
drop policy if exists "public lessons readable by anon" on lessons;
create policy "public lessons readable by anon" on lessons
  for select to anon
  using (status = 'published' and visibility = 'public');

-- Frames mirror the lesson test through an EXISTS check. This is the riskiest
-- policy in the migration: get the predicate wrong and either every draft leaks
-- to anonymous visitors, or public lessons render as blank. Note it repeats BOTH
-- conditions — inheriting only `status` would expose members-only content.
drop policy if exists "public frames readable by anon" on lesson_frames;
create policy "public frames readable by anon" on lesson_frames
  for select to anon
  using (exists (
    select 1 from lessons l
    where l.id = lesson_frames.lesson_id
      and l.status = 'published'
      and l.visibility = 'public'
  ));

drop policy if exists "public frame cast readable by anon" on frame_cast;
create policy "public frame cast readable by anon" on frame_cast
  for select to anon
  using (exists (
    select 1
    from lesson_frames f
    join lessons l on l.id = f.lesson_id
    where f.id = frame_cast.frame_id
      and l.status = 'published'
      and l.visibility = 'public'
  ));

-- ---------- anonymous read: shared art and frameworks ----------
-- A public lesson that cannot load its own scene and cutouts is not public. The
-- roster and scene index are not secrets — they are closer to marketing material
-- than to data. Per-lesson asset restriction would need a join through
-- frame_cast on every image read, for no security benefit.
drop policy if exists "assets readable by anon" on scenes;
create policy "assets readable by anon" on scenes
  for select to anon using (true);

drop policy if exists "assets readable by anon" on cast_members;
create policy "assets readable by anon" on cast_members
  for select to anon using (true);

drop policy if exists "assets readable by anon" on cast_poses;
create policy "assets readable by anon" on cast_poses
  for select to anon using (true);

drop policy if exists "assets readable by anon" on frameworks;
create policy "assets readable by anon" on frameworks
  for select to anon using (true);

-- NOT granted to anon, and this is the line that matters:
--   users · user_progress · lesson_responses · concept_tracker
--   knowledge_graph · revision_cards · journal
-- Per-learner data stays authenticated-and-own-rows-only. Nothing above widens
-- it, and nothing ever should.

commit;

-- ---------- verify ----------
-- 1. The column and its constraint exist, defaulting to members:
--
--   select column_name, column_default, is_nullable
--   from information_schema.columns
--   where table_name = 'lessons' and column_name = 'visibility';
--
-- 2. No learner table gained an anon policy. MUST return zero rows:
--
--   select tablename, policyname, roles
--   from pg_policies
--   where schemaname = 'public'
--     and 'anon' = any(roles)
--     and tablename in ('users','user_progress','lesson_responses',
--                       'concept_tracker','knowledge_graph','revision_cards','journal');
--
-- 3. Round-trip a lesson, once one exists. As an anonymous reader it should
--    appear only while visibility = 'public':
--
--   update lessons set status = 'published', visibility = 'public' where id = 1;
--   -- ...anonymous read returns it
--   update lessons set visibility = 'members' where id = 1;
--   -- ...anonymous read returns nothing; signed-in read still returns it
--
-- ---------- still to decide: Storage ----------
-- Table rows are only half of a rendered lesson. The `assets` bucket policy from
-- 05-storage-buckets.sql grants read `to authenticated`, so an anonymous visitor
-- can read a public lesson's TEXT but cannot fetch a single image.
--
-- Two ways to close that, and it is a real trade-off rather than an oversight:
--
--   A. Add an anon read policy on storage.objects for the bucket. Simple, but
--      every asset then becomes fetchable by anyone with a signed URL, including
--      art belonging to members-only lessons.
--   B. Mint signed URLs server-side with the secret key, so Storage stays
--      authenticated-only and the server decides per request. Keeps the bucket
--      tight, but makes SUPABASE_SECRET_KEY required on the read path — which is
--      a meaningful change, since it is currently needed by nothing.
--
-- B is the more correct answer and A is the cheaper one. Deliberately left
-- undone: the choice belongs with whoever is weighing "public art is fine"
-- against "the read path should never hold the secret key".
