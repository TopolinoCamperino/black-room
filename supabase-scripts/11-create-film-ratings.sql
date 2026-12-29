-- =============================================================================
-- CineClub: Valutazioni film visti dal club
-- =============================================================================
-- Ogni membro può assegnare un voto (1-10) a un film già guardato insieme.
-- La tabella è indipendente da cineclub_sessions: si usa il tmdb_id come chiave.
-- La dashboard mostra la media dei voti per i Top 10 film.
-- =============================================================================
-- Eseguire questo script nel SQL Editor del dashboard Supabase.
-- =============================================================================

-- cineclub_film_ratings: un voto per (utente, film) — upsert on conflict
CREATE TABLE IF NOT EXISTS public.cineclub_film_ratings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    tmdb_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    poster_path TEXT,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    rating SMALLINT NOT NULL CHECK (rating >= 1 AND rating <= 10),
    rated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (tmdb_id, user_id)
);

-- Disable RLS — all access goes through server-side service role client
ALTER TABLE public.cineclub_film_ratings DISABLE ROW LEVEL SECURITY;
