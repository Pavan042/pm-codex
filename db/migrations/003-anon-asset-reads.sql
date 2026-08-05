-- Migration 003 — let anonymous visitors load the art for public lessons
--
-- Run in the Supabase SQL Editor, AFTER 002-add-lesson-visibility.sql.
-- Safe to re-run.
--
-- WHY: 002 made a lesson's TEXT anonymously readable when
-- visibility = 'public'. Its images were not. Storage is a separate
-- authorization system from table RLS, and the `assets` bucket policy from
-- 05-storage-buckets.sql granted read `to authenticated` only — so a public
-- lesson rendered as words with empty frames.
--
-- CHOSEN: option A from the foot of 002. Grant anon read on the bucket.
--
-- The alternative (option B) was to mint signed URLs server-side with the secret
-- key, keeping Storage authenticated-only and deciding per request. That is
-- stricter, and it is the right answer once there is paid or gated content worth
-- protecting. It was rejected for now because it makes SUPABASE_SECRET_KEY a
-- requirement of the ordinary read path — a key that bypasses every RLS policy
-- would become load-bearing for anonymous page views, which is a worse trade
-- while there is nothing to protect.
--
-- WHAT THIS DOES NOT DO: make the bucket public. `public = false` stays. Anon
-- gains the right to CREATE SIGNED URLS, which:
--   * expire (<= 1 hour, M8 R5.5)
--   * do not permit listing or enumeration
--   * are revoked wholesale by dropping this one policy
--
-- WHAT IT COSTS, stated plainly: every object in the bucket becomes reachable by
-- anyone who can reach the app, including cutouts and scenes used only by
-- members-only lessons. Since both libraries are shared across the whole
-- curriculum and are nearer to marketing material than to secrets, that is
-- acceptable. It stops being acceptable the moment a lesson's ARTWORK itself is
-- the gated value — at which point switch to option B rather than trying to
-- partition this policy.

begin;

-- Assert the bucket is still private. If someone flipped it public, this policy
-- is irrelevant and the real problem is elsewhere.
update storage.buckets set public = false where id = 'assets';

drop policy if exists "assets_read_anon" on storage.objects;

create policy "assets_read_anon"
  on storage.objects
  for select
  to anon
  using (bucket_id = 'assets');

commit;

-- Still deliberately absent: any insert, update or delete policy for anon or
-- authenticated. Writes remain the secret key's job alone (M8 R5.5). If an
-- upload fails, fix the key it runs under — do not add a write policy here. A
-- permissive write policy would let any visitor overwrite lesson artwork for
-- everyone.

-- ---------- verify ----------
-- 1. The bucket is private and has exactly two read policies, no writes:
--
--   select id, public from storage.buckets where id = 'assets';
--   -- public must be false
--
--   select policyname, cmd, roles
--   from pg_policies
--   where schemaname = 'storage' and tablename = 'objects'
--     and policyname like 'assets%'
--   order by policyname;
--   -- expect: assets_read_anon (SELECT, {anon})
--   --         assets_read_authenticated (SELECT, {authenticated})
--
-- 2. No write policy slipped in. MUST return 0:
--
--   select count(*) from pg_policies
--   where schemaname = 'storage' and tablename = 'objects'
--     and policyname like 'assets%' and cmd <> 'SELECT';
--
-- 3. End to end, once a public lesson with images exists: open it in a private
--    browser window with no session. Text and images both render. Then set that
--    lesson to visibility = 'members' and reload — the text disappears. The
--    images remain fetchable by direct signed URL, which is the accepted cost
--    described above, and the reason option B exists.
--
-- ---------- reverting ----------
--   drop policy if exists "assets_read_anon" on storage.objects;
-- One statement. Anonymous image access stops immediately; signed URLs already
-- issued keep working until they expire, so allow up to an hour.
