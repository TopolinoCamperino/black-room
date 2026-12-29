-- A member's shared watch is also their participation record. A score is optional.
ALTER TABLE public.cineclub_film_ratings ALTER COLUMN rating DROP NOT NULL;
ALTER TABLE public.cineclub_film_ratings DROP CONSTRAINT cineclub_film_ratings_rating_check;
ALTER TABLE public.cineclub_film_ratings ADD CONSTRAINT cineclub_film_ratings_rating_check
  CHECK (rating BETWEEN 0 AND 10);

CREATE OR REPLACE FUNCTION public.notify_club_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_TABLE_NAME = 'cineclub_members' THEN
    PERFORM public.emit_club_notification('club_member_joined', NEW.user_id, NEW.club_id, NULL, NULL, NEW.user_id::text);
  ELSIF TG_TABLE_NAME = 'cineclub_proposals' THEN
    PERFORM public.emit_club_notification('club_proposal', NEW.proposed_by, NEW.club_id, NEW.tmdb_id, NEW.title, NEW.tmdb_id::text);
  ELSIF TG_TABLE_NAME = 'cineclub_watched_films' THEN
    PERFORM public.emit_club_notification('club_watched', NEW.added_by, NEW.club_id, NEW.tmdb_id, NEW.title, NEW.tmdb_id::text);
  ELSIF TG_TABLE_NAME = 'cineclub_film_ratings' THEN
    IF NEW.rating IS NULL AND NULLIF(btrim(NEW.review), '') IS NULL THEN
      RETURN NULL;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.rating IS NOT DISTINCT FROM OLD.rating
      AND NULLIF(btrim(NEW.review), '') IS NOT DISTINCT FROM NULLIF(btrim(OLD.review), '') THEN
      RETURN NULL;
    END IF;
    PERFORM public.emit_club_notification('club_review', NEW.user_id, NEW.club_id, NEW.tmdb_id, NEW.title, NEW.tmdb_id::text);
  END IF;
  RETURN NULL;
END;
$$;
CREATE OR REPLACE FUNCTION private.complete_cineclub_screenings()
RETURNS integer LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  screening public.cineclub_screenings;
  attendees uuid[];
  completed_count integer := 0;
BEGIN
  FOR screening IN
    SELECT s.* FROM public.cineclub_screenings s
    WHERE s.status = 'scheduled' AND s.completed_at IS NULL
      AND s.starts_at <= now() - interval '3 hours'
    ORDER BY s.starts_at, s.id
    LIMIT 100
    FOR UPDATE SKIP LOCKED
  LOOP
    SELECT ARRAY(
      SELECT p.user_id FROM public.cineclub_screening_participants p
      JOIN public.cineclub_members m ON m.club_id = screening.club_id AND m.user_id = p.user_id
      WHERE p.screening_id = screening.id AND p.response = 'accepted'
      ORDER BY p.user_id FOR KEY SHARE OF m
    ) INTO attendees;

    -- A system entry has no actor, so the whole-club activity trigger stays quiet.
    INSERT INTO public.cineclub_watched_films(club_id, tmdb_id, title, poster_path, watch_date)
    VALUES (screening.club_id, screening.tmdb_id, screening.title, screening.poster_path,
      (screening.starts_at AT TIME ZONE screening.time_zone)::date)
    ON CONFLICT (club_id, tmdb_id) DO NOTHING;

    IF cardinality(attendees) > 0 THEN
      INSERT INTO public.cineclub_film_ratings(club_id, tmdb_id, user_id, title, poster_path, rating, rated_at)
      SELECT screening.club_id, screening.tmdb_id, a.user_id, screening.title, screening.poster_path, NULL, NULL
      FROM unnest(attendees) a(user_id)
      ON CONFLICT (club_id, user_id, tmdb_id) DO NOTHING;

      INSERT INTO public.movies_cache(tmdb_id, title, poster_path)
      VALUES (screening.tmdb_id, screening.title, screening.poster_path)
      ON CONFLICT (tmdb_id) DO NOTHING;

      INSERT INTO public.user_movies(user_id, movie_id, status, watch_date, platform, notes, rating, review)
      SELECT a.user_id, screening.tmdb_id, 'watched', screening.starts_at,
        COALESCE(screening.location, queued.platform), queued.notes, queued.rating, queued.review
      FROM unnest(attendees) a(user_id)
      LEFT JOIN public.user_movies queued
        ON queued.user_id = a.user_id AND queued.movie_id = screening.tmdb_id AND queued.status = 'watchlist'
      ON CONFLICT (user_id, movie_id, status) DO NOTHING;

      DELETE FROM public.user_movies
      WHERE user_id = ANY(attendees) AND movie_id = screening.tmdb_id AND status = 'watchlist';

      INSERT INTO public.notifications(recipient_id, kind, actor_name, club_id, club_name,
        movie_id, movie_title, screening_id, event_key)
      SELECT a.user_id, 'club_screening_rating_request', c.name, c.id, c.name,
        screening.tmdb_id, screening.title, screening.id, 'club_screening_rating_request:' || screening.id
      FROM unnest(attendees) a(user_id)
      JOIN public.cineclubs c ON c.id = screening.club_id
      ON CONFLICT (recipient_id, event_key) DO NOTHING;
    END IF;

    DELETE FROM public.cineclub_proposals WHERE club_id = screening.club_id AND tmdb_id = screening.tmdb_id;
    UPDATE public.cineclub_screenings SET completed_at = now() WHERE id = screening.id;
    completed_count := completed_count + 1;
  END LOOP;

  RETURN completed_count;
