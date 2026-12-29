-- Migration unit 1: schema_changes
-- Transaction mode: transactional
-- Boundary reason: default

SET check_function_bodies = false;

DROP EXTENSION pg_net;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT DELETE, INSERT, SELECT, UPDATE ON TABLES TO anon;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, USAGE ON SEQUENCES TO anon;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON ROUTINES TO anon;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT DELETE, INSERT, SELECT, UPDATE ON TABLES TO authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, USAGE ON SEQUENCES TO authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON ROUTINES TO authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT DELETE, INSERT, SELECT, UPDATE ON TABLES TO service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, USAGE ON SEQUENCES TO service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON ROUTINES TO service_role;

CREATE SEQUENCE public.activity_log_id_seq AS integer;

CREATE SEQUENCE public.cineclub_config_id_seq AS integer;

CREATE SEQUENCE public.friendships_id_seq AS integer;

CREATE SEQUENCE public.movies_cache_id_seq AS integer;

CREATE SEQUENCE public.user_blocks_id_seq AS integer;

CREATE SEQUENCE public.user_movies_id_seq AS integer;

CREATE FUNCTION public.are_friends (
  user1_uuid uuid,
  user2_uuid uuid
)
  RETURNS boolean
  LANGUAGE plpgsql
  SECURITY DEFINER
  AS $function$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM friendships
        WHERE ((requester_id = user1_uuid AND addressee_id = user2_uuid) OR
               (requester_id = user2_uuid AND addressee_id = user1_uuid))
        AND status = 'accepted'
    );
END;
$function$;

GRANT ALL ON FUNCTION public.are_friends(uuid, uuid) TO anon;

GRANT ALL ON FUNCTION public.are_friends(uuid, uuid) TO authenticated;

GRANT ALL ON FUNCTION public.are_friends(uuid, uuid) TO service_role;

CREATE FUNCTION public.check_display_name_exists (
  display_name_param text
)
  RETURNS boolean
  LANGUAGE sql
  SECURITY DEFINER
  AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users
    WHERE raw_user_meta_data->>'display_name' = display_name_param
  );
$function$;

GRANT ALL ON FUNCTION public.check_display_name_exists(text) TO anon;

GRANT ALL ON FUNCTION public.check_display_name_exists(text) TO authenticated;

GRANT ALL ON FUNCTION public.check_display_name_exists(text) TO service_role;

CREATE FUNCTION public.get_pending_requests (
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
  SECURITY DEFINER
  AS $function$
BEGIN
    RETURN QUERY
    SELECT
        f.requester_id,
        up.display_name,
        up.email,
        up.avatar_data,
        up.avatar_type,
        up.privacy_settings,
        f.created_at
    FROM friendships f
    JOIN user_profiles up ON f.requester_id = up.user_id
    WHERE f.addressee_id = user_uuid
    AND f.status = 'pending';
END;
$function$;

GRANT ALL ON FUNCTION public.get_pending_requests(uuid) TO anon;

GRANT ALL ON FUNCTION public.get_pending_requests(uuid) TO authenticated;

GRANT ALL ON FUNCTION public.get_pending_requests(uuid) TO service_role;

CREATE FUNCTION public.get_user_friends (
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
  SECURITY DEFINER
  AS $function$
BEGIN
    RETURN QUERY
    SELECT
        CASE
            WHEN f.requester_id = user_uuid THEN f.addressee_id
            ELSE f.requester_id
        END as friend_id,
        up.display_name,
        up.email,
        up.avatar_data,
        up.avatar_type,
        up.privacy_settings,
        f.created_at as friendship_date
    FROM friendships f
    JOIN user_profiles up ON (
        CASE
            WHEN f.requester_id = user_uuid THEN f.addressee_id
            ELSE f.requester_id
        END = up.user_id
    )
    WHERE (f.requester_id = user_uuid OR f.addressee_id = user_uuid)
    AND f.status = 'accepted';
END;
$function$;

GRANT ALL ON FUNCTION public.get_user_friends(uuid) TO anon;

GRANT ALL ON FUNCTION public.get_user_friends(uuid) TO authenticated;

GRANT ALL ON FUNCTION public.get_user_friends(uuid) TO service_role;

CREATE FUNCTION public.handle_new_user()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  AS $function$
BEGIN
    INSERT INTO public.user_profiles (user_id, email, display_name, created_at, updated_at)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.email),
        NOW(),
        NOW()
    );
    RETURN NEW;
END;
$function$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

GRANT ALL ON FUNCTION public.handle_new_user() TO anon;

