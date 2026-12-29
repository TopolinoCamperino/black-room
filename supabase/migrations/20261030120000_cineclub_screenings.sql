-- Calendar events keep a film snapshot independently of the proposal lifecycle.
CREATE FUNCTION public.valid_cineclub_screening_time_zone(value_param text)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name = value_param);
$$;
REVOKE ALL ON FUNCTION public.valid_cineclub_screening_time_zone(text) FROM PUBLIC, anon, authenticated;

CREATE TABLE public.cineclub_screenings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.cineclubs(id) ON DELETE CASCADE,
  tmdb_id integer NOT NULL CHECK (tmdb_id > 0),
  title text NOT NULL,
  poster_path text,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL CHECK (isfinite(starts_at)),
  time_zone text NOT NULL CHECK (public.valid_cineclub_screening_time_zone(time_zone)),
  location text CHECK (location IS NULL OR (location = btrim(location) AND char_length(location) BETWEEN 1 AND 300)),
  invite_all boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled')),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cineclub_screenings_club_start_idx ON public.cineclub_screenings(club_id, starts_at, id);
CREATE TABLE public.cineclub_screening_participants (
  screening_id uuid NOT NULL REFERENCES public.cineclub_screenings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  response text NOT NULL DEFAULT 'pending' CHECK (response IN ('accepted', 'pending', 'declined')),
  responded_at timestamptz,
  invited_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (screening_id, user_id)
);
CREATE INDEX cineclub_screening_participants_user_idx ON public.cineclub_screening_participants(user_id, screening_id);
ALTER TABLE public.cineclub_screenings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cineclub_screening_participants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cineclub_screenings, public.cineclub_screening_participants FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.cineclub_screenings, public.cineclub_screening_participants TO authenticated;
GRANT ALL ON public.cineclub_screenings, public.cineclub_screening_participants TO service_role;

-- This schema is not exposed through the public API. RLS readers need only
-- USAGE and EXECUTE on its identity-bound boolean access predicate.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;

-- Only this boolean predicate is callable by readers; it bypasses the two
-- calendar policies so checking participant membership cannot recurse.
CREATE FUNCTION private.can_access_cineclub_screening(screening_id_param uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.cineclub_screenings s
    JOIN public.cineclub_members m ON m.club_id = s.club_id AND m.user_id = auth.uid()
    WHERE s.id = screening_id_param AND (s.created_by = auth.uid() OR EXISTS (
      SELECT 1 FROM public.cineclub_screening_participants p WHERE p.screening_id = s.id AND p.user_id = auth.uid()
    ))
  );
