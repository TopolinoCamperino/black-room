BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = extensions, public;
SELECT no_plan();

INSERT INTO auth.users (id, email, raw_user_meta_data)
SELECT ('61000000-0000-4000-8000-00000000000' || n)::uuid, 'screening-finish-' || n || '@example.test',
  jsonb_build_object('display_name', 'Screening Finish ' || n)
FROM generate_series(1, 5) n;

INSERT INTO public.cineclubs(id, name, created_by) VALUES
  ('61000000-0000-4000-9000-000000000001', 'Screening Finish Club', '61000000-0000-4000-8000-000000000001');
INSERT INTO public.cineclub_members(club_id, user_id, role)
SELECT '61000000-0000-4000-9000-000000000001', id, 'member'
FROM auth.users WHERE email LIKE 'screening-finish-%' AND email <> 'screening-finish-5@example.test';

INSERT INTO public.cineclub_screenings(id, club_id, tmdb_id, title, poster_path, created_by, starts_at, time_zone, status)
SELECT ('61000000-0000-4000-a000-00000000000' || n)::uuid, '61000000-0000-4000-9000-000000000001',
  61400 + n, 'Screening ' || n, '/screening.jpg', '61000000-0000-4000-8000-000000000001',
  CASE n WHEN 1 THEN '2026-01-03 23:30+00'::timestamptz WHEN 2 THEN now() - interval '2 hours' ELSE now() - interval '4 hours' END,
  'Europe/Rome', CASE n WHEN 3 THEN 'cancelled' ELSE 'scheduled' END
FROM generate_series(1, 4) n;

INSERT INTO public.cineclub_screening_participants(screening_id, user_id, response)
SELECT '61000000-0000-4000-a000-000000000001', id,
  CASE email WHEN 'screening-finish-3@example.test' THEN 'pending' WHEN 'screening-finish-4@example.test' THEN 'declined' ELSE 'accepted' END
FROM auth.users WHERE email LIKE 'screening-finish-%';

INSERT INTO public.cineclub_proposals(club_id, tmdb_id, title, proposed_by) VALUES
  ('61000000-0000-4000-9000-000000000001', 61401, 'Screening 1', '61000000-0000-4000-8000-000000000001');
INSERT INTO public.movies_cache(tmdb_id, title) VALUES (61401, 'Existing metadata');
INSERT INTO public.user_movies(user_id, movie_id, status, rating, review, watch_date, notes) VALUES
  ('61000000-0000-4000-8000-000000000001', 61401, 'watched', 9, 'My review', '2025-01-01', NULL),
  ('61000000-0000-4000-8000-000000000002', 61401, 'watchlist', NULL, NULL, NULL, 'My note'),
  ('61000000-0000-4000-8000-000000000003', 61401, 'watchlist', NULL, NULL, NULL, NULL);

SELECT ok(NOT has_function_privilege('authenticated', 'private.complete_cineclub_screenings()', 'EXECUTE'), 'completion is unavailable to authenticated clients');
SELECT ok(NOT has_function_privilege('anon', 'private.complete_cineclub_screenings()', 'EXECUTE'), 'completion is unavailable to anonymous clients');
SELECT is((SELECT schedule FROM cron.job WHERE jobname = 'complete-cineclub-screenings'), '*/5 * * * *', 'scheduled every five minutes');

SELECT is(private.complete_cineclub_screenings(), 2, 'only due scheduled screenings complete, including a screening without attendees');
SELECT is((SELECT array_agg(tmdb_id ORDER BY tmdb_id) FROM public.cineclub_watched_films
  WHERE club_id = '61000000-0000-4000-9000-000000000001'), ARRAY[61401, 61404], 'only completed films are in club watched');
SELECT is((SELECT watch_date FROM public.cineclub_watched_films WHERE tmdb_id = 61401), '2026-01-04'::date, 'club date respects the screening time zone');
SELECT is((SELECT count(*) FROM public.cineclub_proposals WHERE tmdb_id = 61401), 0::bigint, 'completed film is removed from club proposals');
SELECT is((SELECT title FROM public.movies_cache WHERE tmdb_id = 61401), 'Existing metadata', 'existing metadata is preserved');
SELECT is((SELECT rating FROM public.user_movies WHERE movie_id = 61401 AND review = 'My review'), 9::real, 'existing personal rating is preserved');
SELECT is((SELECT watch_date FROM public.user_movies WHERE movie_id = 61401 AND review = 'My review'), '2025-01-01'::timestamptz, 'existing personal date is preserved');
SELECT is((SELECT watch_date FROM public.user_movies WHERE movie_id = 61401 AND notes = 'My note' AND status = 'watched'),
  '2026-01-03 23:30+00'::timestamptz, 'accepted member gets the screening time and keeps watchlist notes');
SELECT is((SELECT count(*) FROM public.user_movies WHERE movie_id = 61401 AND status = 'watchlist'), 1::bigint, 'unconfirmed watchlist remains and confirmed watchlist is cleared');
SELECT is((SELECT count(*) FROM public.user_movies WHERE movie_id = 61401 AND status = 'watched'), 2::bigint, 'only current members with accepted RSVPs get watched entries');

SELECT is((SELECT count(*) FROM public.cineclub_film_ratings WHERE tmdb_id = 61401 AND rating IS NULL),
  2::bigint, 'accepted members get the club checkbox with no rating');
SELECT is((SELECT count(*) FROM public.notifications WHERE movie_id = 61401 AND kind = 'club_review'),
  0::bigint, 'automatically marking participation does not notify the club of reviews');

SELECT is((SELECT count(*) FROM public.notifications WHERE movie_id = 61401 AND kind = 'club_watched'), 0::bigint, 'automatic completion does not broadcast club activity');
SELECT is((SELECT array_agg(recipient_id ORDER BY recipient_id) FROM public.notifications WHERE kind = 'club_screening_rating_request'),
  ARRAY['61000000-0000-4000-8000-000000000001', '61000000-0000-4000-8000-000000000002']::uuid[],
  'only accepted current members receive one rating request, including the organizer');

INSERT INTO public.cineclub_screening_participants(screening_id, user_id, response)
VALUES ('61000000-0000-4000-a000-000000000002', '61000000-0000-4000-8000-000000000002', 'accepted');
UPDATE public.cineclub_screenings SET starts_at = now() - interval '3 hours'
WHERE id = '61000000-0000-4000-a000-000000000002';
SELECT is(private.complete_cineclub_screenings(), 1, 'screening becomes eligible at exactly three hours');
SELECT is((SELECT title FROM public.movies_cache WHERE tmdb_id = 61402), 'Screening 2', 'missing metadata is seeded from the screening');
SELECT is(private.complete_cineclub_screenings(), 0, 'completed screenings are not replayed');
SELECT is((SELECT count(*) FROM public.notifications WHERE kind = 'club_screening_rating_request'), 3::bigint, 'retry does not duplicate rating requests');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000002', true);
SELECT is((SELECT count(*) FROM public.notifications WHERE kind = 'club_screening_rating_request'), 2::bigint, 'attendee can see their own rating requests');
SELECT set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000003', true);
SELECT is((SELECT count(*) FROM public.notifications WHERE kind = 'club_screening_rating_request'), 0::bigint, 'pending member cannot see any rating requests');

SELECT * FROM finish();
ROLLBACK;
