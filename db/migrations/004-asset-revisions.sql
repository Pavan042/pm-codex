-- ============================================================
-- 004 · ASSET REVISION HISTORY  (M7 R6.1)
-- ============================================================
-- Run in the Supabase SQL Editor, after 01-schema.sql. Safe to re-run.
--
-- WHY THIS EXISTS NOW: the CMS can generate scene images (web/src/lib/images/).
-- Without this table an image generator has nowhere to put the prompt, the seed,
-- the model, or the reviewer's verdict — so a scene would arrive in Storage with
-- no record of how it got there and no way to reproduce or nudge it.
--
-- ADDITIVE ONLY. `scenes`, `cast_members` and `cast_poses` are untouched: they
-- hold the CURRENT APPROVED asset, one row, no history. This table holds every
-- attempt behind it. The live tables never carry history; this table never
-- carries the render path the app reads.
--
-- THIS TABLE IS ALSO THE RATE LIMIT (M8 R3.3, images 50/day). Every generation
-- writes exactly one row here, so the daily count is a select rather than a
-- second table to keep in sync. See dailyImageCount() in web/src/lib/images/scenes.ts.

create table if not exists asset_revisions (
  id             uuid primary key default gen_random_uuid(),

  -- Exactly one of these is set. Which one also says what kind of asset this
  -- is, so there is no separate type column to drift out of agreement with it.
  scene_id       int  references scenes(id)     on delete cascade,
  cast_pose_id   int  references cast_poses(id) on delete cascade,

  revision       int  not null default 1,
  parent_id      uuid references asset_revisions(id) on delete set null,

  -- The only prompt segment that varies (M7 R3.1). Stored separately from
  -- full_prompt so the feedback loop has something to rewrite that is not the
  -- locked style prefix.
  subject_prompt text,
  full_prompt    text,          -- style prefix + subject + constraints, as sent
  seed           text,          -- reproducibility; text, not int — providers differ

  model          text,          -- the provider model id, as sent
  -- Entries are either an asset_revisions uuid (an approved revision reused as a
  -- reference) or a Storage path (the v1 cast, uploaded flat before this table
  -- existed — see M7 R2.4 on the uuid segment).
  reference_ids  jsonb not null default '[]'::jsonb,

  status         text not null default 'draft'
                   check (status in ('draft','approved','rejected','superseded')),
  in_reference_set boolean not null default false,    -- only ever true if approved

  feedback       text,          -- plain-language reviewer note that produced the NEXT revision
  alt_text       text,          -- mandatory before approval (M7 R5.3)
  storage_path   text,
  attribution    text,          -- generated provenance, or a stock licence credit

  created_by     uuid references users(id) on delete set null,
  created_at     timestamptz not null default now(),

  constraint asset_revisions_one_target check (
    (scene_id is not null and cast_pose_id is null) or
    (scene_id is null and cast_pose_id is not null)
  )
);

create index if not exists idx_asset_rev_scene   on asset_revisions (scene_id, revision desc);
create index if not exists idx_asset_rev_pose    on asset_revisions (cast_pose_id, revision desc);
create index if not exists idx_asset_rev_status  on asset_revisions (status);
create index if not exists idx_asset_rev_refset  on asset_revisions (in_reference_set)
  where in_reference_set;
-- The rate-limit query is `where created_at >= today`, so it gets its own index.
create index if not exists idx_asset_rev_created on asset_revisions (created_at desc);

-- RLS: revision history is an authoring artifact, not learner-facing.
-- Enabled with an admin-only select policy = denied to every learner, while
-- still satisfying M8 R4.2's coverage assertion (RLS on, >= 1 policy). The CMS
-- reads it through the secret key, which bypasses all of this by design.
alter table asset_revisions enable row level security;

drop policy if exists "asset revisions admin only" on asset_revisions;
create policy "asset revisions admin only" on asset_revisions
  for select to authenticated
  using (exists (
    select 1 from users u
    where u.id = auth.uid() and u.role = 'admin'
  ));

-- ---------- check ----------
-- Expect: rowsecurity = true, policies = 1, revisions = 0 on a first run.
select
  (select rowsecurity from pg_tables
    where schemaname = 'public' and tablename = 'asset_revisions')          as rls_enabled,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'asset_revisions')          as policies,
  (select count(*) from asset_revisions)                                    as revisions;
