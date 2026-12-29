DROP FUNCTION IF EXISTS public.get_user_friends(uuid);

CREATE FUNCTION public.get_user_friends(
  user_uuid uuid
)
RETURNS TABLE (
  friendship_id          integer,
  friend_id               uuid,
  friend_display_name     text,
  friend_email            text,
  friend_avatar_data      text,
  friend_avatar_type      text,
  friend_privacy_settings jsonb,
  friendship_date         timestamp with time zone,
  watchlist_count         bigint,
  watched_count           bigint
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
    friendship.id,
    CASE
      WHEN friendship.requester_id = user_uuid THEN friendship.addressee_id
      ELSE friendship.requester_id
    END,
    profile.display_name,
    profile.email,
    profile.avatar_data,
    profile.avatar_type,
    profile.privacy_settings,
    friendship.created_at,
    count(user_movie.id) FILTER (WHERE user_movie.status = 'watchlist'),
    count(user_movie.id) FILTER (WHERE user_movie.status = 'watched')
  FROM public.friendships AS friendship
  JOIN public.user_profiles AS profile
    ON profile.user_id = CASE
      WHEN friendship.requester_id = user_uuid THEN friendship.addressee_id
      ELSE friendship.requester_id
    END
  LEFT JOIN public.user_movies AS user_movie
    ON user_movie.user_id = profile.user_id
   AND user_movie.status IN ('watchlist', 'watched')
   AND COALESCE(
     (profile.privacy_settings->>'public_lists')::boolean,
     true
   )
  WHERE (
    friendship.requester_id = user_uuid
    OR friendship.addressee_id = user_uuid
  )
  AND friendship.status = 'accepted'
  GROUP BY
    friendship.id,
    profile.user_id,
    profile.display_name,
    profile.email,
    profile.avatar_data,
    profile.avatar_type,
    profile.privacy_settings,
    friendship.created_at
  ORDER BY lower(profile.display_name), friendship.created_at;
END;
$$;

REVOKE ALL ON FUNCTION public.get_user_friends(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_user_friends(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_user_friends(uuid) TO authenticated;

