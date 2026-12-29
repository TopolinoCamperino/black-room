CREATE EXTENSION IF NOT EXISTS pg_cron;

ALTER TABLE public.cineclub_screenings ADD COLUMN completed_at timestamptz;
CREATE INDEX cineclub_screenings_due_idx ON public.cineclub_screenings(starts_at, id)
  WHERE status = 'scheduled' AND completed_at IS NULL;

ALTER TABLE public.notifications
  DROP CONSTRAINT notifications_kind_check,
  DROP CONSTRAINT notifications_screening_payload_check,
  ADD CONSTRAINT notifications_kind_check CHECK (kind IN (
    'friend_request', 'friend_accepted', 'club_member_joined', 'club_proposal', 'club_watched', 'club_review',
    'club_screening_invite', 'club_screening_updated', 'club_screening_cancelled', 'club_screening_response',
    'club_screening_rating_request'
  )),
  ADD CONSTRAINT notifications_screening_payload_check CHECK (
    ((kind IN ('club_screening_invite', 'club_screening_updated', 'club_screening_cancelled',
      'club_screening_response', 'club_screening_rating_request')) = (screening_id IS NOT NULL))
    AND ((kind = 'club_screening_response') = (screening_response IS NOT NULL))
    AND (kind <> 'club_screening_rating_request' OR movie_id IS NOT NULL)
  );

CREATE FUNCTION private.complete_cineclub_screenings()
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
      INSERT INTO public.movies_cache(tmdb_id, title, poster_path)
      VALUES (screening.tmdb_id, screening.title, screening.poster_path)
      ON CONFLICT (tmdb_id) DO NOTHING;

      INSERT INTO public.user_movies(user_id, movie_id, status, watch_date, platform, notes, rating, review)
      SELECT a.user_id, screening.tmdb_id, 'watched', screening.starts_at,
        queued.platform, queued.notes, queued.rating, queued.review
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

REVOKE ALL ON FUNCTION private.complete_cineclub_screenings() FROM PUBLIC, anon, authenticated, service_role;

SELECT cron.schedule(
  'complete-cineclub-screenings',
  '*/5 * * * *',
  'SELECT private.complete_cineclub_screenings();'
);
