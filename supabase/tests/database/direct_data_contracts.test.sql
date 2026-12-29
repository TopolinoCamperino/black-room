BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = extensions, public;

SELECT plan(15);

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES (
  '99999999-9999-4999-8999-999999999999',
  'direct-data@example.test',
  '{"display_name":"Direct Data"}'::jsonb
);
INSERT INTO public.movies_cache (tmdb_id, title, runtime, release_date)
VALUES (9001, 'Contratto diretto', 120, '1999-10-15');
INSERT INTO public.movies_cache (tmdb_id, title, runtime, director)
SELECT 9100 + director_number,
  'Film regista ' || director_number,
  90,
  'Regista ' || director_number
FROM generate_series(1, 21) AS director_number;

SELECT ok(
  NOT has_function_privilege(
    'anon',
    'public.set_movie_status(integer,text,timestamp with time zone,timestamp with time zone,text,text)',
    'EXECUTE'
  ),
  'anon non modifica lo stato film'
);
SELECT ok(
  has_function_privilege(
    'authenticated',
    'public.set_movie_status(integer,text,timestamp with time zone,timestamp with time zone,text,text)',
    'EXECUTE'
  ),
  'authenticated puo modificare il proprio stato film'
);
SELECT ok(
  NOT has_function_privilege(
    'anon',
    'public.save_movie_rating(integer,real,text,timestamp with time zone,text)',
    'EXECUTE'
  ),
  'anon non salva rating'
);
SELECT ok(
  has_function_privilege(
    'authenticated',
    'public.get_user_stats(text)',
    'EXECUTE'
  ),
  'authenticated legge le proprie statistiche'
);

SET LOCAL ROLE authenticated;
SELECT set_config(
  'request.jwt.claim.sub',
  '99999999-9999-4999-8999-999999999999',
  true
);

SELECT lives_ok(
  $$ SELECT public.set_movie_status(9001, 'watchlist') $$,
  'la RPC inserisce uno stato personale'
);
SELECT is(
  (
    SELECT count(*)
    FROM public.user_movies
    WHERE user_id = auth.uid() AND movie_id = 9001 AND status = 'watchlist'
  ),
  1::bigint,
  'lo stato appartiene al JWT corrente'
);
SELECT lives_ok(
  $$ SELECT public.set_movie_status(9001, 'watched', now(), now(), 'Cinema', NULL) $$,
  'la RPC sposta atomicamente il film in una nuova lista'
);
SELECT is(
  (SELECT count(*) FROM public.user_movies WHERE user_id = auth.uid() AND movie_id = 9001),
  1::bigint,
  'dopo lo spostamento esiste un solo stato'
);
SELECT lives_ok(
  $$ SELECT public.save_movie_rating(9001, 8.5, 'Ottimo', NULL, NULL) $$,
  'la RPC salva il rating sul record personale'
);
SELECT is(
  (SELECT rating FROM public.user_movies WHERE user_id = auth.uid() AND movie_id = 9001),
  8.5::real,
  'il rating confermato e persistito in Supabase'
);
SELECT is(
  (public.get_user_stats('overview')->>'total_watched')::integer,
  1,
  'le statistiche derivano dai dati del JWT corrente'
);
INSERT INTO public.user_movies (user_id, movie_id, status, watch_date)
SELECT auth.uid(), 9100 + director_number, 'watched', now()
FROM generate_series(1, 21) AS director_number;
SELECT is(
  jsonb_array_length(public.get_user_stats('directors')),
  21,
  'la statistica include tutti i registi senza il precedente limite a 20'
);
UPDATE public.user_movies
SET watch_date = CURRENT_DATE - INTERVAL '2 years'
WHERE user_id = auth.uid() AND movie_id = 9101;
SELECT is(
  jsonb_array_length(public.get_user_stats('watching')),
  2,
  'la serie mensile include l intera cronologia e non solo gli ultimi 12 mesi'
);
SELECT is(
  (public.get_user_stats('years-current')->0->>'movies_watched')::integer,
  1,
  'il raggruppamento per decennio corrente usa la data di visione'
);
SELECT is(
  (public.remove_movie_status(9001, NULL)->>'deleted')::integer,
  1,
  'la rimozione diretta elimina il record personale'
);

SELECT * FROM finish();
ROLLBACK;
