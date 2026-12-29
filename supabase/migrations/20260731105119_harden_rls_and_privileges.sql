-- Supabase-first security boundary.
-- Keep the imported baseline immutable and apply all hardening incrementally.

CREATE OR REPLACE FUNCTION public.is_cineclub_member()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (
      SELECT profile.is_cineclub_member
      FROM public.user_profiles AS profile
      WHERE profile.user_id = (SELECT auth.uid())
    ),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.are_friends(
  user1_uuid uuid,
  user2_uuid uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller_id uuid := auth.uid();
BEGIN
  IF caller_id IS NULL
     OR (caller_id <> user1_uuid AND caller_id <> user2_uuid) THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.friendships AS friendship
    WHERE (
      (friendship.requester_id = user1_uuid AND friendship.addressee_id = user2_uuid)
      OR
      (friendship.requester_id = user2_uuid AND friendship.addressee_id = user1_uuid)
    )
    AND friendship.status = 'accepted'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.check_display_name_exists(
  display_name_param text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users AS account
    WHERE account.raw_user_meta_data->>'display_name' = display_name_param
  );
$$;

CREATE OR REPLACE FUNCTION public.get_pending_requests(
  user_uuid uuid
)
RETURNS TABLE (
  requester_id               uuid,
  requester_display_name     text,
  requester_email            text,
  requester_avatar_data      text,
  requester_avatar_type      text,
  requester_privacy_settings jsonb,
  request_date               timestamp with time zone
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> user_uuid THEN
    RAISE EXCEPTION 'Accesso alle richieste di un altro utente non consentito'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    friendship.requester_id,
    profile.display_name,
    profile.email,
    profile.avatar_data,
    profile.avatar_type,
    profile.privacy_settings,
    friendship.created_at
  FROM public.friendships AS friendship
  JOIN public.user_profiles AS profile
    ON profile.user_id = friendship.requester_id
  WHERE friendship.addressee_id = user_uuid
    AND friendship.status = 'pending';
END;
$$;

CREATE OR REPLACE FUNCTION public.get_user_friends(
  user_uuid uuid
)
RETURNS TABLE (
  friend_id               uuid,
  friend_display_name     text,
  friend_email            text,
  friend_avatar_data      text,
  friend_avatar_type      text,
  friend_privacy_settings jsonb,
  friendship_date         timestamp with time zone
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> user_uuid THEN
    RAISE EXCEPTION 'Accesso agli amici di un altro utente non consentito'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    CASE
      WHEN friendship.requester_id = user_uuid THEN friendship.addressee_id
      ELSE friendship.requester_id
    END,
    profile.display_name,
    profile.email,
    profile.avatar_data,
    profile.avatar_type,
    profile.privacy_settings,
    friendship.created_at
  FROM public.friendships AS friendship
  JOIN public.user_profiles AS profile
    ON profile.user_id = CASE
      WHEN friendship.requester_id = user_uuid THEN friendship.addressee_id
      ELSE friendship.requester_id
    END
  WHERE (
    friendship.requester_id = user_uuid
    OR friendship.addressee_id = user_uuid
  )
  AND friendship.status = 'accepted';
END;
$$;

CREATE OR REPLACE FUNCTION public.send_friend_request(
  addressee_email text
)
RETURNS TABLE (
  friendship_id integer,
  requester_id uuid,
  addressee_id uuid,
  friendship_status text,
  request_date timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller_id uuid := auth.uid();
  target_id uuid;
  existing_friendship public.friendships%ROWTYPE;
BEGIN
  IF caller_id IS NULL THEN
    RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501';
  END IF;

  IF addressee_email IS NULL OR btrim(addressee_email) = '' THEN
    RAISE EXCEPTION 'Email richiesta' USING ERRCODE = '22023';
  END IF;

  SELECT profile.user_id
  INTO target_id
  FROM public.user_profiles AS profile
  WHERE lower(profile.email) = lower(btrim(addressee_email))
  LIMIT 1;

  IF target_id IS NULL THEN
    RAISE EXCEPTION 'Utente non trovato' USING ERRCODE = 'P0002';
  END IF;

  IF target_id = caller_id THEN
    RAISE EXCEPTION 'Non puoi inviare una richiesta a te stesso'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.user_blocks AS block
    WHERE (
      block.blocker_id = caller_id
      AND block.blocked_id = target_id
    ) OR (
      block.blocker_id = target_id
      AND block.blocked_id = caller_id
    )
  ) THEN
    RAISE EXCEPTION 'Richiesta non consentita' USING ERRCODE = '42501';
  END IF;

  SELECT friendship.*
  INTO existing_friendship
  FROM public.friendships AS friendship
  WHERE (
    friendship.requester_id = caller_id
    AND friendship.addressee_id = target_id
  ) OR (
    friendship.requester_id = target_id
    AND friendship.addressee_id = caller_id
  )
  LIMIT 1;

  IF existing_friendship.id IS NOT NULL
     AND existing_friendship.status IN ('pending', 'accepted') THEN
    RAISE EXCEPTION 'Esiste gia una relazione con questo utente'
      USING ERRCODE = '23505';
  END IF;

  IF existing_friendship.id IS NOT NULL THEN
    UPDATE public.friendships AS friendship
    SET
      requester_id = caller_id,
      addressee_id = target_id,
      status = 'pending',
      updated_at = now()
    WHERE friendship.id = existing_friendship.id
    RETURNING
      friendship.id,
      friendship.requester_id,
      friendship.addressee_id,
      friendship.status,
      friendship.created_at
    INTO
      friendship_id,
      requester_id,
      addressee_id,
      friendship_status,
      request_date;
  ELSE
    INSERT INTO public.friendships (
      requester_id,
      addressee_id,
      status
    )
    VALUES (
      caller_id,
      target_id,
      'pending'
    )
    RETURNING
      id,
      public.friendships.requester_id,
      public.friendships.addressee_id,
      status,
      created_at
    INTO
      friendship_id,
      requester_id,
      addressee_id,
      friendship_status,
      request_date;
  END IF;

  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_friend_movies(
  friend_uuid uuid
)
RETURNS TABLE (
  movie_id integer,
  title text,
  original_title text,
  overview text,
  release_date text,
  runtime integer,
  movie_rating real,
  poster_path text,
  backdrop_path text,
  genres jsonb,
  list_status text,
  user_rating real,
  watch_date timestamp with time zone,
  review text,
  platform text,
  date_added timestamp with time zone
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller_id uuid := auth.uid();
  lists_visible boolean;
BEGIN
  IF caller_id IS NULL THEN
    RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.friendships AS friendship
    WHERE (
      (
        friendship.requester_id = caller_id
        AND friendship.addressee_id = friend_uuid
      ) OR (
        friendship.requester_id = friend_uuid
        AND friendship.addressee_id = caller_id
      )
    )
    AND friendship.status = 'accepted'
  ) THEN
    RAISE EXCEPTION 'Devi essere amico per vedere le liste'
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(
    (profile.privacy_settings->>'public_lists')::boolean,
    true
  )
  INTO lists_visible
  FROM public.user_profiles AS profile
  WHERE profile.user_id = friend_uuid;

  IF NOT COALESCE(lists_visible, false) THEN
    RAISE EXCEPTION 'Le liste di questo utente sono private'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    movie.tmdb_id,
    movie.title,
    movie.original_title,
    movie.overview,
    movie.release_date,
    movie.runtime,
    movie.rating,
    movie.poster_path,
    movie.backdrop_path,
    movie.genres,
    user_movie.status,
    user_movie.rating,
    user_movie.watch_date,
    user_movie.review,
    user_movie.platform,
    user_movie.date_added
  FROM public.user_movies AS user_movie
  JOIN public.movies_cache AS movie
    ON movie.tmdb_id = user_movie.movie_id
  WHERE user_movie.user_id = friend_uuid
    AND user_movie.status IN ('watchlist', 'watched')
  ORDER BY user_movie.date_added DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_profiles (
    user_id,
    email,
    display_name,
    created_at,
    updated_at
  )
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.email),
    now(),
    now()
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Remove the broad grants imported from the legacy schema. New objects are
-- private unless a migration grants the minimum capability explicitly.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.check_display_name_exists(text)
  TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.are_friends(uuid, uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_pending_requests(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_friends(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.send_friend_request(text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_friend_movies(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_cineclub_member()
  TO authenticated;

GRANT SELECT, INSERT ON TABLE public.activity_log TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.activity_log_id_seq TO authenticated;

GRANT SELECT ON TABLE public.movies_cache TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_movies TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.user_movies_id_seq TO authenticated;

GRANT SELECT ON TABLE public.user_profiles TO authenticated;
GRANT INSERT (
  user_id,
  display_name,
  email,
  avatar_url,
  avatar_data,
  avatar_type,
  privacy_settings
) ON TABLE public.user_profiles TO authenticated;
GRANT UPDATE (
  display_name,
  avatar_url,
  avatar_data,
  avatar_type,
  privacy_settings
) ON TABLE public.user_profiles TO authenticated;

GRANT SELECT, INSERT, DELETE ON TABLE public.user_blocks TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.user_blocks_id_seq TO authenticated;

GRANT SELECT, INSERT, DELETE ON TABLE public.friendships TO authenticated;
GRANT UPDATE (status) ON TABLE public.friendships TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.friendships_id_seq TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.cineclub_film_ratings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.cineclub_proposals TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.cineclub_votes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.cineclub_watched_films TO authenticated;

-- Every exposed table must have RLS enabled, including tables whose access is
-- currently reserved to service-role code.
ALTER TABLE public.cineclub_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cineclub_film_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cineclub_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cineclub_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cineclub_watched_films ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can create friendship requests"
  ON public.friendships;
DROP POLICY IF EXISTS "Users can delete their own friendships"
  ON public.friendships;
DROP POLICY IF EXISTS "Users can update their own friendships"
  ON public.friendships;
DROP POLICY IF EXISTS "Users can view their own friendships"
  ON public.friendships;

CREATE POLICY friendships_select_participant ON public.friendships
  FOR SELECT TO authenticated
  USING (
    (SELECT auth.uid()) = requester_id
    OR (SELECT auth.uid()) = addressee_id
  );

CREATE POLICY friendships_insert_requester ON public.friendships
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = requester_id
    AND requester_id IS NOT NULL
    AND addressee_id IS NOT NULL
    AND requester_id <> addressee_id
    AND status = 'pending'
  );

CREATE POLICY friendships_update_addressee ON public.friendships
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = addressee_id AND status = 'pending')
  WITH CHECK (
    (SELECT auth.uid()) = addressee_id
    AND status IN ('accepted', 'rejected')
  );

CREATE POLICY friendships_delete_participant ON public.friendships
  FOR DELETE TO authenticated
  USING (
    (SELECT auth.uid()) = requester_id
    OR (SELECT auth.uid()) = addressee_id
  );

DROP POLICY IF EXISTS "Users can view other profiles for friendships"
  ON public.user_profiles;
DROP POLICY IF EXISTS "Users can view their own profile"
  ON public.user_profiles;
DROP POLICY IF EXISTS "Users can insert their own profile"
  ON public.user_profiles;
DROP POLICY IF EXISTS "Users can update their own profile"
  ON public.user_profiles;

CREATE POLICY user_profiles_select_own ON public.user_profiles
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY user_profiles_insert_own ON public.user_profiles
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY user_profiles_update_own ON public.user_profiles
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS movies_cache_update ON public.movies_cache;
DROP POLICY IF EXISTS movies_cache_write ON public.movies_cache;
DROP POLICY IF EXISTS movies_cache_read ON public.movies_cache;

CREATE POLICY movies_cache_read_authenticated ON public.movies_cache
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY cineclub_ratings_select_member
  ON public.cineclub_film_ratings
  FOR SELECT TO authenticated
  USING ((SELECT public.is_cineclub_member()));

CREATE POLICY cineclub_ratings_insert_own
  ON public.cineclub_film_ratings
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = user_id
  );

CREATE POLICY cineclub_ratings_update_own
  ON public.cineclub_film_ratings
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = user_id
  )
  WITH CHECK (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = user_id
  );

CREATE POLICY cineclub_ratings_delete_own
  ON public.cineclub_film_ratings
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = user_id
  );

CREATE POLICY cineclub_proposals_select_member
  ON public.cineclub_proposals
  FOR SELECT TO authenticated
  USING ((SELECT public.is_cineclub_member()));

CREATE POLICY cineclub_proposals_insert_own
  ON public.cineclub_proposals
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = proposed_by
  );

CREATE POLICY cineclub_proposals_update_own
  ON public.cineclub_proposals
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = proposed_by
  )
  WITH CHECK (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = proposed_by
  );

CREATE POLICY cineclub_proposals_delete_own
  ON public.cineclub_proposals
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = proposed_by
  );

CREATE POLICY cineclub_votes_select_member ON public.cineclub_votes
  FOR SELECT TO authenticated
  USING ((SELECT public.is_cineclub_member()));

CREATE POLICY cineclub_votes_insert_own ON public.cineclub_votes
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = user_id
  );

CREATE POLICY cineclub_votes_update_own ON public.cineclub_votes
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = user_id
  )
  WITH CHECK (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = user_id
  );

CREATE POLICY cineclub_votes_delete_own ON public.cineclub_votes
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = user_id
  );

CREATE POLICY cineclub_watched_select_member
  ON public.cineclub_watched_films
  FOR SELECT TO authenticated
  USING ((SELECT public.is_cineclub_member()));

CREATE POLICY cineclub_watched_insert_own
  ON public.cineclub_watched_films
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = added_by
  );

CREATE POLICY cineclub_watched_update_own
  ON public.cineclub_watched_films
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = added_by
  )
  WITH CHECK (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = added_by
  );

CREATE POLICY cineclub_watched_delete_own
  ON public.cineclub_watched_films
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_cineclub_member())
    AND (SELECT auth.uid()) = added_by
  );
