BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = extensions, public;
SELECT plan(6);

INSERT INTO auth.users (id, email, raw_user_meta_data)
SELECT ('62000000-0000-4000-8000-00000000000' || n)::uuid, 'attendance-' || n || '@example.test',
  jsonb_build_object('display_name', 'Attendance ' || n)
FROM generate_series(1, 3) n;

INSERT INTO public.cineclubs(id, name, created_by) VALUES
  ('62000000-0000-4000-9000-000000000001', 'Attendance Club', '62000000-0000-4000-8000-000000000001');
INSERT INTO public.cineclub_members(club_id, user_id, role)
SELECT '62000000-0000-4000-9000-000000000001', id, 'member'
FROM auth.users WHERE email IN ('attendance-1@example.test', 'attendance-2@example.test');

INSERT INTO public.cineclub_screenings(id, club_id, tmdb_id, title, created_by, starts_at, time_zone, completed_at)
SELECT ('62000000-0000-4000-a000-00000000000' || n)::uuid, '62000000-0000-4000-9000-000000000001',
  62401, 'A film with multiple screenings', '62000000-0000-4000-8000-000000000001',
  now() - n * interval '1 day', 'Europe/Rome', CASE WHEN n > 1 THEN now() END
FROM generate_series(1, 3) n;

INSERT INTO public.cineclub_screening_participants(screening_id, user_id, response)
SELECT id, '62000000-0000-4000-8000-000000000001', 'accepted'
FROM public.cineclub_screenings WHERE tmdb_id = 62401;

INSERT INTO public.cineclub_film_ratings(club_id, tmdb_id, title, user_id, rating)
VALUES ('62000000-0000-4000-9000-000000000001', 62401, 'A film with multiple screenings',
  '62000000-0000-4000-8000-000000000001', 8.25);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '62000000-0000-4000-8000-000000000001', true);
SELECT is(jsonb_array_length(public.get_cineclub_film_screenings('62000000-0000-4000-9000-000000000001', 62401)), 2, 'only completed screenings are listed');
SELECT is(public.get_cineclub_film_screenings('62000000-0000-4000-9000-000000000001', 62401)->0->'attendees'->0->'rating',
  '8.25'::jsonb, 'confirmed calendar attendance reuses the shared film rating');
UPDATE public.cineclub_film_ratings SET rating = NULL
WHERE club_id = '62000000-0000-4000-9000-000000000001' AND tmdb_id = 62401;
SELECT is(public.get_cineclub_film_screenings('62000000-0000-4000-9000-000000000001', 62401)->0->'attendees'->0->'rating',
  'null'::jsonb, 'a shared watch with no rating still appears in attendance');

SELECT set_config('request.jwt.claim.sub', '62000000-0000-4000-8000-000000000002', true);
SELECT is(jsonb_array_length(public.get_cineclub_film_screenings('62000000-0000-4000-9000-000000000001', 62401)->0->'attendees'),
  1, 'club members can see attendance in the film archive');
SELECT set_config('request.jwt.claim.sub', '62000000-0000-4000-8000-000000000003', true);
SELECT is(public.get_cineclub_film_screenings('62000000-0000-4000-9000-000000000001', 62401), '[]'::jsonb, 'outsiders cannot read attendance');

SELECT set_config('request.jwt.claim.sub', '62000000-0000-4000-8000-000000000001', true);
DELETE FROM public.cineclub_film_ratings WHERE club_id = '62000000-0000-4000-9000-000000000001' AND tmdb_id = 62401;
SELECT is(public.get_cineclub_film_screenings('62000000-0000-4000-9000-000000000001', 62401)->0->'attendees',
  '[]'::jsonb, 'unchecking the shared watch removes attendance even if the invitation was accepted');

SELECT * FROM finish();
ROLLBACK;
