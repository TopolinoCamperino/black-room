-- The Statistics page tracks filmography completion for every director whose
-- work appears in the authenticated user's watched list. Keep the other
-- sections of the RPC unchanged while removing the former top-20 cap and the
-- no-longer-used average rating from the directors payload.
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
    SELECT COALESCE(
      jsonb_agg(to_jsonb(stats) ORDER BY stats.watched_count DESC, stats.director),
      '[]'::jsonb
    ) INTO result
    FROM (
      SELECT mc.director, COUNT(*) AS watched_count
      FROM public.user_movies AS um
      JOIN public.movies_cache AS mc ON mc.tmdb_id = um.movie_id
      WHERE um.user_id = auth.uid()
        AND um.status = 'watched'
        AND NULLIF(BTRIM(mc.director), '') IS NOT NULL
        AND mc.director <> 'Unknown'
      GROUP BY mc.director
    ) AS stats;
  ELSIF section_param IN ('top-year', 'top-all') THEN
    SELECT COALESCE(
      jsonb_agg(to_jsonb(top_movies) ORDER BY top_movies.rating DESC, top_movies.title),
      '[]'::jsonb
    ) INTO result
    FROM (
      SELECT mc.tmdb_id, mc.title, LEFT(mc.release_date, 4) AS year,
        um.rating, mc.poster_path
      FROM public.user_movies AS um
      JOIN public.movies_cache AS mc ON mc.tmdb_id = um.movie_id
      WHERE um.user_id = auth.uid()
        AND um.status = 'watched'
        AND um.rating IS NOT NULL
        AND (
          section_param = 'top-all'
          OR EXTRACT(YEAR FROM um.watch_date) = EXTRACT(YEAR FROM CURRENT_DATE)
        )
      ORDER BY um.rating DESC, mc.title
      LIMIT CASE WHEN section_param = 'top-year' THEN 5 ELSE 10 END
    ) AS top_movies;
  ELSIF section_param = 'platforms' THEN
    SELECT COALESCE(
      jsonb_agg(to_jsonb(platforms) ORDER BY platforms.movies_watched DESC),
      '[]'::jsonb
    ) INTO result
    FROM (
      SELECT um.platform, COUNT(*) AS movies_watched,
        COALESCE(SUM(mc.runtime), 0) AS total_runtime,
        ROUND(AVG(um.rating)::numeric, 2) AS avg_user_rating,
        MIN(um.watch_date) AS first_use,
        MAX(um.watch_date) AS last_use
      FROM public.user_movies AS um
      LEFT JOIN public.movies_cache AS mc ON mc.tmdb_id = um.movie_id
      WHERE um.user_id = auth.uid()
        AND um.status = 'watched'
        AND NULLIF(um.platform, '') IS NOT NULL
      GROUP BY um.platform
    ) AS platforms;
  ELSIF section_param = 'years' THEN
    SELECT COALESCE(
      jsonb_agg(to_jsonb(years) ORDER BY years.release_year DESC),
      '[]'::jsonb
    ) INTO result
    FROM (
      SELECT LEFT(mc.release_date, 4) AS release_year,
        COUNT(*) AS movies_watched,
        ROUND(AVG(mc.rating)::numeric, 2) AS avg_api_rating,
        ROUND(AVG(um.rating)::numeric, 2) AS avg_user_rating,
        COALESCE(SUM(mc.runtime), 0) AS total_runtime
      FROM public.user_movies AS um
      JOIN public.movies_cache AS mc ON mc.tmdb_id = um.movie_id
      WHERE um.user_id = auth.uid()
        AND um.status = 'watched'
        AND mc.release_date IS NOT NULL
      GROUP BY LEFT(mc.release_date, 4)
    ) AS years;
  ELSIF section_param = 'watching' THEN
    SELECT COALESCE(
      jsonb_agg(to_jsonb(months) ORDER BY months.month DESC),
      '[]'::jsonb
    ) INTO result
    FROM (
      SELECT TO_CHAR(um.watch_date, 'YYYY-MM') AS month,
        COUNT(*) AS movies_watched,
        COALESCE(SUM(mc.runtime), 0) AS total_runtime
      FROM public.user_movies AS um
      LEFT JOIN public.movies_cache AS mc ON mc.tmdb_id = um.movie_id
      WHERE um.user_id = auth.uid()
        AND um.status = 'watched'
        AND um.watch_date IS NOT NULL
      GROUP BY TO_CHAR(um.watch_date, 'YYYY-MM')
      ORDER BY month DESC
      LIMIT 12
    ) AS months;
  ELSE
    result := '[]'::jsonb;
  END IF;

  RETURN COALESCE(result, '{}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.get_user_stats(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_stats(text) TO authenticated;
