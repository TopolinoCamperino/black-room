-- Direct renderer contracts for the Supabase-first desktop application.
-- Every function derives the user from auth.uid(); callers cannot select a
-- different owner and all underlying tables remain protected by RLS.

CREATE OR REPLACE FUNCTION public.set_movie_status(
  movie_id_param integer,
  status_param text,
  date_added_param timestamp with time zone DEFAULT now(),
  watch_date_param timestamp with time zone DEFAULT NULL,
  platform_param text DEFAULT NULL,
  notes_param text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  current_user_id uuid := auth.uid();
  previous_rating real;
  previous_review text;
  stored_row public.user_movies;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501';
  END IF;
  IF movie_id_param IS NULL OR movie_id_param <= 0 THEN
    RAISE EXCEPTION 'movie_id non valido' USING ERRCODE = '22023';
  END IF;
  IF status_param NOT IN ('watched', 'watchlist', 'favorite') THEN
    RAISE EXCEPTION 'status non valido' USING ERRCODE = '22023';
  END IF;

  SELECT rating, review
  INTO previous_rating, previous_review
  FROM public.user_movies
  WHERE user_id = current_user_id AND movie_id = movie_id_param
  ORDER BY (rating IS NOT NULL) DESC, date_added DESC NULLS LAST
  LIMIT 1;

  DELETE FROM public.user_movies
  WHERE user_id = current_user_id AND movie_id = movie_id_param;

  INSERT INTO public.user_movies (
    user_id, movie_id, status, date_added, watch_date, platform, notes,
    rating, review
  ) VALUES (
    current_user_id, movie_id_param, status_param,
    COALESCE(date_added_param, now()), watch_date_param, platform_param,
    notes_param, previous_rating, previous_review
  )
  RETURNING * INTO stored_row;

  RETURN to_jsonb(stored_row);
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_movie_status(
  movie_id_param integer,
  status_param text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  deleted_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501';
  END IF;
  IF status_param IS NOT NULL AND status_param NOT IN ('watched', 'watchlist', 'favorite') THEN
    RAISE EXCEPTION 'status non valido' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.user_movies
  WHERE user_id = auth.uid()
    AND movie_id = movie_id_param
    AND (status_param IS NULL OR status = status_param);
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN jsonb_build_object('success', true, 'deleted', deleted_count);
END;
$$;

CREATE OR REPLACE FUNCTION public.save_movie_rating(
  movie_id_param integer,
  rating_param real,
  review_param text DEFAULT NULL,
  watch_date_param timestamp with time zone DEFAULT NULL,
  platform_param text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  current_user_id uuid := auth.uid();
  previous_row public.user_movies;
  stored_row public.user_movies;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501';
  END IF;
  IF rating_param IS NULL OR rating_param < 0 OR rating_param > 10 THEN
    RAISE EXCEPTION 'rating non valido' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO previous_row
  FROM public.user_movies
  WHERE user_id = current_user_id AND movie_id = movie_id_param
  ORDER BY (status = 'watched') DESC, date_added DESC NULLS LAST
  LIMIT 1;

  DELETE FROM public.user_movies
  WHERE user_id = current_user_id AND movie_id = movie_id_param;

  INSERT INTO public.user_movies (
    user_id, movie_id, status, date_added, watch_date, platform, notes,
    rating, review
  ) VALUES (
    current_user_id,
    movie_id_param,
    COALESCE(previous_row.status, 'watched'),
    COALESCE(previous_row.date_added, now()),
    COALESCE(watch_date_param, previous_row.watch_date, now()),
    COALESCE(platform_param, previous_row.platform),
    previous_row.notes,
    rating_param,
    NULLIF(BTRIM(review_param), '')
  )
  RETURNING * INTO stored_row;

  RETURN to_jsonb(stored_row);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_user_stats(
  section_param text DEFAULT 'overview'
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501';
  END IF;

  IF section_param = 'overview' THEN
    SELECT jsonb_build_object(
      'total_watched', COUNT(*) FILTER (WHERE um.status = 'watched'),
      'total_runtime_minutes', COALESCE(SUM(mc.runtime) FILTER (WHERE um.status = 'watched'), 0),
      'watchedCount', COUNT(*) FILTER (WHERE um.status = 'watched'),
      'watchlistCount', COUNT(*) FILTER (WHERE um.status = 'watchlist'),
      'favoriteCount', COUNT(*) FILTER (WHERE um.status = 'favorite'),
      'totalRuntime', COALESCE(SUM(mc.runtime) FILTER (WHERE um.status = 'watched'), 0)
    ) INTO result
    FROM public.user_movies AS um
    LEFT JOIN public.movies_cache AS mc ON mc.tmdb_id = um.movie_id
    WHERE um.user_id = auth.uid();
  ELSIF section_param = 'directors' THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(stats) ORDER BY stats.watched_count DESC), '[]'::jsonb)
    INTO result
    FROM (
      SELECT mc.director, COUNT(*) AS watched_count,
        ROUND(AVG(um.rating)::numeric, 1) AS avg_rating
      FROM public.user_movies AS um
      JOIN public.movies_cache AS mc ON mc.tmdb_id = um.movie_id
      WHERE um.user_id = auth.uid() AND um.status = 'watched'
        AND NULLIF(mc.director, '') IS NOT NULL AND mc.director <> 'Unknown'
      GROUP BY mc.director
      ORDER BY watched_count DESC
      LIMIT 20
    ) AS stats;
  ELSIF section_param IN ('top-year', 'top-all') THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(top_movies) ORDER BY top_movies.rating DESC, top_movies.title), '[]'::jsonb)
    INTO result
    FROM (
      SELECT mc.tmdb_id, mc.title, LEFT(mc.release_date, 4) AS year,
        um.rating, mc.poster_path
      FROM public.user_movies AS um
      JOIN public.movies_cache AS mc ON mc.tmdb_id = um.movie_id
      WHERE um.user_id = auth.uid() AND um.status = 'watched'
        AND um.rating IS NOT NULL
        AND (
          section_param = 'top-all'
          OR EXTRACT(YEAR FROM um.watch_date) = EXTRACT(YEAR FROM CURRENT_DATE)
        )
      ORDER BY um.rating DESC, mc.title
      LIMIT CASE WHEN section_param = 'top-year' THEN 5 ELSE 10 END
    ) AS top_movies;
  ELSIF section_param = 'platforms' THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(platforms) ORDER BY platforms.movies_watched DESC), '[]'::jsonb)
    INTO result
    FROM (
      SELECT um.platform, COUNT(*) AS movies_watched,
        COALESCE(SUM(mc.runtime), 0) AS total_runtime,
        ROUND(AVG(um.rating)::numeric, 2) AS avg_user_rating,
        MIN(um.watch_date) AS first_use, MAX(um.watch_date) AS last_use
      FROM public.user_movies AS um
      LEFT JOIN public.movies_cache AS mc ON mc.tmdb_id = um.movie_id
      WHERE um.user_id = auth.uid() AND um.status = 'watched'
        AND NULLIF(um.platform, '') IS NOT NULL
      GROUP BY um.platform
    ) AS platforms;
  ELSIF section_param = 'years' THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(years) ORDER BY years.release_year DESC), '[]'::jsonb)
    INTO result
    FROM (
      SELECT LEFT(mc.release_date, 4) AS release_year,
        COUNT(*) AS movies_watched,
        ROUND(AVG(mc.rating)::numeric, 2) AS avg_api_rating,
        ROUND(AVG(um.rating)::numeric, 2) AS avg_user_rating,
        COALESCE(SUM(mc.runtime), 0) AS total_runtime
      FROM public.user_movies AS um
      JOIN public.movies_cache AS mc ON mc.tmdb_id = um.movie_id
      WHERE um.user_id = auth.uid() AND um.status = 'watched'
        AND mc.release_date IS NOT NULL
      GROUP BY LEFT(mc.release_date, 4)
    ) AS years;
  ELSIF section_param = 'watching' THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(months) ORDER BY months.month DESC), '[]'::jsonb)
    INTO result
    FROM (
      SELECT TO_CHAR(um.watch_date, 'YYYY-MM') AS month,
        COUNT(*) AS movies_watched,
        COALESCE(SUM(mc.runtime), 0) AS total_runtime
      FROM public.user_movies AS um
      LEFT JOIN public.movies_cache AS mc ON mc.tmdb_id = um.movie_id
      WHERE um.user_id = auth.uid() AND um.status = 'watched'
        AND um.watch_date IS NOT NULL
      GROUP BY TO_CHAR(um.watch_date, 'YYYY-MM')
      LIMIT 12
    ) AS months;
  ELSE
    result := '[]'::jsonb;
  END IF;

  RETURN COALESCE(result, '{}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.set_movie_status(integer, text, timestamp with time zone, timestamp with time zone, text, text)
  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_movie_status(integer, text)
  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_movie_rating(integer, real, text, timestamp with time zone, text)
  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_user_stats(text)
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.set_movie_status(integer, text, timestamp with time zone, timestamp with time zone, text, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_movie_status(integer, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_movie_rating(integer, real, text, timestamp with time zone, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_stats(text)
  TO authenticated;
