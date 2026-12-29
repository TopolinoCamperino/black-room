BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = extensions, public;
SELECT plan(7);

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('61200000-0000-4000-8000-000000000001', 'proposal-watchlist-a@example.test', '{"display_name":"Proposal Watchlist A"}'),
  ('61200000-0000-4000-8000-000000000002', 'proposal-watchlist-b@example.test', '{"display_name":"Proposal Watchlist B"}');

INSERT INTO public.cineclubs (id, name, created_by) VALUES
  ('61200000-0000-4000-9000-000000000001', 'Proposal Watchlist', '61200000-0000-4000-8000-000000000001');
INSERT INTO public.cineclub_members (club_id, user_id, role)
SELECT '61200000-0000-4000-9000-000000000001', id, 'member'
FROM auth.users WHERE email LIKE 'proposal-watchlist-%@example.test';
INSERT INTO public.cineclub_proposals (id, club_id, tmdb_id, title, proposed_by) VALUES
  ('61200000-0000-4000-a000-000000000001', '61200000-0000-4000-9000-000000000001', 612001, 'New proposal', '61200000-0000-4000-8000-000000000001');

INSERT INTO public.movies_cache (tmdb_id, title) VALUES (612001, 'Trusted title');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '61200000-0000-4000-8000-000000000001', true);
INSERT INTO public.cineclub_votes (club_id, proposal_id, user_id, vote_type)
VALUES ('61200000-0000-4000-9000-000000000001', '61200000-0000-4000-a000-000000000001', auth.uid(), 'like');

SELECT is((SELECT status FROM public.user_movies WHERE movie_id = 612001), 'watchlist', 'the like adds the film to Da Vedere');
SELECT is((SELECT title FROM public.movies_cache WHERE tmdb_id = 612001), 'Trusted title', 'the like preserves the trusted cache metadata');
UPDATE public.cineclub_votes SET vote_type = 'like' WHERE user_id = auth.uid();
SELECT is((SELECT count(*) FROM public.user_movies WHERE movie_id = 612001), 1::bigint, 'repeated likes do not duplicate the film');

RESET ROLE;
INSERT INTO public.user_movies (user_id, movie_id, status, rating)
VALUES ('61200000-0000-4000-8000-000000000002', 612001, 'watched', 9);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '61200000-0000-4000-8000-000000000002', true);
INSERT INTO public.cineclub_votes (club_id, proposal_id, user_id, vote_type)
VALUES ('61200000-0000-4000-9000-000000000001', '61200000-0000-4000-a000-000000000001', auth.uid(), 'like');
SELECT is((SELECT array_agg(status) FROM public.user_movies WHERE movie_id = 612001), ARRAY['watched'], 'watched movies stay in Visti only');

SELECT set_config('request.jwt.claim.sub', '61200000-0000-4000-8000-000000000001', true);
DELETE FROM public.cineclub_votes WHERE user_id = auth.uid();
SELECT is((SELECT status FROM public.user_movies WHERE movie_id = 612001), 'watchlist', 'removing the like keeps the personal watchlist');
SELECT is((SELECT count(*) FROM public.cineclub_proposals WHERE tmdb_id = 612001), 1::bigint, 'removing the like keeps the shared proposal');
SELECT is((SELECT count(*) FROM public.cineclub_votes WHERE proposal_id = '61200000-0000-4000-a000-000000000001'), 1::bigint, 'the other member keeps their like');
SELECT * FROM finish();
ROLLBACK;
