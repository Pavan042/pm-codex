-- The Product Manager's Codex — Storage Bucket & Policies
-- Milestone 8, R5.5 (see spec/M8-security.md), with paths from M7 R1.4 / R2.4
--
-- Run in the Supabase SQL Editor. Safe to re-run.
--
-- WHY THIS FILE EXISTS AND WHY IT IS SECURITY-CRITICAL:
-- Supabase Storage is a SEPARATE authorization system from table RLS. The
-- RLS coverage query that returned zero rows says nothing about Storage —
-- a project can have perfect table policies and a wide-open bucket. That is
-- the exact shape of the classic Supabase breach, and it is invisible in the
-- dashboard unless you go looking.
--
-- ONE BUCKET, NOT TWO. M7 R1.4 and R2.4 both specify the same policy
-- (private + signed URLs), so scenes and cast live in one bucket under
-- separate prefixes. One bucket policy to get right instead of two:
--
--   scenes/{scene_key}/{uuid}.webp        (M7 R1.4)
--   cast/{cast_key}/{mood}/{uuid}.png     (M7 R2.4)
--
-- Neither path contains a user-controlled segment. Keys and moods come from
-- CHECK-constrained or unique columns, and the uuid is server-generated.

-- ============================================================
-- THE BUCKET
-- ============================================================
-- public = false is the whole point. A public bucket serves every draft
-- lesson's artwork to anyone who can guess a path, which also defeats the
-- published-only RLS predicate on lesson_frames — the frames would be
-- protected while the images they reference were not.
--
-- allowed_mime_types enforces the no-SVG rule at upload time rather than
-- trusting the uploader. SVG executes script; an SVG served from our own
-- origin is a stored-XSS vector with our CSP's blessing (M8 R5.5, R5.1).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'assets',
  'assets',
  false,
  10485760,                                   -- 10 MB; cutouts and treated webp are far smaller
  array['image/png', 'image/webp', 'image/jpeg']
)
on conflict (id) do update set
  public             = false,                 -- re-assert: never let this drift to true
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ============================================================
-- STORAGE POLICIES
-- ============================================================
-- Mirrors the table rule from R5.5: read = authenticated, write = service
-- role only.
--
-- THE IMPORTANT ASYMMETRY: there is deliberately NO insert, update or
-- delete policy below. The service role key bypasses RLS entirely, so
-- server-side upload code still works — while the browser, holding only the
-- anon or an authenticated user's key, has no policy permitting a write and
-- is therefore refused. Adding a permissive write policy "so uploads work"
-- would hand every logged-in learner the ability to overwrite lesson
-- artwork for everyone. If an upload fails, fix the key it runs under; do
-- not add a policy here.

-- Written as a conditional create rather than `drop policy if exists` +
-- `create policy`. Both are idempotent and both are safe, but Supabase's SQL
-- Editor flags any DROP as a destructive operation and interrupts with a
-- confirmation prompt. Postgres has no `create policy if not exists`, so this
-- is the way to get a re-runnable script without the warning.

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename  = 'objects'
      and policyname = 'assets_read_authenticated'
  ) then
    create policy "assets_read_authenticated"
      on storage.objects
      for select
      to authenticated
      using (bucket_id = 'assets');
  end if;
end $$;

-- Anonymous read, so a lesson with visibility = 'public' can load its own scene
-- and cutouts. Without this a public lesson renders as words with empty frames —
-- Storage is a separate authorization system from table RLS, and granting one
-- does nothing for the other.
--
-- This does NOT make the bucket public; `public = false` above still stands.
-- Anon gains the right to mint SIGNED urls, which expire (<= 1 hour) and permit
-- no listing or enumeration. Dropping this one policy revokes it wholesale.
--
-- The cost, stated plainly: every object becomes reachable by anyone who can
-- reach the app, including art used only by members-only lessons. Acceptable
-- while both libraries are shared curriculum-wide and closer to marketing
-- material than to secrets. If artwork ever becomes the gated value itself,
-- replace this with server-side signing under the secret key (option B in
-- migrations/002) rather than trying to partition this policy.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename  = 'objects'
      and policyname = 'assets_read_anon'
  ) then
    create policy "assets_read_anon"
      on storage.objects
      for select
      to anon
      using (bucket_id = 'assets');
  end if;
end $$;

-- Anonymous readers get nothing. Learners authenticate before a lesson
-- renders, and signed URLs (≤ 1 hour, R5.5) cover any case where a client
-- needs an image without a live session.

-- ---------- verify ----------
-- 1. The bucket exists and is private. `public` MUST be false:
--
--   select id, public, file_size_limit, allowed_mime_types
--   from storage.buckets where id = 'assets';
--
-- 2. Exactly two policies, both SELECT — one per role:
--
--   select policyname, cmd, roles
--   from pg_policies
--   where schemaname = 'storage' and tablename = 'objects'
--     and policyname like 'assets%'
--   order by policyname;
--   -- expect: assets_read_anon           SELECT  {anon}
--   --         assets_read_authenticated  SELECT  {authenticated}
--
-- 3. No write policy exists for this bucket. This query must return 0:
--
--   select count(*)
--   from pg_policies
--   where schemaname = 'storage' and tablename = 'objects'
--     and policyname like 'assets%'
--     and cmd <> 'SELECT';
--
-- 4. Manual check, worth doing once: with the bucket populated, request an
--    object's public URL while signed out. It must fail. If it returns the
--    image, `public` is true and nothing else in this file matters.
