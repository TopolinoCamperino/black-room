-- Nuovo CineClub multi-club. L'utente ha richiesto di eliminare il club
-- precedente e ripartire da zero: vengono azzerati soltanto i dati CineClub.
DELETE FROM public.cineclub_votes;
DELETE FROM public.cineclub_film_ratings;
DELETE FROM public.cineclub_watched_films;
DELETE FROM public.cineclub_proposals;
DELETE FROM public.cineclub_config;
UPDATE public.user_profiles SET is_cineclub_member = false WHERE is_cineclub_member;

CREATE TABLE public.cineclubs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  invite_code text NOT NULL DEFAULT upper(encode(extensions.gen_random_bytes(10), 'hex')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX cineclubs_invite_code_unique ON public.cineclubs (upper(invite_code));

CREATE TABLE public.cineclub_members (
  club_id uuid NOT NULL REFERENCES public.cineclubs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (club_id, user_id)
);
CREATE INDEX cineclub_members_user_id_idx ON public.cineclub_members(user_id, club_id);

ALTER TABLE public.cineclub_proposals ADD COLUMN club_id uuid NOT NULL REFERENCES public.cineclubs(id) ON DELETE CASCADE;
ALTER TABLE public.cineclub_watched_films ADD COLUMN club_id uuid NOT NULL REFERENCES public.cineclubs(id) ON DELETE CASCADE;
ALTER TABLE public.cineclub_film_ratings ADD COLUMN club_id uuid NOT NULL REFERENCES public.cineclubs(id) ON DELETE CASCADE;
ALTER TABLE public.cineclub_votes ADD COLUMN club_id uuid NOT NULL REFERENCES public.cineclubs(id) ON DELETE CASCADE;

DROP INDEX public.cineclub_proposals_tmdb_id_idx;
ALTER TABLE public.cineclub_proposals ADD CONSTRAINT cineclub_proposals_club_movie_key UNIQUE (club_id, tmdb_id);
ALTER TABLE public.cineclub_proposals ADD CONSTRAINT cineclub_proposals_club_id_key UNIQUE (club_id, id);
ALTER TABLE public.cineclub_watched_films DROP CONSTRAINT cineclub_watched_films_tmdb_id_key;
ALTER TABLE public.cineclub_watched_films ADD CONSTRAINT cineclub_watched_films_club_movie_key UNIQUE (club_id, tmdb_id);
ALTER TABLE public.cineclub_film_ratings DROP CONSTRAINT cineclub_film_ratings_tmdb_id_user_id_key;
ALTER TABLE public.cineclub_film_ratings ADD CONSTRAINT cineclub_film_ratings_club_user_movie_key UNIQUE (club_id, user_id, tmdb_id);
ALTER TABLE public.cineclub_votes DROP CONSTRAINT cineclub_votes_proposal_id_user_id_key;
ALTER TABLE public.cineclub_votes DROP CONSTRAINT cineclub_votes_proposal_id_fkey;
ALTER TABLE public.cineclub_votes ADD CONSTRAINT cineclub_votes_club_proposal_fkey FOREIGN KEY (club_id, proposal_id) REFERENCES public.cineclub_proposals(club_id, id) ON DELETE CASCADE;
ALTER TABLE public.cineclub_votes ADD CONSTRAINT cineclub_votes_club_proposal_user_key UNIQUE (club_id, proposal_id, user_id);

CREATE FUNCTION public.is_cineclub_member(club_id_param uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.cineclub_members AS member
    WHERE member.club_id = club_id_param AND member.user_id = auth.uid()
  );
$$;
CREATE OR REPLACE FUNCTION public.is_cineclub_member()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.cineclub_members WHERE user_id = auth.uid()
  );
$$;

ALTER TABLE public.cineclubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cineclub_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cineclubs, public.cineclub_members FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.cineclubs, public.cineclub_members TO authenticated;
GRANT ALL ON public.cineclubs, public.cineclub_members TO service_role;
CREATE POLICY cineclubs_read_members ON public.cineclubs FOR SELECT TO authenticated
  USING (public.is_cineclub_member(id));
CREATE POLICY cineclub_members_read_members ON public.cineclub_members FOR SELECT TO authenticated
  USING (public.is_cineclub_member(club_id));

