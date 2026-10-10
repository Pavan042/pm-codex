-- ============================================================
-- 006 · TESTIMONIALS — what readers say, and who is featured
-- ============================================================
-- Run in the Supabase SQL Editor, after 01-schema.sql. Safe to re-run.
--
-- WHY THIS EXISTS. Feedback about the Codex arrives on LinkedIn — comments on
-- posts, replies, DMs — and none of it is anywhere a visitor can see. The site
-- makes a claim about itself in the first person and offers no evidence that
-- anybody else agrees, which is the one thing a free curriculum by an unknown
-- author most needs.
--
-- TWO SURFACES, ONE TABLE. The homepage grows a featured strip (a handful of
-- named people, high on the page) and a wall (everything published, lower
-- down). Those are two READINGS of the same rows, not two kinds of thing:
-- `featured` is a boolean on the row and `sort_order` decides the strip's
-- order. Modelling them as separate tables would mean the same quote existing
-- twice, and the second copy drifting.
--
-- WHY NOT A `people` TABLE. A person could plausibly leave two comments, and
-- normalising would save re-typing their name. It would also mean two joins on
-- every homepage render and an editing surface with two screens, for a table
-- that will hold tens of rows. When someone comments twice, the second row
-- carries their details again. That is the cheaper mistake.
--
-- CRITICISM IS FIRST-CLASS. `sentiment` allows 'critique', and the reader-facing
-- wall renders it differently rather than hiding it. A testimonial section that
-- can only say nice things is read as advertising; one that publishes a fair
-- objection is read as evidence. Which of them get published is still an
-- editorial decision made per row in the CMS — the column only makes the choice
-- expressible.
--
-- ADDITIVE ONLY. Nothing existing is touched. Every section this table feeds
-- renders nothing at all when the table is empty, so applying the migration
-- changes no page until the first row is published.

begin;

create table if not exists testimonials (
  id           uuid primary key default gen_random_uuid(),

  -- Kebab-case, unique, derived from the name at insert. It is the avatar's
  -- folder in Storage (`testimonials/<slug>/<uuid>.jpg`), which is why it has
  -- to be URL-safe and stable rather than merely pretty — renaming it would
  -- orphan the picture.
  slug         text not null unique,

  name         text not null,
  -- Their LinkedIn headline, as they wrote it: "Senior PM at Acme". Optional,
  -- because a quote with a name and no title is still a quote.
  headline     text,
  linkedin_url text,

  -- Storage path of their photo, `testimonials/<slug>/<uuid>.<ext>`. NULL is
  -- normal and always renders: the card falls back to an initials monogram.
  -- Served through /api/art, which allowlists this column — a file that merely
  -- exists in the bucket is not servable.
  avatar_path  text,

  quote        text not null,

  -- 'praise' or 'critique'. Two values, because the distinction the reader can
  -- see on the card is binary; a finer scale would be an editorial nuance with
  -- no rendering behind it.
  sentiment    text not null default 'praise'
               check (sentiment in ('praise', 'critique')),

  -- When they actually said it, and where. `posted_at` is a date rather than a
  -- timestamp because "3 September" is the resolution anybody cares about, and
  -- it is what orders the featured strip — "recently shared" has to mean the
  -- date on LinkedIn, not the date it was typed into the CMS.
  posted_at    date,
  source_url   text,

  -- Same two-axis model as `lessons`: nothing is visible until it is published,
  -- and the default is the invisible one. A quote is somebody else's words, and
  -- a row must never become public because a field was left alone.
  status       text not null default 'draft'
               check (status in ('draft', 'published', 'archived')),

  -- The featured strip. A row can be published without being featured; a row
  -- that is featured but not published appears nowhere, because publication is
  -- the gate and featuring is the emphasis.
  featured     boolean not null default false,

  -- Manual order within the strip, ascending, ties broken by posted_at desc.
  -- Not `rank` — that is a window function, and a column of that name turns
  -- every ORDER BY into a quoting question.
  sort_order   int not null default 0,

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- The homepage's two queries both filter on status and one also on featured.
-- Partial on published, because no other status can satisfy either read.
create index if not exists idx_testimonials_live
  on testimonials (featured, sort_order, posted_at desc)
  where status = 'published';

comment on table testimonials is
  'Reader feedback gathered from LinkedIn and republished with permission. '
  'Feeds two homepage sections: the featured strip (featured = true) and the '
  'wall (everything published). Written only by the CMS, under the secret key.';

-- ---------- RLS ----------
-- Same shape as the lesson policies in migration 002: anonymous and signed-in
-- readers see published rows and nothing else, and there is NO write policy at
-- all. Writes happen in the CMS under the secret key, which bypasses RLS — so
-- the absence of an insert/update/delete policy is the boundary, not an
-- omission. A leaked publishable key cannot add a fake testimonial.

alter table testimonials enable row level security;

drop policy if exists "published testimonials readable by anon" on testimonials;
create policy "published testimonials readable by anon" on testimonials
  for select to anon using (status = 'published');

drop policy if exists "published testimonials readable by members" on testimonials;
create policy "published testimonials readable by members" on testimonials
  for select to authenticated using (status = 'published');

commit;

-- ---------- verify ----------
-- 1. The table exists with RLS on and exactly two policies, both SELECT:
--
--   select policyname, cmd, roles from pg_policies
--   where schemaname = 'public' and tablename = 'testimonials';
--
-- 2. No write policy slipped in. MUST return zero rows:
--
--   select policyname from pg_policies
--   where schemaname = 'public' and tablename = 'testimonials' and cmd <> 'SELECT';
--
-- 3. Round-trip one row. As an anonymous reader it appears only once published:
--
--   insert into testimonials (slug, name, quote) values ('test-person', 'Test Person', 'A quote.');
--   -- ...anonymous read returns nothing
--   update testimonials set status = 'published' where slug = 'test-person';
--   -- ...anonymous read returns it
--   delete from testimonials where slug = 'test-person';