GRANT ALL ON FUNCTION public.handle_new_user() TO authenticated;

GRANT ALL ON FUNCTION public.handle_new_user() TO service_role;

CREATE FUNCTION public.handle_updated_at()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $function$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$function$;

GRANT ALL ON FUNCTION public.handle_updated_at() TO anon;

GRANT ALL ON FUNCTION public.handle_updated_at() TO authenticated;

GRANT ALL ON FUNCTION public.handle_updated_at() TO service_role;

CREATE FUNCTION public.update_updated_at_column()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $function$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$function$;

GRANT ALL ON FUNCTION public.update_updated_at_column() TO anon;

GRANT ALL ON FUNCTION public.update_updated_at_column() TO authenticated;

GRANT ALL ON FUNCTION public.update_updated_at_column() TO service_role;

CREATE TABLE public.activity_log (
  id         integer                  DEFAULT nextval('public.activity_log_id_seq'::regclass) NOT NULL,
  user_id    uuid                     NOT NULL,
  action     text                     NOT NULL,
  movie_id   integer,
  details    jsonb                    DEFAULT '{}'::jsonb,
  created_at timestamp with time zone DEFAULT now()
);

ALTER SEQUENCE public.activity_log_id_seq OWNED BY public.activity_log.id;

GRANT ALL ON SEQUENCE public.activity_log_id_seq TO anon;

GRANT ALL ON SEQUENCE public.activity_log_id_seq TO authenticated;

GRANT ALL ON SEQUENCE public.activity_log_id_seq TO service_role;

ALTER TABLE public.activity_log
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.activity_log
  ADD CONSTRAINT activity_log_pkey PRIMARY KEY (id);

GRANT ALL ON public.activity_log TO anon;

GRANT ALL ON public.activity_log TO authenticated;

GRANT ALL ON public.activity_log TO service_role;

CREATE INDEX idx_activity_log_user_id ON public.activity_log (user_id);

CREATE POLICY activity_log_insert ON public.activity_log
  FOR INSERT
  WITH CHECK ((auth.uid() = user_id));

CREATE POLICY activity_log_select ON public.activity_log
  FOR SELECT
  USING ((auth.uid() = user_id));

CREATE TABLE public.cineclub_config (
  id          integer                  DEFAULT nextval('public.cineclub_config_id_seq'::regclass) NOT NULL,
  invite_code text                     NOT NULL,
  created_at  timestamp with time zone DEFAULT now(),
  updated_at  timestamp with time zone DEFAULT now()
);

ALTER SEQUENCE public.cineclub_config_id_seq OWNED BY public.cineclub_config.id;

GRANT ALL ON SEQUENCE public.cineclub_config_id_seq TO anon;

GRANT ALL ON SEQUENCE public.cineclub_config_id_seq TO authenticated;

GRANT ALL ON SEQUENCE public.cineclub_config_id_seq TO service_role;

ALTER TABLE public.cineclub_config
  ADD CONSTRAINT cineclub_config_pkey PRIMARY KEY (id);

GRANT ALL ON public.cineclub_config TO anon;

GRANT ALL ON public.cineclub_config TO authenticated;

GRANT ALL ON public.cineclub_config TO service_role;

CREATE TABLE public.cineclub_film_ratings (
  id          uuid                     DEFAULT gen_random_uuid() NOT NULL,
  tmdb_id     integer                  NOT NULL,
  title       text                     NOT NULL,
  poster_path text,
  user_id     uuid                     NOT NULL,
  rating      real                     NOT NULL,
  rated_at    timestamp with time zone DEFAULT now(),
  review      text
);

ALTER TABLE public.cineclub_film_ratings
  ADD CONSTRAINT cineclub_film_ratings_pkey PRIMARY KEY (id);

ALTER TABLE public.cineclub_film_ratings
  ADD CONSTRAINT cineclub_film_ratings_rating_check CHECK (rating >= 1::double precision AND rating <= 10::double precision);

ALTER TABLE public.cineclub_film_ratings
  ADD CONSTRAINT cineclub_film_ratings_tmdb_id_user_id_key UNIQUE (tmdb_id, user_id);

ALTER TABLE public.cineclub_film_ratings
  ADD CONSTRAINT cineclub_film_ratings_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

GRANT ALL ON public.cineclub_film_ratings TO anon;

GRANT ALL ON public.cineclub_film_ratings TO authenticated;

GRANT ALL ON public.cineclub_film_ratings TO service_role;

CREATE TABLE public.cineclub_proposals (
  id          uuid                     DEFAULT gen_random_uuid() NOT NULL,
  tmdb_id     integer                  NOT NULL,
  title       text                     NOT NULL,
  poster_path text,
  proposed_by uuid,
  proposed_at timestamp with time zone DEFAULT now()
);