$$;
REVOKE ALL ON FUNCTION private.can_access_cineclub_screening(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.can_access_cineclub_screening(uuid) TO authenticated;
CREATE POLICY cineclub_screenings_read_invited ON public.cineclub_screenings FOR SELECT TO authenticated
  USING (private.can_access_cineclub_screening(id));
CREATE POLICY cineclub_screening_participants_read_invited ON public.cineclub_screening_participants FOR SELECT TO authenticated
  USING (private.can_access_cineclub_screening(screening_id));

ALTER TABLE public.notifications
  ADD COLUMN screening_id uuid REFERENCES public.cineclub_screenings(id) ON DELETE CASCADE,
  ADD COLUMN screening_response text CHECK (screening_response IN ('accepted', 'pending', 'declined'));
ALTER TABLE public.notifications DROP CONSTRAINT notifications_kind_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_kind_check CHECK (kind IN (
  'friend_request', 'friend_accepted', 'club_member_joined', 'club_proposal', 'club_watched', 'club_review',
  'club_screening_invite', 'club_screening_updated', 'club_screening_cancelled', 'club_screening_response'
));
ALTER TABLE public.notifications ADD CONSTRAINT notifications_screening_payload_check CHECK (
  ((kind IN ('club_screening_invite', 'club_screening_updated', 'club_screening_cancelled', 'club_screening_response')) = (screening_id IS NOT NULL))
  AND ((kind = 'club_screening_response') = (screening_response IS NOT NULL))
);
CREATE INDEX notifications_screening_idx ON public.notifications(screening_id) WHERE screening_id IS NOT NULL;

-- Calendar changes never use the existing whole-club broadcaster.
CREATE FUNCTION public.emit_cineclub_screening_notification(screening_id_param uuid, kind_param text,
  actor_param uuid, recipients_param uuid[], response_param text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE change_key text := gen_random_uuid()::text;
BEGIN
  INSERT INTO public.notifications(recipient_id, kind, actor_id, actor_name, club_id, club_name,
    movie_id, movie_title, screening_id, screening_response, event_key)
  SELECT p.user_id, kind_param, actor_param, COALESCE(NULLIF(btrim(u.display_name), ''), 'Utente'),
    s.club_id, c.name, s.tmdb_id, s.title, s.id, response_param, kind_param || ':' || s.id || ':' || change_key
  FROM public.cineclub_screenings s
  JOIN public.cineclubs c ON c.id = s.club_id
  JOIN public.cineclub_screening_participants p ON p.screening_id = s.id
  JOIN public.cineclub_members m ON m.club_id = s.club_id AND m.user_id = p.user_id
  LEFT JOIN public.user_profiles u ON u.user_id = actor_param
  WHERE s.id = screening_id_param AND p.user_id = ANY(recipients_param) AND p.user_id <> actor_param;
END;
$$;
REVOKE ALL ON FUNCTION public.emit_cineclub_screening_notification(uuid,text,uuid,uuid[],text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.cineclub_screening_json(screening_id_param uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'id', s.id, 'club_id', s.club_id, 'tmdb_id', s.tmdb_id, 'title', s.title, 'poster_path', s.poster_path,
    'created_by', s.created_by, 'creator_name', COALESCE(NULLIF(btrim(u.display_name), ''), 'Utente'),
    'starts_at', s.starts_at, 'time_zone', s.time_zone, 'location', s.location, 'invite_all', s.invite_all,
    'status', s.status, 'revision', s.revision, 'created_at', s.created_at, 'updated_at', s.updated_at,
    'my_response', me.response, 'my_responded_at', me.responded_at,
    'can_manage', s.created_by = auth.uid() AND s.status = 'scheduled' AND s.starts_at > now(),
    'participants', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'user_id', p.user_id, 'display_name', COALESCE(NULLIF(btrim(pr.display_name), ''), 'Utente'),
      'response', p.response, 'responded_at', p.responded_at) ORDER BY p.user_id)
      FROM public.cineclub_screening_participants p LEFT JOIN public.user_profiles pr ON pr.user_id = p.user_id
      WHERE p.screening_id = s.id), '[]'::jsonb))
  FROM public.cineclub_screenings s LEFT JOIN public.user_profiles u ON u.user_id = s.created_by
  LEFT JOIN public.cineclub_screening_participants me ON me.screening_id = s.id AND me.user_id = auth.uid()
  WHERE s.id = screening_id_param AND private.can_access_cineclub_screening(s.id);
