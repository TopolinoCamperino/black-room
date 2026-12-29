-- Accept an existing nickname without changing the RPC or friendship lifecycle.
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
  normalized_identifier text := lower(btrim(addressee_email));
  existing_friendship public.friendships%ROWTYPE;
BEGIN
  IF caller_id IS NULL THEN
    RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501';
  END IF;

  IF addressee_email IS NULL OR btrim(addressee_email) = '' THEN
    RAISE EXCEPTION 'Nickname o email richiesti' USING ERRCODE = '22023';
  END IF;

  -- Preserve email precedence, including names that happen to contain @.
  -- STRICT rejects ambiguous stored identities rather than picking a row.
  BEGIN
    SELECT profile.user_id
    INTO STRICT target_id
    FROM public.user_profiles AS profile
    WHERE lower(btrim(profile.email)) = normalized_identifier;
  EXCEPTION WHEN no_data_found THEN
    target_id := NULL;
  END;

  IF target_id IS NULL THEN
    BEGIN
      SELECT profile.user_id
      INTO STRICT target_id
      FROM public.user_profiles AS profile
      WHERE lower(btrim(profile.display_name)) = normalized_identifier;
    EXCEPTION
      WHEN no_data_found THEN target_id := NULL;
      WHEN too_many_rows THEN
        RAISE EXCEPTION 'Nickname non univoco: usa l’email' USING ERRCODE = 'P0003';
    END;
  END IF;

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

REVOKE ALL ON FUNCTION public.send_friend_request(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_friend_request(text) TO authenticated;