ALTER TABLE public.cineclub_proposals
  ADD CONSTRAINT cineclub_proposals_pkey PRIMARY KEY (id);

ALTER TABLE public.cineclub_proposals
  ADD CONSTRAINT cineclub_proposals_proposed_by_fkey FOREIGN KEY (proposed_by) REFERENCES auth.users(id) ON DELETE SET NULL;

GRANT ALL ON public.cineclub_proposals TO anon;

GRANT ALL ON public.cineclub_proposals TO authenticated;

GRANT ALL ON public.cineclub_proposals TO service_role;

CREATE UNIQUE INDEX cineclub_proposals_tmdb_id_idx ON public.cineclub_proposals (tmdb_id);

CREATE TABLE public.cineclub_votes (
  id          uuid                     DEFAULT gen_random_uuid() NOT NULL,
  proposal_id uuid                     NOT NULL,
  user_id     uuid                     NOT NULL,
  vote_type   text                     NOT NULL,
  voted_at    timestamp with time zone DEFAULT now()
);

ALTER TABLE public.cineclub_votes
  ADD CONSTRAINT cineclub_votes_pkey PRIMARY KEY (id);

ALTER TABLE public.cineclub_votes
  ADD CONSTRAINT cineclub_votes_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.cineclub_proposals(id) ON DELETE CASCADE;

ALTER TABLE public.cineclub_votes
  ADD CONSTRAINT cineclub_votes_proposal_id_user_id_key UNIQUE (proposal_id, user_id);

ALTER TABLE public.cineclub_votes
  ADD CONSTRAINT cineclub_votes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.cineclub_votes
  ADD CONSTRAINT cineclub_votes_vote_type_check CHECK (vote_type = ANY (ARRAY['like'::text, 'dislike'::text, 'neutral'::text]));

GRANT ALL ON public.cineclub_votes TO anon;

GRANT ALL ON public.cineclub_votes TO authenticated;

GRANT ALL ON public.cineclub_votes TO service_role;

