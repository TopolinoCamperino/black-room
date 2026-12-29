// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Database } from '../src/js/database.js';

describe('facade dati senza Express', () => {
    beforeEach(() => {
        global.fetch.mockReset();
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('inizializza senza richieste a un server locale', async () => {
        const database = new Database();
        await expect(database.init()).resolves.toBeUndefined();
        expect(global.fetch).not.toHaveBeenCalled();
    });

    it('rifiuta esplicitamente i vecchi endpoint non migrati', async () => {
        const database = new Database();
        await expect(database.makeRequest('/movies/watchlist'))
            .rejects.toThrow('Contratto legacy non disponibile senza Express');
        expect(global.fetch).not.toHaveBeenCalled();
    });

    it('riutilizza una lista in cache finche il TTL non e scaduto', async () => {
        const database = new Database();
        const cachedMovies = [{ id: 42, title: 'Film in cache' }];
        database.dataCache.set('watchlist_movies', {
            data: cachedMovies,
            timestamp: Date.now()
        });

        await expect(database.getWatchlistMovies()).resolves.toEqual(cachedMovies);
        expect(global.fetch).not.toHaveBeenCalled();
    });

    it('delega le liste al repository Supabase', async () => {
        const list = vi.fn().mockResolvedValue([{ id: 42 }]);
        const database = new Database({
            movies: { list },
            setCurrentUser: vi.fn()
        });

        await expect(database.getWatchlistMovies()).resolves.toEqual([{ id: 42 }]);
        expect(list).toHaveBeenCalledWith('watchlist');
    });

    it('invalida tutte le liste dopo un cambio di stato confermato', async () => {
        const updateStatus = vi.fn().mockResolvedValue({ success: true });
        const database = new Database({
            movies: { updateStatus },
            setCurrentUser: vi.fn()
        });
        database.dataCache.set('watchlist_movies', { data: [], timestamp: Date.now() });
        database.dataCache.set('watched_movies', { data: [], timestamp: Date.now() });
        database.dataCache.set('favorite_movies', { data: [], timestamp: Date.now() });

        await database.updateMovieStatus(42, 'watched', '2026-07-31', 'Cinema');

        expect(updateStatus).toHaveBeenCalledWith(expect.objectContaining({
            movieId: 42,
            status: 'watched'
        }));
        expect(database.dataCache.size).toBe(0);
    });

    it('separa la cache quando cambia l’utente corrente', () => {
        const setCurrentUser = vi.fn();
        const database = new Database({ setCurrentUser });
        database.authTokenCache.token = 'old-token';
        database.dataCache.set('watchlist_movies', { data: [{ id: 1 }], timestamp: Date.now() });
        database.pendingRequests.set('legacy', Promise.resolve({}));

        database.setCurrentUser('new-user');

        expect(setCurrentUser).toHaveBeenCalledWith('new-user');
        expect(database.authTokenCache.token).toBeNull();
        expect(database.dataCache.size).toBe(0);
        expect(database.pendingRequests.size).toBe(0);
    });
});
