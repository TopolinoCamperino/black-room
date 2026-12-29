-- Additive inbox: events are produced by database triggers, never by clients.
CREATE TABLE public.notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('friend_request', 'friend_accepted', 'club_member_joined', 'club_proposal', 'club_watched', 'club_review')),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name text NOT NULL,
  club_id uuid REFERENCES public.cineclubs(id) ON DELETE CASCADE,
  club_name text,
  movie_id integer,
  movie_title text,
  friendship_id integer REFERENCES public.friendships(id) ON DELETE CASCADE,
  event_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  UNIQUE (recipient_id, event_key),
  CHECK (actor_id IS NULL OR actor_id <> recipient_id),
  CHECK ((kind LIKE 'club_%') = (club_id IS NOT NULL))
);
CREATE INDEX notifications_recipient_cursor_idx ON public.notifications(recipient_id, id DESC);
CREATE INDEX notifications_recipient_unread_idx ON public.notifications(recipient_id, id DESC) WHERE read_at IS NULL;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notifications FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.notifications_id_seq FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.notifications_id_seq TO service_role;
CREATE POLICY notifications_read_own ON public.notifications FOR SELECT TO authenticated
  USING (recipient_id = (SELECT auth.uid())
    AND (club_id IS NULL OR public.is_cineclub_member(club_id))
    AND (kind <> 'friend_request' OR EXISTS (
      SELECT 1 FROM public.friendships f WHERE f.id = friendship_id AND f.status = 'pending'
    )));

CREATE FUNCTION public.notify_friendship_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE event_kind text; actor uuid; recipient uuid; actor_label text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NULL; END IF;
  IF NEW.status <> 'pending' THEN
    UPDATE public.notifications SET read_at = COALESCE(read_at, now())
      WHERE friendship_id = NEW.id AND kind = 'friend_request';
  END IF;
  IF NEW.status = 'pending' THEN
    event_kind := 'friend_request'; actor := NEW.requester_id; recipient := NEW.addressee_id;
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'accepted' AND OLD.status = 'pending' THEN
    event_kind := 'friend_accepted'; actor := NEW.addressee_id; recipient := NEW.requester_id;
  ELSE RETURN NULL;
  END IF;
  IF actor IS NULL OR recipient IS NULL OR actor = recipient THEN RETURN NULL; END IF;
  SELECT COALESCE(NULLIF(btrim(display_name), ''), 'Utente') INTO actor_label
    FROM public.user_profiles WHERE user_id = actor;
  INSERT INTO public.notifications(recipient_id, kind, actor_id, actor_name, friendship_id, event_key)
    VALUES (recipient, event_kind, actor, COALESCE(actor_label, 'Utente'), NEW.id, event_kind || ':' || NEW.id)
    ON CONFLICT (recipient_id, event_key) DO UPDATE
      SET id = DEFAULT, created_at = clock_timestamp(), read_at = NULL, actor_name = EXCLUDED.actor_name;
  RETURN NULL;
END;
$$;
CREATE TRIGGER friendship_notifications AFTER INSERT OR UPDATE OF status ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.notify_friendship_event();

