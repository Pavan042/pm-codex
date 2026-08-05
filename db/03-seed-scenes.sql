-- The Product Manager's Codex — Scene Library Seed
-- Milestone 7, Part 1 (see spec/M7-image-pipeline.md R1.2)
--
-- Run AFTER 01-schema.sql, in the Supabase SQL Editor.
-- Safe to re-run: uses ON CONFLICT to update rather than duplicate.
--
-- WHAT THIS IS: the scene INDEX, not the scene images. Every row here is a
-- background that lessons are allowed to be set in. The photographs do not
-- exist yet, so `storage_path` and `attribution` are deliberately NULL —
-- 01-schema.sql comments that column as "nullable while sourcing", and this
-- is that state. Sourcing fills them in per image; see assets/scene-sourcing.md.
--
-- WHY IT MATTERS THAT THIS LIST IS SHORT: M2 ships the whole scene index to
-- the model as roughly 600 tokens, and the model may only set a lesson in a
-- scene that exists here. A small closed index is what stops it inventing
-- "a rooftop bar in Lisbon at dusk", for which there is no photograph.
--
-- ADDING A SCENE: only when three real premises want it (M7 R1.2). The
-- constraint is the feature. Ten groups, three scenes each.
--
-- TAGS are not decoration — they are the basis on which M2 picks a scene.
-- Vocabulary used below, kept deliberately small:
--   setting   office · home · public · stage · industrial · retail · remote
--   occupancy solo · pair · group
--   register  formal · informal · neutral
--   light     day · night
--
-- A frame renders as 16:9 with a stored portrait safe crop, and cast cutouts
-- stand at left / mid / right / corner positions. Every `description` below
-- notes where the quiet background is, because that is what makes a scene
-- usable rather than merely relevant.

insert into scenes (id, key, title, description, tags) values

-- ---------- 1 · Open-plan office — the default working backdrop ----------
  (1, 'office-openplan',
      'Open-plan office, mid-morning',
      'Wide shot down an open-plan floor, desks receding. The default backdrop when a lesson needs to be simply "at work". Quiet background across the mid and right; keep figures off the desk clutter at left.',
      '["office","group","neutral","day"]'::jsonb),

  (2, 'office-desk-cluster',
      'Desk cluster, two or three workstations',
      'Closer in on a small cluster of desks — the pod a squad actually sits in. Suits a quick side-conversation between two people. Quiet at left and mid.',
      '["office","pair","informal","day"]'::jsonb),

  (3, 'office-empty-evening',
      'Empty office, after hours',
      'The same floor with nobody in it, lights low, screens dark. For the beat after everyone has gone — a decision reconsidered alone. Quiet throughout; strong candidate for solo framing.',
      '["office","solo","neutral","night"]'::jsonb),

-- ---------- 2 · Meeting room — stakeholder and decision scenes ----------
  (4, 'meeting-room',
      'Meeting room, occupied table',
      'Table, chairs, screen on the wall. The room where a decision gets made or blocked. Cast stands or sits at mid and right; leave the screen wall clear for a `device` frame.',
      '["office","group","formal","day"]'::jsonb),

  (5, 'meeting-room-empty',
      'Meeting room, empty',
      'Same room, nobody in it. For arriving early, staying late, or a two-person conversation that needed a door. Quiet everywhere.',
      '["office","pair","formal","day"]'::jsonb),

  (6, 'meeting-room-glass',
      'Glass-walled meeting room seen from outside',
      'Looking in through glass from the floor. Useful when the point is that a conversation is happening and someone is not in it. Quiet at left and right.',
      '["office","group","formal","day"]'::jsonb),

-- ---------- 3 · One-to-one — manager conversations, difficult feedback ----------
  (7, 'one-to-one',
      'Small side room set for two',
      'Two chairs, low table, no audience. Where feedback actually gets delivered. Quiet at left and right; framed for exactly two figures.',
      '["office","pair","formal","day"]'::jsonb),

  (8, 'corridor-chat',
      'Office corridor',
      'A corridor or breakout edge — the unplanned conversation that changes a decision. Quiet along the mid; keep figures off the doorways.',
      '["office","pair","informal","day"]'::jsonb),

  (9, 'stairwell',
      'Office stairwell landing',
      'Between floors, nobody around. The off-the-record version of the corridor. Quiet at mid and right.',
      '["office","pair","informal","day"]'::jsonb),

-- ---------- 4 · Home desk — solo thinking, late realisations ----------
  (10, 'home-desk',
      'Home desk, daylight',
      'A desk at home, window light, one chair. Solo work, focused reading, writing a document. Quiet at mid; framed for one figure.',
      '["home","solo","informal","day"]'::jsonb),

  (11, 'home-desk-night',
      'Home desk, late at night',
      'Same desk after dark, lamp and screen glow. The frame for a late realisation or a document written at midnight. Quiet at mid and left.',
      '["home","solo","informal","night"]'::jsonb),

  (12, 'home-kitchen-table',
      'Kitchen table with a laptop',
      'Domestic, not a study — work that has spilled into the rest of life. Quiet at mid and right.',
      '["home","solo","informal","day"]'::jsonb),

-- ---------- 5 · Coffee shop — informal, off-the-record ----------
  (13, 'coffee-shop',
      'Coffee shop interior',
      'Tables, counter behind. Where a conversation happens because it should not happen in a meeting room. Quiet at mid and right.',
      '["public","pair","informal","day"]'::jsonb),

  (14, 'coffee-shop-window',
      'Coffee shop window seat',
      'One seat at the window, street beyond. Solo thinking somewhere that is not the office. Quiet at left; framed for one figure.',
      '["public","solo","informal","day"]'::jsonb),

  (15, 'canteen',
      'Office canteen or cafeteria',
      'Longer tables, more people, more noise. A group conversation that is not a meeting. Quiet at mid.',
      '["public","group","informal","day"]'::jsonb),