CREATE TABLE public.cineclub_watched_films (
  id          uuid                     DEFAULT gen_random_uuid() NOT NULL,
  tmdb_id     integer                  NOT NULL,
  title       text                     NOT NULL,
  poster_path text,
  watch_date  date                     DEFAULT CURRENT_DATE NOT NULL,
  added_by    uuid,
  created_at  timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE public.cineclub_watched_films
  ADD CONSTRAINT cineclub_watched_films_added_by_fkey FOREIGN KEY (added_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.cineclub_watched_films
  ADD CONSTRAINT cineclub_watched_films_pkey PRIMARY KEY (id);

ALTER TABLE public.cineclub_watched_films
  ADD CONSTRAINT cineclub_watched_films_tmdb_id_key UNIQUE (tmdb_id);

GRANT ALL ON public.cineclub_watched_films TO anon;

GRANT ALL ON public.cineclub_watched_films TO authenticated;

GRANT ALL ON public.cineclub_watched_films TO service_role;

CREATE TABLE public.friendships (
  id           integer                  DEFAULT nextval('public.friendships_id_seq'::regclass) NOT NULL,
  requester_id uuid,
  addressee_id uuid,
  status       text                     DEFAULT 'pending'::text NOT NULL,
  created_at   timestamp with time zone DEFAULT now(),
  updated_at   timestamp with time zone DEFAULT now()
);

ALTER SEQUENCE public.friendships_id_seq OWNED BY public.friendships.id;

GRANT ALL ON SEQUENCE public.friendships_id_seq TO anon;

GRANT ALL ON SEQUENCE public.friendships_id_seq TO authenticated;

GRANT ALL ON SEQUENCE public.friendships_id_seq TO service_role;

ALTER TABLE public.friendships
  ADD CONSTRAINT friendships_addressee_id_fkey FOREIGN KEY (addressee_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.friendships
  ADD CONSTRAINT friendships_pkey PRIMARY KEY (id);

ALTER TABLE public.friendships
  ADD CONSTRAINT friendships_requester_id_addressee_id_key UNIQUE (requester_id, addressee_id);

ALTER TABLE public.friendships
  ADD CONSTRAINT friendships_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.friendships
  ADD CONSTRAINT friendships_status_check CHECK (status = ANY (ARRAY['pending'::text, 'accepted'::text, 'rejected'::text, 'blocked'::text]));

GRANT ALL ON public.friendships TO anon;

GRANT ALL ON public.friendships TO authenticated;

GRANT ALL ON public.friendships TO service_role;

CREATE INDEX idx_friendships_requester ON public.friendships (requester_id);

CREATE INDEX idx_friendships_status ON public.friendships (status);

CREATE INDEX idx_friendships_addressee ON public.friendships (addressee_id);

CREATE TRIGGER update_friendships_updated_at
  BEFORE UPDATE ON public.friendships
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Users can create friendship requests" ON public.friendships
  FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can delete their own friendships" ON public.friendships
  FOR DELETE
  USING (((auth.uid() = requester_id) OR (auth.uid() = addressee_id)));

CREATE POLICY "Users can update their own friendships" ON public.friendships
  FOR UPDATE
  USING ((auth.uid() = addressee_id));

CREATE POLICY "Users can view their own friendships" ON public.friendships
  FOR SELECT
  USING (((auth.uid() = requester_id) OR (auth.uid() = addressee_id)));

CREATE TABLE public.movies_cache (
  id             integer                  DEFAULT nextval('public.movies_cache_id_seq'::regclass) NOT NULL,
  tmdb_id        integer                  NOT NULL,
  title          text                     NOT NULL,
  original_title text,
  overview       text,
  release_date   text,
  runtime        integer,
  rating         real,
  vote_count     integer,
  popularity     real,
  poster_path    text,
  backdrop_path  text,
  genres         jsonb                    DEFAULT '[]'::jsonb,
  director       text,
  movie_cast     jsonb                    DEFAULT '[]'::jsonb,
  trailer_key    text,
  imdb_id        text,
  created_at     timestamp with time zone DEFAULT now(),
  updated_at     timestamp with time zone DEFAULT now()
);

ALTER SEQUENCE public.movies_cache_id_seq OWNED BY public.movies_cache.id;

GRANT ALL ON SEQUENCE public.movies_cache_id_seq TO anon;

GRANT ALL ON SEQUENCE public.movies_cache_id_seq TO authenticated;

GRANT ALL ON SEQUENCE public.movies_cache_id_seq TO service_role;

ALTER TABLE public.movies_cache
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.movies_cache
  ADD CONSTRAINT movies_cache_pkey PRIMARY KEY (id);

ALTER TABLE public.movies_cache
  ADD CONSTRAINT movies_cache_tmdb_id_key UNIQUE (tmdb_id);

GRANT ALL ON public.movies_cache TO anon;

GRANT ALL ON public.movies_cache TO authenticated;

GRANT ALL ON public.movies_cache TO service_role;

CREATE INDEX idx_movies_cache_tmdb_id ON public.movies_cache (tmdb_id);

CREATE TRIGGER update_movies_cache_updated_at
  BEFORE UPDATE ON public.movies_cache
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY movies_cache_read ON public.movies_cache
  FOR SELECT
  USING (true);

CREATE POLICY movies_cache_update ON public.movies_cache
  FOR UPDATE
  USING (true);

CREATE POLICY movies_cache_write ON public.movies_cache
  FOR INSERT
  WITH CHECK (true);

CREATE TABLE public.user_blocks (
  id         integer                  DEFAULT nextval('public.user_blocks_id_seq'::regclass) NOT NULL,
  blocker_id uuid,
  blocked_id uuid,
  created_at timestamp with time zone DEFAULT now()
);

ALTER SEQUENCE public.user_blocks_id_seq OWNED BY public.user_blocks.id;

GRANT ALL ON SEQUENCE public.user_blocks_id_seq TO anon;

GRANT ALL ON SEQUENCE public.user_blocks_id_seq TO authenticated;

GRANT ALL ON SEQUENCE public.user_blocks_id_seq TO service_role;

ALTER TABLE public.user_blocks
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.user_blocks
  ADD CONSTRAINT user_blocks_blocked_id_fkey FOREIGN KEY (blocked_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.user_blocks
  ADD CONSTRAINT user_blocks_blocker_id_blocked_id_key UNIQUE (blocker_id, blocked_id);

ALTER TABLE public.user_blocks
  ADD CONSTRAINT user_blocks_blocker_id_fkey FOREIGN KEY (blocker_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.user_blocks
  ADD CONSTRAINT user_blocks_pkey PRIMARY KEY (id);

GRANT ALL ON public.user_blocks TO anon;

GRANT ALL ON public.user_blocks TO authenticated;

GRANT ALL ON public.user_blocks TO service_role;

CREATE INDEX idx_user_blocks_blocked ON public.user_blocks (blocked_id);

CREATE INDEX idx_user_blocks_blocker ON public.user_blocks (blocker_id);

CREATE POLICY "Users can create blocks" ON public.user_blocks
  FOR INSERT
  WITH CHECK (((auth.uid() = blocker_id) AND (blocker_id <> blocked_id)));

CREATE POLICY "Users can delete their own blocks" ON public.user_blocks
  FOR DELETE
  USING ((auth.uid() = blocker_id));

CREATE POLICY "Users can view their own blocks" ON public.user_blocks
  FOR SELECT
  USING ((auth.uid() = blocker_id));

CREATE TABLE public.user_movies (
  id         integer                  DEFAULT nextval('public.user_movies_id_seq'::regclass) NOT NULL,
  user_id    uuid                     NOT NULL,
  movie_id   integer                  NOT NULL,
  status     text                     NOT NULL,
  date_added timestamp with time zone DEFAULT now(),
  watch_date timestamp with time zone,
  platform   text,
  notes      text,
  rating     real,
  review     text
);

ALTER SEQUENCE public.user_movies_id_seq OWNED BY public.user_movies.id;

GRANT ALL ON SEQUENCE public.user_movies_id_seq TO anon;

GRANT ALL ON SEQUENCE public.user_movies_id_seq TO authenticated;

GRANT ALL ON SEQUENCE public.user_movies_id_seq TO service_role;

ALTER TABLE public.user_movies
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.user_movies
  ADD CONSTRAINT fk_user_movies_movie_id FOREIGN KEY (movie_id) REFERENCES public.movies_cache(tmdb_id);

ALTER TABLE public.user_movies
  ADD CONSTRAINT user_movies_pkey PRIMARY KEY (id);

ALTER TABLE public.user_movies
  ADD CONSTRAINT user_movies_rating_check CHECK (rating >= 0::double precision AND rating <= 10::double precision);

ALTER TABLE public.user_movies
  ADD CONSTRAINT user_movies_status_check CHECK (status = ANY (ARRAY['watched'::text, 'watchlist'::text, 'favorite'::text]));

ALTER TABLE public.user_movies
  ADD CONSTRAINT user_movies_user_id_movie_id_status_key UNIQUE (user_id, movie_id, status);

GRANT ALL ON public.user_movies TO anon;

GRANT ALL ON public.user_movies TO authenticated;

GRANT ALL ON public.user_movies TO service_role;

CREATE INDEX idx_user_movies_user_status ON public.user_movies (user_id, status);

CREATE INDEX idx_user_movies_movie_id ON public.user_movies (movie_id);

CREATE POLICY user_movies_delete ON public.user_movies
  FOR DELETE
  USING ((auth.uid() = user_id));

CREATE POLICY user_movies_insert ON public.user_movies
  FOR INSERT
  WITH CHECK ((auth.uid() = user_id));

CREATE POLICY user_movies_select ON public.user_movies
  FOR SELECT
  USING ((auth.uid() = user_id));

CREATE POLICY user_movies_update ON public.user_movies
  FOR UPDATE
  USING ((auth.uid() = user_id));

CREATE TABLE public.user_profiles (
  id                 uuid                     DEFAULT gen_random_uuid() NOT NULL,
  user_id            uuid                     NOT NULL,
  display_name       text,
  email              text,
  avatar_url         text,
  avatar_data        text,
  avatar_type        text                     DEFAULT 'base64'::text,
  privacy_settings   jsonb                    DEFAULT '{}'::jsonb,
  created_at         timestamp with time zone DEFAULT now(),
  updated_at         timestamp with time zone DEFAULT now(),
  is_cineclub_member boolean                  DEFAULT false NOT NULL
);

ALTER TABLE public.user_profiles
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.user_profiles
  ADD CONSTRAINT user_profiles_pkey PRIMARY KEY (id);

ALTER TABLE public.user_profiles
  ADD CONSTRAINT user_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.user_profiles
  ADD CONSTRAINT user_profiles_user_id_key UNIQUE (user_id);

GRANT ALL ON public.user_profiles TO anon;

GRANT ALL ON public.user_profiles TO authenticated;

GRANT ALL ON public.user_profiles TO service_role;

CREATE TRIGGER handle_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE POLICY "Users can insert their own profile" ON public.user_profiles
  FOR INSERT
  WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Users can update their own profile" ON public.user_profiles
  FOR UPDATE
  USING ((auth.uid() = user_id));

CREATE POLICY "Users can view other profiles for friendships" ON public.user_profiles
  FOR SELECT
  USING (true);

CREATE POLICY "Users can view their own profile" ON public.user_profiles
  FOR SELECT
  USING ((auth.uid() = user_id));
