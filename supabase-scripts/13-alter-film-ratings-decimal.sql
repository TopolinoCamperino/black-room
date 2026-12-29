-- Migration 13: Change cineclub_film_ratings.rating from SMALLINT to REAL
-- Allows decimal ratings in 0.25 steps (e.g. 7.25, 8.50) matching personal ratings.
--
-- Run in Supabase SQL Editor:
--   https://app.supabase.com → project → SQL Editor

ALTER TABLE cineclub_film_ratings
    ALTER COLUMN rating TYPE REAL USING rating::REAL;