-- Elimina tutte le vecchie policy globali, che altrimenti si sommerebbero
-- con OR a quelle per club e renderebbero inefficace l'isolamento.
DO $$
DECLARE policy_row record;
BEGIN
  FOR policy_row IN SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN (
      'cineclub_proposals', 'cineclub_watched_films', 'cineclub_votes', 'cineclub_film_ratings'
    )
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', policy_row.policyname, policy_row.tablename);
  END LOOP;
END;
$$;

CREATE POLICY proposals_read_members ON public.cineclub_proposals FOR SELECT TO authenticated USING (public.is_cineclub_member(club_id));
CREATE POLICY proposals_insert_members ON public.cineclub_proposals FOR INSERT TO authenticated WITH CHECK (public.is_cineclub_member(club_id) AND proposed_by = auth.uid());
CREATE POLICY proposals_update_members ON public.cineclub_proposals FOR UPDATE TO authenticated USING (public.is_cineclub_member(club_id)) WITH CHECK (public.is_cineclub_member(club_id));
CREATE POLICY proposals_delete_members ON public.cineclub_proposals FOR DELETE TO authenticated USING (public.is_cineclub_member(club_id));
CREATE POLICY watched_read_members ON public.cineclub_watched_films FOR SELECT TO authenticated USING (public.is_cineclub_member(club_id));
CREATE POLICY watched_insert_members ON public.cineclub_watched_films FOR INSERT TO authenticated WITH CHECK (public.is_cineclub_member(club_id) AND added_by = auth.uid());
CREATE POLICY watched_update_members ON public.cineclub_watched_films FOR UPDATE TO authenticated USING (public.is_cineclub_member(club_id)) WITH CHECK (public.is_cineclub_member(club_id));
CREATE POLICY watched_delete_members ON public.cineclub_watched_films FOR DELETE TO authenticated USING (public.is_cineclub_member(club_id));
CREATE POLICY ratings_read_members ON public.cineclub_film_ratings FOR SELECT TO authenticated USING (public.is_cineclub_member(club_id));
CREATE POLICY ratings_insert_own ON public.cineclub_film_ratings FOR INSERT TO authenticated WITH CHECK (public.is_cineclub_member(club_id) AND user_id = auth.uid());
CREATE POLICY ratings_update_own ON public.cineclub_film_ratings FOR UPDATE TO authenticated USING (public.is_cineclub_member(club_id) AND user_id = auth.uid()) WITH CHECK (public.is_cineclub_member(club_id) AND user_id = auth.uid());
CREATE POLICY ratings_delete_own ON public.cineclub_film_ratings FOR DELETE TO authenticated USING (public.is_cineclub_member(club_id) AND user_id = auth.uid());
CREATE POLICY votes_read_members ON public.cineclub_votes FOR SELECT TO authenticated USING (public.is_cineclub_member(club_id));
CREATE POLICY votes_insert_own ON public.cineclub_votes FOR INSERT TO authenticated WITH CHECK (public.is_cineclub_member(club_id) AND user_id = auth.uid());
CREATE POLICY votes_update_own ON public.cineclub_votes FOR UPDATE TO authenticated USING (public.is_cineclub_member(club_id) AND user_id = auth.uid()) WITH CHECK (public.is_cineclub_member(club_id) AND user_id = auth.uid());
CREATE POLICY votes_delete_own ON public.cineclub_votes FOR DELETE TO authenticated USING (public.is_cineclub_member(club_id) AND user_id = auth.uid());

CREATE FUNCTION public.keep_cineclub_scope()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.club_id IS DISTINCT FROM OLD.club_id THEN
    RAISE EXCEPTION 'Non e possibile spostare dati tra club' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER proposals_keep_club BEFORE UPDATE ON public.cineclub_proposals FOR EACH ROW EXECUTE FUNCTION public.keep_cineclub_scope();
CREATE TRIGGER watched_keep_club BEFORE UPDATE ON public.cineclub_watched_films FOR EACH ROW EXECUTE FUNCTION public.keep_cineclub_scope();
CREATE TRIGGER ratings_keep_club BEFORE UPDATE ON public.cineclub_film_ratings FOR EACH ROW EXECUTE FUNCTION public.keep_cineclub_scope();
CREATE TRIGGER votes_keep_club BEFORE UPDATE ON public.cineclub_votes FOR EACH ROW EXECUTE FUNCTION public.keep_cineclub_scope();