CREATE FUNCTION public.emit_club_notification(kind_param text, actor_param uuid, club_param uuid,
  movie_param integer, title_param text, entity_param text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor_label text; club_label text;
BEGIN
  IF actor_param IS NULL THEN RETURN; END IF;
  SELECT COALESCE(NULLIF(btrim(display_name), ''), 'Utente') INTO actor_label
    FROM public.user_profiles WHERE user_id = actor_param;
  SELECT name INTO club_label FROM public.cineclubs WHERE id = club_param;
  INSERT INTO public.notifications(recipient_id, kind, actor_id, actor_name, club_id, club_name, movie_id, movie_title, event_key)
    SELECT m.user_id, kind_param, actor_param, COALESCE(actor_label, 'Utente'), club_param,
      club_label, movie_param, title_param,
      kind_param || ':' || club_param || ':' || actor_param || ':' || entity_param
    FROM public.cineclub_members m WHERE m.club_id = club_param AND m.user_id <> actor_param
    ON CONFLICT (recipient_id, event_key) DO UPDATE
      SET id = DEFAULT, created_at = clock_timestamp(), read_at = NULL, actor_name = EXCLUDED.actor_name,
        club_name = EXCLUDED.club_name, movie_title = EXCLUDED.movie_title;
END;
$$;

CREATE FUNCTION public.notify_club_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_TABLE_NAME = 'cineclub_members' THEN
    PERFORM public.emit_club_notification('club_member_joined', NEW.user_id, NEW.club_id, NULL, NULL, NEW.user_id::text);
  ELSIF TG_TABLE_NAME = 'cineclub_proposals' THEN
    PERFORM public.emit_club_notification('club_proposal', NEW.proposed_by, NEW.club_id, NEW.tmdb_id, NEW.title, NEW.tmdb_id::text);
  ELSIF TG_TABLE_NAME = 'cineclub_watched_films' THEN
    PERFORM public.emit_club_notification('club_watched', NEW.added_by, NEW.club_id, NEW.tmdb_id, NEW.title, NEW.tmdb_id::text);
  ELSIF TG_TABLE_NAME = 'cineclub_film_ratings' THEN
    IF TG_OP = 'UPDATE' AND NEW.rating IS NOT DISTINCT FROM OLD.rating
      AND NULLIF(btrim(NEW.review), '') IS NOT DISTINCT FROM NULLIF(btrim(OLD.review), '') THEN
      RETURN NULL;
    END IF;
    PERFORM public.emit_club_notification('club_review', NEW.user_id, NEW.club_id, NEW.tmdb_id, NEW.title, NEW.tmdb_id::text);
  END IF;
  RETURN NULL;
END;
$$;
CREATE TRIGGER club_join_notifications AFTER INSERT ON public.cineclub_members FOR EACH ROW EXECUTE FUNCTION public.notify_club_event();
CREATE TRIGGER club_proposal_notifications AFTER INSERT ON public.cineclub_proposals FOR EACH ROW EXECUTE FUNCTION public.notify_club_event();
CREATE TRIGGER club_watched_notifications AFTER INSERT ON public.cineclub_watched_films FOR EACH ROW EXECUTE FUNCTION public.notify_club_event();
CREATE TRIGGER club_review_notifications AFTER INSERT OR UPDATE ON public.cineclub_film_ratings FOR EACH ROW EXECUTE FUNCTION public.notify_club_event();

-- Invoker functions keep the SELECT policy as the common visibility boundary.
CREATE FUNCTION public.list_notifications(before_id_param bigint DEFAULT NULL,
  unread_only_param boolean DEFAULT false, limit_param integer DEFAULT 30)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE result jsonb; page_limit integer := LEAST(50, GREATEST(1, COALESCE(limit_param, 30)));
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  WITH page AS (
    SELECT n.id, n.kind, n.actor_id, n.actor_name, n.club_id, n.club_name,
      n.movie_id, n.movie_title, n.friendship_id, n.created_at, n.read_at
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

-- The only client mutation is read marking; ownership and current club access
-- are checked again because SECURITY DEFINER bypasses table RLS.
CREATE FUNCTION public.mark_notification_read(notification_id_param bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  UPDATE public.notifications n SET read_at = COALESCE(n.read_at, now())
    WHERE n.id = notification_id_param AND n.recipient_id = auth.uid()
      AND (n.club_id IS NULL OR public.is_cineclub_member(n.club_id))
      AND (n.kind <> 'friend_request' OR EXISTS (SELECT 1 FROM public.friendships f WHERE f.id = n.friendship_id AND f.status = 'pending'));
  IF NOT FOUND THEN RAISE EXCEPTION 'Notifica non disponibile' USING ERRCODE = '42501'; END IF;
END;
$$;
CREATE FUNCTION public.mark_all_notifications_read()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  UPDATE public.notifications n SET read_at = now()
    WHERE n.recipient_id = auth.uid() AND n.read_at IS NULL
      AND (n.club_id IS NULL OR public.is_cineclub_member(n.club_id))
      AND (n.kind <> 'friend_request' OR EXISTS (SELECT 1 FROM public.friendships f WHERE f.id = n.friendship_id AND f.status = 'pending'));
END;
$$;

DROP FUNCTION public.get_pending_requests(uuid);
CREATE FUNCTION public.get_pending_requests(user_uuid uuid)
RETURNS TABLE (requester_id uuid, requester_display_name text, requester_email text, requester_avatar_data text,
  requester_avatar_type text, requester_privacy_settings jsonb, request_date timestamptz, friendship_id integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> user_uuid THEN
    RAISE EXCEPTION 'Accesso alle richieste di un altro utente non consentito' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT f.requester_id, p.display_name, p.email, p.avatar_data,
    p.avatar_type, p.privacy_settings, f.created_at, f.id
    FROM public.friendships f JOIN public.user_profiles p ON p.user_id = f.requester_id
    WHERE f.addressee_id = user_uuid AND f.status = 'pending' ORDER BY f.created_at DESC, f.id DESC;
END;
$$;
CREATE FUNCTION public.get_sent_friend_requests(user_uuid uuid)
RETURNS TABLE (friendship_id integer, addressee_id uuid, addressee_display_name text,
  addressee_email text, addressee_avatar_data text, request_date timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> user_uuid THEN
    RAISE EXCEPTION 'Accesso alle richieste di un altro utente non consentito' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT f.id, f.addressee_id, p.display_name, p.email, p.avatar_data, f.created_at
    FROM public.friendships f JOIN public.user_profiles p ON p.user_id = f.addressee_id
    WHERE f.requester_id = user_uuid AND f.status = 'pending' ORDER BY f.created_at DESC, f.id DESC;
END;
$$;
CREATE FUNCTION public.cancel_friend_request(friendship_id_param integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.friendships WHERE id = friendship_id_param AND requester_id = auth.uid() AND status = 'pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Richiesta non trovata o non annullabile' USING ERRCODE = '42501'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_friendship_event(), public.notify_club_event(),
  public.emit_club_notification(text,uuid,uuid,integer,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_notifications(bigint,boolean,integer), public.mark_notification_read(bigint),
  public.mark_all_notifications_read(), public.get_pending_requests(uuid), public.get_sent_friend_requests(uuid),
  public.cancel_friend_request(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_notifications(bigint,boolean,integer), public.mark_notification_read(bigint),
  public.mark_all_notifications_read(), public.get_pending_requests(uuid), public.get_sent_friend_requests(uuid),
  public.cancel_friend_request(integer) TO authenticated;
