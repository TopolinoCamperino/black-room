-- =============================================================================
-- CineClub: Schema per la gestione dei membri del club cinematografico
-- =============================================================================
-- Eseguire questo script nel SQL Editor del dashboard Supabase.
-- Per cambiare il codice invito, aggiornare la riga nella tabella cineclub_config
-- direttamente dal Table Editor del dashboard Supabase.
-- =============================================================================

-- Aggiunge la colonna is_cineclub_member alla tabella user_profiles
-- Indica se l'utente è un membro attivo del CineClub
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS is_cineclub_member BOOLEAN NOT NULL DEFAULT false;

-- Crea la tabella cineclub_config per memorizzare il codice invito condiviso
-- Questa tabella è accessibile solo tramite la service role key lato server,
-- non è mai esposta direttamente al frontend
CREATE TABLE IF NOT EXISTS cineclub_config (
    id SERIAL PRIMARY KEY,
    invite_code TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Nota sulle policy RLS per user_profiles:
-- La policy esistente "Users can view other profiles for friendships" (USING true)
-- copre già la lettura di is_cineclub_member da parte di altri utenti autenticati.
-- Non sono necessarie policy aggiuntive per questa colonna.

-- Inserisce un codice invito di esempio (modificare dal Table Editor prima di condividere)
INSERT INTO cineclub_config (invite_code) VALUES ('CINECLUB2026')
ON CONFLICT DO NOTHING;