-- ---------- 6 · Conference stage — launches, public commitments ----------
  (16, 'conference-stage',
      'Conference stage from the wings',
      'Stage, lectern, lit backdrop. Where a commitment is made publicly and cannot quietly be walked back. Quiet at mid; keep the backdrop clear of text.',
      '["stage","solo","formal","day"]'::jsonb),

  (17, 'conference-audience',
      'Seated audience from the stage',
      'The reverse angle — rows of seats, faces indistinct. For the moment a claim meets the people who heard it. Quiet at left and right.',
      '["stage","group","formal","day"]'::jsonb),

  (18, 'townhall',
      'Large internal all-hands space',
      'Company all-hands rather than an external conference. Internal announcements, reorganisations, strategy resets. Quiet at mid.',
      '["stage","group","formal","day"]'::jsonb),

-- ---------- 7 · Whiteboard — framework and workshop frames ----------
  (19, 'whiteboard',
      'Whiteboard, wiped clean',
      'A blank board, nothing written. The natural setting for a `framework` frame, and it must stay blank — legible text in a photograph fights the rendered card on top of it.',
      '["office","pair","neutral","day"]'::jsonb),

  (20, 'whiteboard-wall',
      'Wall of boards in a workshop room',
      'A working session in progress, boards and sticky notes at a distance too far to read. Group problem-solving. Quiet at left and mid.',
      '["office","group","informal","day"]'::jsonb),

  (21, 'workshop-table',
      'Workshop table, materials spread out',
      'Standing around a table mid-exercise. Prioritisation, mapping, anything collaborative and physical. Quiet at left and right.',
      '["office","group","informal","day"]'::jsonb),

-- ---------- 8 · Video call — remote and distributed teams ----------
  (22, 'call',
      'Desk set up for a video call',
      'One person''s side of a call — desk, monitor, camera. Pairs with a `device` frame showing what is on the screen. Quiet at mid; framed for one figure.',
      '["remote","solo","neutral","day"]'::jsonb),

  (23, 'call-multi',
      'Screen of a multi-person call',
      'A grid call seen over a shoulder. For distributed decisions and the specific awkwardness of a room plus remote attendees. Keep participant faces indistinct.',
      '["remote","group","formal","day"]'::jsonb),

  (24, 'call-headset-night',
      'Late call from a home desk',
      'A call happening outside working hours — across time zones, or because something is wrong. Quiet at mid and left.',
      '["remote","solo","neutral","night"]'::jsonb),

-- ---------- 9 · Factory / warehouse — operations, supply chain, historical arcs ----------
  (25, 'warehouse',
      'Warehouse aisle',
      'Racking, pallets, concrete floor. Operations and fulfilment lessons, and the backdrop for `historical` arcs set outside software. Quiet along the aisle at mid.',
      '["industrial","solo","neutral","day"]'::jsonb),

  (26, 'factory-floor',
      'Factory production floor',
      'Machinery and line, no legible signage. Manufacturing, throughput, constraint-based lessons. Quiet at left and right.',
      '["industrial","group","neutral","day"]'::jsonb),

  (27, 'loading-bay',
      'Loading bay, doors open',
      'The seam between inside and outside — logistics, handoffs, the last mile. Quiet at mid.',
      '["industrial","pair","neutral","day"]'::jsonb),

-- ---------- 10 · Retail — customer-facing observation ----------
  (28, 'retail-store',
      'Retail shop floor',
      'Shelving and aisles, no readable brand marks. Where a PM watches a real customer instead of reading a dashboard. Quiet at mid and right.',
      '["retail","group","neutral","day"]'::jsonb),

  (29, 'retail-checkout',
      'Checkout counter',
      'The point of transaction — friction, abandonment, the last step before revenue. Quiet at left.',
      '["retail","pair","neutral","day"]'::jsonb),

  (30, 'retail-street',
      'Shopfronts from the street',
      'Outside looking in, signage too distant to read. Establishing shot for observation and teardown lessons. Quiet at mid.',
      '["retail","solo","neutral","day"]'::jsonb)

on conflict (id) do update set
  key         = excluded.key,
  title       = excluded.title,
  description = excluded.description,
  tags        = excluded.tags;
  -- storage_path and attribution are deliberately NOT updated here.
  -- Once a photograph is sourced and its path recorded, re-running this
  -- seed must not wipe it. Those two columns belong to the sourcing
  -- process, not to the index.

-- ---------- resync the identity sequence ----------
-- Inserting explicit ids above does NOT advance the identity sequence, so
-- without this the next insert that omits an id starts at 1 and collides
-- with 'office-openplan'. That failure surfaces later, in the CMS, when
-- someone adds scene 31 — a long way from its cause.
select setval(pg_get_serial_sequence('scenes', 'id'),
              (select max(id) from scenes));

-- ---------- verify ----------
-- Thirty rows, ten groups, no paths yet:
--
--   select count(*) as scenes,
--          count(storage_path) as sourced
--   from scenes;
--   -- expect scenes = 30, sourced = 0
--
-- Scenes still needing a photograph — this is the sourcing worklist, and
-- it shrinks to zero as assets/scene-sourcing.md is worked through:
--
--   select key, title from scenes where storage_path is null order by id;
