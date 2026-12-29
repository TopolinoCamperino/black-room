// @vitest-environment jsdom

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API } from '../src/js/api.js';
import { TmdbService } from '../src/js/services/tmdbService.js';

const source = path => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('contenuti discovery della home', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('include nel grafo Vite solo l’indice leggero dei registi', () => {
        const databasePath = resolve(process.cwd(), 'data/directors-database.json');
        const summaryPath = resolve(process.cwd(), 'data/directors-summary.json');
        expect(existsSync(databasePath)).toBe(true);
        expect(existsSync(summaryPath)).toBe(true);
        const fullDirectors = JSON.parse(source('data/directors-database.json')).directors;
        const directors = JSON.parse(source('data/directors-summary.json')).directors;
        expect(directors).toHaveLength(fullDirectors.length);
        expect(directors.length).toBeGreaterThan(100);
        expect(directors.every(director =>
            director.id && director.name && Number.isInteger(director.directedMovieCount)
        )).toBe(true);
        expect(directors.every(director => !director.biography && !director.directedMovies)).toBe(true);
        expect(readFileSync(summaryPath).byteLength).toBeLessThan(readFileSync(databasePath).byteLength / 10);
        const api = source('src/js/api.js');
        expect(api).toContain("directors-summary.json?url");
        expect(api).toContain('fetch(directorsSummaryUrl)');
        expect(api).not.toContain("directors-database.json?url");
        expect(api).not.toContain("fetch('data/directors-database.json')");
    });

    it('autorizza gli endpoint esatti per i film di tendenza e in uscita', () => {
        const metadataFunction = source('supabase/functions/movie-metadata/index.ts');
        expect(metadataFunction).toContain('/^trending\\/movie\\/week$/');
        expect(metadataFunction).toContain('/^movie\\/upcoming$/');
        expect(metadataFunction).not.toContain('/^movie\\/[a-z_]+$/');
    });

    it('carica i registi attraverso l’asset risolto da Vite', async () => {
        const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
            directors: [
                { id: 1, name: 'Agnès Varda', directedMovieCount: 24 },
                { id: 2, name: 'Akira Kurosawa', directedMovieCount: 31 }
            ]
        })));
        vi.stubGlobal('fetch', fetcher);

        const directors = await new API().getTopDirectors();

        expect(directors).toHaveLength(2);
        expect(fetcher).toHaveBeenCalledWith(expect.stringContaining('directors-summary'));
    });

    it('mantiene l’ordine settimanale di TMDb e include film senza un voto minimo', async () => {
        const api = new API();
        api.getApiLanguageCode = () => 'it-IT';
        api.tmdbService.makeRequest = vi.fn(async () => ({
            results: [{ id: 1, vote_average: 0 }, { id: 2, vote_average: 9 }]
        }));

        expect((await api.getWeeklyTrendingMovies()).map(movie => movie.id)).toEqual([1, 2]);
        expect(api.tmdbService.makeRequest).toHaveBeenCalledExactlyOnceWith('tmdb/trending/movie/week?language=it-IT');
    });

    it('mostra solo le prossime uscite del mercato selezionato in ordine cronologico', async () => {
        const api = new API();
        api.getApiLanguageCode = () => 'it-IT';
        api.tmdbService.makeRequest = vi.fn(async () => ({
            results: [
                { id: 1, release_date: '2099-09-20' },
                { id: 2, release_date: '1999-10-15' },
                { id: 3, release_date: '2099-09-11' },
                { id: 4, release_date: '' }
            ]
        }));

        expect((await api.getUpcomingMovies()).map(movie => movie.id)).toEqual([3, 1]);
        expect(api.tmdbService.makeRequest).toHaveBeenCalledExactlyOnceWith('tmdb/movie/upcoming?language=it-IT&region=IT');
    });

    it('limita la ricerca globale a due richieste e dodici risultati', async () => {
        const service = new TmdbService();
        const signal = new AbortController().signal;
        service.makeRequest = vi.fn(async (url, _options) => ({
            results: Array.from({ length: 10 }, (_, index) => url.includes('/search/person')
                ? {
                    id: index + 100,
                    name: `Persona ${index}`,
                    popularity: 100 - index,
                    known_for: []
                }
                : {
                    id: index + 1,
                    title: `Film ${index}`,
                    release_date: '2026-01-01',
                    popularity: 200 - index
                })
        }));

        const results = await service.searchMovies('prova', { signal, maxResults: 12 });

        expect(results).toHaveLength(12);
        expect(service.makeRequest).toHaveBeenCalledTimes(2);
        expect(service.makeRequest.mock.calls.every(([, options]) => options.signal === signal)).toBe(true);
        expect(service.makeRequest.mock.calls.every(([url]) => url.includes('page=1'))).toBe(true);
    });

    it('carica i film Cult con cinque richieste e concorrenza massima due', async () => {
        const service = new TmdbService();
        let activeRequests = 0;
        let maxActiveRequests = 0;
        service.makeRequest = vi.fn(async () => {
            activeRequests += 1;
            maxActiveRequests = Math.max(maxActiveRequests, activeRequests);
            await new Promise(resolve => setTimeout(resolve, 1));
            activeRequests -= 1;
            return { results: [] };
        });

        await service.getCultMovies();

        expect(service.makeRequest).toHaveBeenCalledTimes(5);
        expect(maxActiveRequests).toBe(2);
    });
});
