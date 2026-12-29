import { describe, expect, it } from 'vitest';
import {
    countUndatedWatched,
    normalizeDirectors,
    normalizeOverview,
    normalizeRankedMovies,
    normalizeReleaseYears,
    normalizeWatching
} from '../src/app/data/repositories/statistics-repository';

describe('mapping del repository statistiche', () => {
    it('normalizza il riepilogo RPC senza esporre snake_case alla UI', () => {
        expect(normalizeOverview({
            total_watched: 12,
            total_runtime_minutes: 1_080
        })).toEqual({
            totalWatched: 12,
            totalRuntimeMinutes: 1_080,
            undatedWatched: 0
        });
    });

    it('ricava i film senza data confrontando il totale con la cronologia mensile', () => {
        expect(countUndatedWatched(12, [
            { month: '2026-08', moviesWatched: 4, totalRuntimeMinutes: 480 },
            { month: '2025-08', moviesWatched: 6, totalRuntimeMinutes: 700 }
        ])).toBe(2);
        expect(countUndatedWatched(1, [
            { month: '2026-08', moviesWatched: 3, totalRuntimeMinutes: 300 }
        ])).toBe(0);
    });

    it('scarta righe regista non valide e converte numeri Postgres', () => {
        expect(normalizeDirectors([
            {
                director: 'Jane Campion',
                watched_count: '3',
                filmography_count: '20',
                director_id: '10757',
                profile_path: '/jane.jpg'
            },
            { director: '', watched_count: 2, avg_rating: null }
        ])).toEqual([{
            director: 'Jane Campion',
            watchedCount: 3,
            filmographyCount: 20,
            directorId: 10_757,
            profilePath: '/jane.jpg'
        }]);
    });

    it('normalizza attività mensile e anni di uscita', () => {
        expect(normalizeWatching([
            { month: '2026-08', movies_watched: '4', total_runtime: '480' },
            { month: 'non-valido', movies_watched: 2 }
        ])).toEqual([{
            month: '2026-08',
            moviesWatched: 4,
            totalRuntimeMinutes: 480
        }]);

        expect(normalizeReleaseYears([
            { release_year: '1999', movies_watched: '3' },
            { release_year: null, movies_watched: 2 }
        ])).toEqual([{ releaseYear: 1999, moviesWatched: 3 }]);
    });

    it('normalizza le classifiche e ignora film privi di identita', () => {
        expect(normalizeRankedMovies([
            {
                tmdb_id: 550,
                title: 'Fight Club',
                year: '1999',
                rating: 9,
                poster_path: '/poster.jpg'
            },
            { tmdb_id: null, title: 'Invalido' }
        ])).toEqual([{
            tmdbId: 550,
            title: 'Fight Club',
            year: '1999',
            rating: 9,
            posterPath: '/poster.jpg'
        }]);
    });
});
