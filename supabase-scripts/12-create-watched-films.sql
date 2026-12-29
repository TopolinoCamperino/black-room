-- Migration 12: Phase 4 Visti CineClub
-- Creates cineclub_watched_films table and adds review column to cineclub_film_ratings
-- Run this in Supabase SQL editor before deploying Phase 4 backend routes

-- cineclub_watched_films: one row per film watched collectively by the club
CREATE TABLE IF NOT EXISTS public.cineclub_watched_films (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tmdb_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    poster_path TEXT,
    watch_date DATE NOT NULL DEFAULT CURRENT_DATE,
    added_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(tmdb_id)
);

-- Disable RLS — all access goes through server-side service role client
ALTER TABLE public.cineclub_watched_films DISABLE ROW LEVEL SECURITY;

-- Add review column to cineclub_film_ratings (nullable — members can rate without writing a review)
ALTER TABLE public.cineclub_film_ratings
    ADD COLUMN IF NOT EXISTS review TEXT;
