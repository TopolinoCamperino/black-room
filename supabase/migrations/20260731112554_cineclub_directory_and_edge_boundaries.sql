CREATE FUNCTION public.get_cineclub_members()
RETURNS TABLE (
  user_id uuid,
  display_name text,
  avatar_url text,
  avatar_data text,
  avatar_type text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_cineclub_member() THEN
    RAISE EXCEPTION 'Accesso riservato ai membri CineClub'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    profile.user_id,
    profile.display_name,
    profile.avatar_url,
    profile.avatar_data,
    profile.avatar_type
  FROM public.user_profiles AS profile
  WHERE profile.is_cineclub_member
  ORDER BY profile.display_name NULLS LAST;
END;
$$;

REVOKE ALL ON FUNCTION public.get_cineclub_members()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_cineclub_members()
  TO authenticated;

-- Proposte e film visti sono risorse condivise del club: ogni membro puo
-- correggerli o rimuoverli. Insert e letture restano comunque vincolati alla
-- membership, mentre voti e recensioni rimangono sempre personali.
DROP POLICY IF EXISTS cineclub_proposals_update_own
  ON public.cineclub_proposals;
DROP POLICY IF EXISTS cineclub_proposals_delete_own
  ON public.cineclub_proposals;

CREATE POLICY cineclub_proposals_update_member
  ON public.cineclub_proposals
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_cineclub_member()))
  WITH CHECK ((SELECT public.is_cineclub_member()));

CREATE POLICY cineclub_proposals_delete_member
  ON public.cineclub_proposals
  FOR DELETE TO authenticated
  USING ((SELECT public.is_cineclub_member()));

DROP POLICY IF EXISTS cineclub_watched_update_own
  ON public.cineclub_watched_films;
DROP POLICY IF EXISTS cineclub_watched_delete_own
  ON public.cineclub_watched_films;

CREATE POLICY cineclub_watched_update_member
  ON public.cineclub_watched_films
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_cineclub_member()))
  WITH CHECK ((SELECT public.is_cineclub_member()));

CREATE POLICY cineclub_watched_delete_member
  ON public.cineclub_watched_films
  FOR DELETE TO authenticated
  USING ((SELECT public.is_cineclub_member()));