$$;
REVOKE ALL ON FUNCTION public.cineclub_screening_json(uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.get_cineclub_screening(screening_id_param uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  IF NOT private.can_access_cineclub_screening(screening_id_param) THEN
    RAISE EXCEPTION 'Proiezione non disponibile' USING ERRCODE = '42501';
  END IF;
  RETURN public.cineclub_screening_json(screening_id_param);
END;
$$;
CREATE FUNCTION public.list_cineclub_screenings(club_id_param uuid, from_param timestamptz, to_param timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  IF NOT public.is_cineclub_member(club_id_param) THEN
    RAISE EXCEPTION 'Accesso riservato ai membri CineClub' USING ERRCODE = '42501';
  END IF;
  IF from_param IS NULL OR to_param IS NULL OR NOT isfinite(from_param) OR NOT isfinite(to_param)
    OR to_param <= from_param OR to_param - from_param > interval '370 days' THEN
    RAISE EXCEPTION 'Intervallo non valido' USING ERRCODE = '22023';
  END IF;
  SELECT COALESCE(jsonb_agg(public.cineclub_screening_json(s.id) ORDER BY s.starts_at, s.id), '[]'::jsonb)
  INTO result FROM public.cineclub_screenings s
  WHERE s.club_id = club_id_param AND s.starts_at >= from_param AND s.starts_at < to_param
    AND private.can_access_cineclub_screening(s.id);
  RETURN result;
END;
$$;

CREATE FUNCTION public.save_cineclub_screening(club_id_param uuid, tmdb_id_param integer,
  starts_at_param timestamptz, time_zone_param text, location_param text DEFAULT NULL,
  invite_all_param boolean DEFAULT true, participant_ids_param uuid[] DEFAULT '{}', screening_id_param uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := auth.uid(); event public.cineclub_screenings; proposal public.cineclub_proposals;
  recipients uuid[]; previous_recipients uuid[]; new_recipients uuid[]; existing_recipients uuid[];
  normalized_location text := NULLIF(btrim(location_param), ''); details_changed boolean; changed boolean;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  IF NOT public.is_cineclub_member(club_id_param) THEN
    RAISE EXCEPTION 'Accesso riservato ai membri CineClub' USING ERRCODE = '42501';
  END IF;
  IF starts_at_param IS NULL OR NOT isfinite(starts_at_param) OR starts_at_param <= now() THEN
    RAISE EXCEPTION 'La proiezione deve essere futura' USING ERRCODE = '22023';
  END IF;
  IF NOT public.valid_cineclub_screening_time_zone(time_zone_param) THEN
    RAISE EXCEPTION 'Fuso orario non valido' USING ERRCODE = '22023';
  END IF;
  IF char_length(normalized_location) > 300 OR invite_all_param IS NULL THEN
    RAISE EXCEPTION 'Dati proiezione non validi' USING ERRCODE = '22023';
  END IF;
  -- Lock the membership snapshot so a concurrent leave cannot remove an
  -- invited member between validation and participant synchronization.
  SELECT COALESCE(array_agg(m.user_id ORDER BY m.user_id), '{}'::uuid[]) INTO recipients
  FROM (SELECT member.user_id FROM public.cineclub_members member
    WHERE member.club_id = club_id_param AND (invite_all_param OR member.user_id = actor
      OR member.user_id = ANY(COALESCE(participant_ids_param, '{}'::uuid[])))
    ORDER BY member.user_id FOR KEY SHARE) m;
  IF NOT (actor = ANY(recipients)) THEN
    RAISE EXCEPTION 'Accesso riservato ai membri CineClub' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(COALESCE(participant_ids_param, '{}'::uuid[])) requested(user_id)
    WHERE requested.user_id IS NULL OR NOT (requested.user_id = ANY(recipients))) THEN
    RAISE EXCEPTION 'Partecipanti non validi per questo club' USING ERRCODE = '22023';
  END IF;

  IF screening_id_param IS NULL THEN
    SELECT * INTO proposal FROM public.cineclub_proposals WHERE club_id = club_id_param AND tmdb_id = tmdb_id_param;
    IF NOT FOUND THEN RAISE EXCEPTION 'Film non proposto in questo club' USING ERRCODE = '22023'; END IF;
    INSERT INTO public.cineclub_screenings(club_id, tmdb_id, title, poster_path, created_by, starts_at, time_zone, location, invite_all)
    VALUES (club_id_param, proposal.tmdb_id, proposal.title, proposal.poster_path, actor, starts_at_param,
      time_zone_param, normalized_location, invite_all_param) RETURNING * INTO event;
    INSERT INTO public.cineclub_screening_participants(screening_id, user_id, response, responded_at)
    SELECT event.id, recipient, CASE WHEN recipient = actor THEN 'accepted' ELSE 'pending' END,
      CASE WHEN recipient = actor THEN now() ELSE NULL END FROM unnest(recipients) recipient;
    PERFORM public.emit_cineclub_screening_notification(event.id, 'club_screening_invite', actor, recipients);
    RETURN event.id;
  END IF;

  SELECT * INTO event FROM public.cineclub_screenings WHERE id = screening_id_param FOR UPDATE;
  IF NOT FOUND OR event.club_id <> club_id_param OR event.created_by <> actor THEN
    RAISE EXCEPTION 'Proiezione non modificabile' USING ERRCODE = '42501';
  END IF;
  IF event.status <> 'scheduled' OR event.starts_at <= now() THEN
    RAISE EXCEPTION 'Proiezione non modificabile' USING ERRCODE = '22023';
  END IF;
  IF tmdb_id_param IS DISTINCT FROM event.tmdb_id THEN
    RAISE EXCEPTION 'Non e possibile cambiare film' USING ERRCODE = '22023';
  END IF;
  SELECT COALESCE(array_agg(user_id ORDER BY user_id), '{}'::uuid[]) INTO previous_recipients
    FROM public.cineclub_screening_participants WHERE screening_id = event.id;
  details_changed := event.starts_at IS DISTINCT FROM starts_at_param OR event.time_zone IS DISTINCT FROM time_zone_param
    OR event.location IS DISTINCT FROM normalized_location;
  changed := details_changed OR event.invite_all IS DISTINCT FROM invite_all_param OR previous_recipients IS DISTINCT FROM recipients;
  IF NOT changed THEN RETURN event.id; END IF;
  SELECT COALESCE(array_agg(u), '{}'::uuid[]) INTO new_recipients FROM unnest(recipients) u WHERE NOT (u = ANY(previous_recipients));
  SELECT COALESCE(array_agg(u), '{}'::uuid[]) INTO existing_recipients FROM unnest(recipients) u WHERE u = ANY(previous_recipients);
  DELETE FROM public.cineclub_screening_participants WHERE screening_id = event.id AND NOT (user_id = ANY(recipients));
  IF details_changed THEN
    UPDATE public.cineclub_screening_participants SET response = 'pending', responded_at = NULL
      WHERE screening_id = event.id AND user_id <> actor;
  END IF;
  INSERT INTO public.cineclub_screening_participants(screening_id, user_id)
    SELECT event.id, u FROM unnest(new_recipients) u;
  UPDATE public.cineclub_screenings SET starts_at = starts_at_param, time_zone = time_zone_param,
    location = normalized_location, invite_all = invite_all_param, revision = revision + 1, updated_at = clock_timestamp()
    WHERE id = event.id;
  PERFORM public.emit_cineclub_screening_notification(event.id, 'club_screening_invite', actor, new_recipients);
  PERFORM public.emit_cineclub_screening_notification(event.id, 'club_screening_updated', actor, existing_recipients);
  RETURN event.id;
END;
$$;

CREATE FUNCTION public.respond_cineclub_screening(screening_id_param uuid, response_param text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := auth.uid(); event public.cineclub_screenings; participant public.cineclub_screening_participants; recipients uuid[];
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  SELECT * INTO event FROM public.cineclub_screenings WHERE id = screening_id_param FOR UPDATE;
  IF NOT FOUND OR NOT private.can_access_cineclub_screening(screening_id_param) THEN
    RAISE EXCEPTION 'Proiezione non disponibile' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO participant FROM public.cineclub_screening_participants WHERE screening_id = event.id AND user_id = actor;
  IF NOT FOUND THEN RAISE EXCEPTION 'Proiezione non disponibile' USING ERRCODE = '42501'; END IF;
  IF event.status <> 'scheduled' OR event.starts_at <= now() THEN
    RAISE EXCEPTION 'Risposta non consentita' USING ERRCODE = '22023';
  END IF;
  IF response_param IS NULL OR response_param NOT IN ('accepted', 'pending', 'declined') THEN
    RAISE EXCEPTION 'Risposta non valida' USING ERRCODE = '22023';
  END IF;
  IF participant.response = response_param AND participant.responded_at IS NOT NULL THEN RETURN; END IF;
  UPDATE public.cineclub_screening_participants SET response = response_param, responded_at = clock_timestamp()
    WHERE screening_id = event.id AND user_id = actor;
  SELECT array_agg(user_id) INTO recipients FROM public.cineclub_screening_participants WHERE screening_id = event.id;
  PERFORM public.emit_cineclub_screening_notification(event.id, 'club_screening_response', actor, recipients, response_param);
END;
$$;
CREATE FUNCTION public.cancel_cineclub_screening(screening_id_param uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := auth.uid(); event public.cineclub_screenings; recipients uuid[];
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  SELECT * INTO event FROM public.cineclub_screenings WHERE id = screening_id_param FOR UPDATE;
  IF NOT FOUND OR event.created_by <> actor OR NOT public.is_cineclub_member(event.club_id) THEN
    RAISE EXCEPTION 'Proiezione non modificabile' USING ERRCODE = '42501';
  END IF;
  IF event.status = 'cancelled' THEN RETURN; END IF;
  IF event.starts_at <= now() THEN RAISE EXCEPTION 'Proiezione non modificabile' USING ERRCODE = '22023'; END IF;
  UPDATE public.cineclub_screenings SET status = 'cancelled', revision = revision + 1, updated_at = clock_timestamp() WHERE id = event.id;
  SELECT array_agg(user_id) INTO recipients FROM public.cineclub_screening_participants WHERE screening_id = event.id;
  PERFORM public.emit_cineclub_screening_notification(event.id, 'club_screening_cancelled', actor, recipients);
END;
$$;

DROP POLICY notifications_read_own ON public.notifications;
CREATE POLICY notifications_read_own ON public.notifications FOR SELECT TO authenticated
  USING (recipient_id = (SELECT auth.uid())
    AND (club_id IS NULL OR public.is_cineclub_member(club_id))
    AND (screening_id IS NULL OR private.can_access_cineclub_screening(screening_id))
    AND (kind <> 'friend_request' OR EXISTS (
      SELECT 1 FROM public.friendships f WHERE f.id = friendship_id AND f.status = 'pending'
    )));
CREATE OR REPLACE FUNCTION public.list_notifications(before_id_param bigint DEFAULT NULL,
  unread_only_param boolean DEFAULT false, limit_param integer DEFAULT 30)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE result jsonb; page_limit integer := LEAST(50, GREATEST(1, COALESCE(limit_param, 30)));
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  WITH page AS (
    SELECT n.id, n.kind, n.actor_id, n.actor_name, n.club_id, n.club_name,
      n.movie_id, n.movie_title, n.friendship_id, n.screening_id, n.screening_response, n.created_at, n.read_at
    FROM public.notifications n
    WHERE (before_id_param IS NULL OR n.id < before_id_param)
      AND (NOT COALESCE(unread_only_param, false) OR n.read_at IS NULL)
    ORDER BY n.id DESC LIMIT page_limit + 1
  ), visible_page AS (SELECT * FROM page ORDER BY id DESC LIMIT page_limit)
  SELECT jsonb_build_object(
    'items', COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id DESC) FROM visible_page p), '[]'::jsonb),
    'unread_count', (SELECT count(*) FROM public.notifications WHERE read_at IS NULL),
    'next_before_id', CASE WHEN (SELECT count(*) FROM page) > page_limit THEN (SELECT min(id) FROM visible_page) ELSE NULL END
  ) INTO result;
  RETURN result;
END;
$$;
CREATE OR REPLACE FUNCTION public.mark_notification_read(notification_id_param bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  UPDATE public.notifications n SET read_at = COALESCE(n.read_at, now())
    WHERE n.id = notification_id_param AND n.recipient_id = auth.uid()
      AND (n.club_id IS NULL OR public.is_cineclub_member(n.club_id))
      AND (n.screening_id IS NULL OR private.can_access_cineclub_screening(n.screening_id))
      AND (n.kind <> 'friend_request' OR EXISTS (SELECT 1 FROM public.friendships f WHERE f.id = n.friendship_id AND f.status = 'pending'));
  IF NOT FOUND THEN RAISE EXCEPTION 'Notifica non disponibile' USING ERRCODE = '42501'; END IF;
END;
$$;
CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  UPDATE public.notifications n SET read_at = now()
    WHERE n.recipient_id = auth.uid() AND n.read_at IS NULL
      AND (n.club_id IS NULL OR public.is_cineclub_member(n.club_id))
      AND (n.screening_id IS NULL OR private.can_access_cineclub_screening(n.screening_id))
      AND (n.kind <> 'friend_request' OR EXISTS (SELECT 1 FROM public.friendships f WHERE f.id = n.friendship_id AND f.status = 'pending'));
END;
$$;

REVOKE ALL ON FUNCTION public.list_cineclub_screenings(uuid,timestamptz,timestamptz), public.get_cineclub_screening(uuid),
  public.save_cineclub_screening(uuid,integer,timestamptz,text,text,boolean,uuid[],uuid),
  public.respond_cineclub_screening(uuid,text), public.cancel_cineclub_screening(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_cineclub_screenings(uuid,timestamptz,timestamptz), public.get_cineclub_screening(uuid),
  public.save_cineclub_screening(uuid,integer,timestamptz,text,text,boolean,uuid[],uuid),
  public.respond_cineclub_screening(uuid,text), public.cancel_cineclub_screening(uuid) TO authenticated;
