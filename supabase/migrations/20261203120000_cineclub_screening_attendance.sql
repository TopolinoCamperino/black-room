ALTER TABLE public.cineclub_screening_participants
  ADD COLUMN attendance_confirmed_at timestamptz;

CREATE FUNCTION public.get_cineclub_film_screenings(club_id_param uuid, tmdb_id_param integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', s.id, 'startsAt', s.starts_at, 'timeZone', s.time_zone,
      'canConfirm', me.user_id IS NOT NULL,
      'confirmed', me.attendance_confirmed_at IS NOT NULL,
      'attendees', (
        SELECT COALESCE(jsonb_agg(
          jsonb_build_object('userId', p.user_id, 'displayName', NULLIF(btrim(pr.display_name), ''),
                             'rating', r.rating)
          ORDER BY lower(pr.display_name), p.user_id
        ), '[]'::jsonb)
        FROM public.cineclub_screening_participants p
        LEFT JOIN public.user_profiles pr ON pr.user_id = p.user_id
        LEFT JOIN public.cineclub_film_ratings r
          ON r.club_id = s.club_id AND r.tmdb_id = s.tmdb_id AND r.user_id = p.user_id
        WHERE p.screening_id = s.id AND p.attendance_confirmed_at IS NOT NULL
      )
    ) ORDER BY s.starts_at DESC, s.id
  ), '[]'::jsonb)
  FROM public.cineclub_screenings s
  JOIN public.cineclub_members m ON m.club_id = s.club_id AND m.user_id = auth.uid()
  LEFT JOIN public.cineclub_screening_participants me ON me.screening_id = s.id AND me.user_id = auth.uid()
  WHERE s.club_id = club_id_param AND s.tmdb_id = tmdb_id_param
    AND s.status = 'scheduled' AND s.completed_at IS NOT NULL;
$$;

CREATE FUNCTION public.set_cineclub_screening_attendance(
  club_id_param uuid, screening_id_param uuid, attended_param boolean
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  screening public.cineclub_screenings;
BEGIN
  SELECT s.* INTO screening FROM public.cineclub_screenings s
  JOIN public.cineclub_members m ON m.club_id = s.club_id AND m.user_id = auth.uid()
  WHERE s.id = screening_id_param AND s.club_id = club_id_param
    AND s.status = 'scheduled' AND s.completed_at IS NOT NULL
  FOR UPDATE OF s;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Screening unavailable' USING ERRCODE = '42501';
  END IF;

  UPDATE public.cineclub_screening_participants p
  SET attendance_confirmed_at = CASE WHEN attended_param THEN COALESCE(p.attendance_confirmed_at, now()) END
  WHERE p.screening_id = screening.id AND p.user_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Screening invitation required' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.get_cineclub_film_screenings(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_cineclub_screening_attendance(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_cineclub_film_screenings(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_cineclub_screening_attendance(uuid, uuid, boolean) TO authenticated;