END;
$$;

-- Recover earlier automatic watches only when the unrated personal entry still points to this screening.
INSERT INTO public.cineclub_film_ratings(club_id, tmdb_id, user_id, title, poster_path, rating, rated_at)
SELECT s.club_id, s.tmdb_id, p.user_id, s.title, s.poster_path, NULL, NULL
FROM public.cineclub_screenings s
JOIN public.cineclub_screening_participants p ON p.screening_id = s.id AND p.response = 'accepted'
JOIN public.cineclub_members m ON m.club_id = s.club_id AND m.user_id = p.user_id
JOIN public.user_movies w ON w.user_id = p.user_id AND w.movie_id = s.tmdb_id
  AND w.status = 'watched' AND w.rating IS NULL AND w.watch_date = s.starts_at
WHERE s.status = 'scheduled' AND s.completed_at IS NOT NULL
ON CONFLICT (club_id, user_id, tmdb_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.get_cineclub_film_screenings(club_id_param uuid, tmdb_id_param integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', s.id, 'startsAt', s.starts_at, 'timeZone', s.time_zone,
      'attendees', (
        SELECT COALESCE(jsonb_agg(
          jsonb_build_object('userId', p.user_id, 'displayName', NULLIF(btrim(pr.display_name), ''),
                             'rating', r.rating, 'review', r.review)
          ORDER BY lower(pr.display_name), p.user_id
        ), '[]'::jsonb)
        FROM public.cineclub_screening_participants p
        JOIN public.cineclub_film_ratings r
          ON r.club_id = s.club_id AND r.tmdb_id = s.tmdb_id AND r.user_id = p.user_id
        LEFT JOIN public.user_profiles pr ON pr.user_id = p.user_id
        WHERE p.screening_id = s.id AND p.response = 'accepted'
      )
    ) ORDER BY s.starts_at DESC, s.id
  ), '[]'::jsonb)
  FROM public.cineclub_screenings s
  JOIN public.cineclub_members m ON m.club_id = s.club_id AND m.user_id = auth.uid()
  WHERE s.club_id = club_id_param AND s.tmdb_id = tmdb_id_param
    AND s.status = 'scheduled' AND s.completed_at IS NOT NULL;
$$;

DROP FUNCTION public.set_cineclub_screening_attendance(uuid, uuid, boolean);