CREATE FUNCTION public.sync_cineclub_membership_flag()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE affected_user uuid := COALESCE(NEW.user_id, OLD.user_id);
BEGIN
  UPDATE public.user_profiles SET is_cineclub_member = EXISTS (
    SELECT 1 FROM public.cineclub_members WHERE user_id = affected_user
  ) WHERE user_id = affected_user;
  RETURN NULL;
END;
$$;
CREATE TRIGGER membership_flag AFTER INSERT OR DELETE ON public.cineclub_members FOR EACH ROW EXECUTE FUNCTION public.sync_cineclub_membership_flag();

CREATE FUNCTION public.get_my_cineclubs()
RETURNS TABLE (id uuid, name text, invite_code text, created_by uuid, role text, joined_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT club.id, club.name, club.invite_code, club.created_by, member.role, member.joined_at
  FROM public.cineclubs AS club JOIN public.cineclub_members AS member ON member.club_id = club.id
  WHERE member.user_id = auth.uid() ORDER BY member.joined_at, club.id;
$$;

CREATE FUNCTION public.create_cineclub(name_param text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE current_user_id uuid := auth.uid(); created_club public.cineclubs; membership public.cineclub_members;
BEGIN
  IF current_user_id IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  IF name_param IS NULL OR char_length(btrim(name_param)) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'Il nome deve contenere da 2 a 80 caratteri' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.cineclubs (name, created_by) VALUES (btrim(name_param), current_user_id) RETURNING * INTO created_club;
  INSERT INTO public.cineclub_members (club_id, user_id, role) VALUES (created_club.id, current_user_id, 'admin') RETURNING * INTO membership;
  RETURN jsonb_build_object('id', created_club.id, 'name', created_club.name, 'invite_code', created_club.invite_code,
    'created_by', current_user_id, 'role', membership.role, 'joined_at', membership.joined_at);
END;
$$;

CREATE FUNCTION public.join_cineclub(code_param text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE current_user_id uuid := auth.uid(); selected_club public.cineclubs; membership public.cineclub_members;
BEGIN
  IF current_user_id IS NULL THEN RAISE EXCEPTION 'Autenticazione richiesta' USING ERRCODE = '42501'; END IF;
  IF code_param IS NULL OR char_length(btrim(code_param)) NOT BETWEEN 1 AND 128 THEN
    RAISE EXCEPTION 'Codice non valido' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO selected_club FROM public.cineclubs WHERE upper(invite_code) = upper(btrim(code_param));
  IF NOT FOUND THEN RAISE EXCEPTION 'Codice non valido' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.cineclub_members (club_id, user_id) VALUES (selected_club.id, current_user_id) ON CONFLICT DO NOTHING;
  SELECT * INTO membership FROM public.cineclub_members WHERE club_id = selected_club.id AND user_id = current_user_id;
  RETURN jsonb_build_object('id', selected_club.id, 'name', selected_club.name, 'invite_code', selected_club.invite_code,
    'created_by', selected_club.created_by, 'role', membership.role, 'joined_at', membership.joined_at);
END;
$$;

DROP FUNCTION public.get_cineclub_members();
CREATE FUNCTION public.get_cineclub_members(club_id_param uuid)
RETURNS TABLE (user_id uuid, display_name text, avatar_url text, avatar_data text, avatar_type text, role text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_cineclub_member(club_id_param) THEN
    RAISE EXCEPTION 'Accesso riservato ai membri CineClub' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT profile.user_id, profile.display_name, profile.avatar_url, profile.avatar_data, profile.avatar_type, membership.role
  FROM public.cineclub_members AS membership JOIN public.user_profiles AS profile ON profile.user_id = membership.user_id
  WHERE membership.club_id = club_id_param ORDER BY profile.display_name NULLS LAST;
END;
$$;

REVOKE ALL ON FUNCTION public.is_cineclub_member(uuid), public.is_cineclub_member(),
  public.get_my_cineclubs(), public.create_cineclub(text), public.join_cineclub(text),
  public.get_cineclub_members(uuid), public.keep_cineclub_scope(), public.sync_cineclub_membership_flag()
  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.keep_cineclub_scope(), public.sync_cineclub_membership_flag() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.is_cineclub_member(uuid), public.is_cineclub_member(),
  public.get_my_cineclubs(), public.create_cineclub(text), public.join_cineclub(text), public.get_cineclub_members(uuid)
  TO authenticated, service_role;
