-- cineclub_proposals: one row per film proposed to the club
CREATE TABLE IF NOT EXISTS public.cineclub_proposals (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    tmdb_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    poster_path TEXT,
    proposed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    proposed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Prevent duplicate proposals for the same film
CREATE UNIQUE INDEX IF NOT EXISTS cineclub_proposals_tmdb_id_idx
    ON public.cineclub_proposals (tmdb_id);

-- cineclub_votes: one row per (user, proposal) pair
CREATE TABLE IF NOT EXISTS public.cineclub_votes (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    proposal_id UUID REFERENCES public.cineclub_proposals(id) ON DELETE CASCADE NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    vote_type TEXT NOT NULL CHECK (vote_type IN ('like', 'dislike', 'neutral')),
    voted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (proposal_id, user_id)
);

-- Disable RLS on both tables — all access goes through server-side service role client
ALTER TABLE public.cineclub_proposals DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.cineclub_votes DISABLE ROW LEVEL SECURITY;
