CREATE FUNCTION private.add_cineclub_like_to_watchlist()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  film public.cineclub_proposals;
BEGIN
  SELECT * INTO film FROM public.cineclub_proposals
  WHERE club_id = NEW.club_id AND id = NEW.proposal_id;

  IF NOT FOUND OR EXISTS (
    SELECT 1 FROM public.user_movies
    WHERE user_id = NEW.user_id AND movie_id = film.tmdb_id AND status IN ('watched', 'watchlist')
  ) THEN
    RETURN NEW;
  END IF;

  -- Existing clients can like older proposals without populating metadata.
  -- Only the trusted movie-cache service can populate the shared cache.
  IF NOT EXISTS (SELECT 1 FROM public.movies_cache WHERE tmdb_id = film.tmdb_id) THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.user_movies (user_id, movie_id, status)
  VALUES (NEW.user_id, film.tmdb_id, 'watchlist')
  ON CONFLICT (user_id, movie_id, status) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.add_cineclub_like_to_watchlist() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER cineclub_like_adds_to_watchlist
AFTER INSERT OR UPDATE OF vote_type ON public.cineclub_votes
FOR EACH ROW WHEN (NEW.vote_type = 'like')
EXECUTE FUNCTION private.add_cineclub_like_to_watchlist();
