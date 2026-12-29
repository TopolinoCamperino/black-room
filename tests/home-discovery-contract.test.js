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

    it('autorizza soltanto l’endpoint TMDb necessario per Top Rated', () => {
        const metadataFunction = source('supabase/functions/movie-metadata/index.ts');
        expect(metadataFunction).toContain('/^movie\\/top_rated$/');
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

    it('produce risultati Top Rated dalla route allowlisted', async () => {
        const api = new API();
        let activeRequests = 0;
        let maxActiveRequests = 0;
        api.tmdbService.makeRequest = vi.fn(async () => {
            activeRequests += 1;
            maxActiveRequests = Math.max(maxActiveRequests, activeRequests);
            await new Promise(resolve => setTimeout(resolve, 1));
            activeRequests -= 1;
            return {
                results: [{
                    id: 550,
                    title: 'Fight Club',
                    release_date: '1999-10-15',
                    vote_average: 8.4,
                    vote_count: 30_000
                }]
            };
        });

        const movies = await api.getTopRatedMovies();

        expect(movies.length).toBeGreaterThan(0);
        expect(api.tmdbService.makeRequest).toHaveBeenCalledTimes(5);
        expect(maxActiveRequests).toBe(2);
        expect(api.tmdbService.makeRequest.mock.calls[0][0]).toContain('tmdb/movie/top_rated');
    });

    it('condivide il caricamento Top Rated tra richieste simultanee equivalenti', async () => {
        const api = new API();
        api.tmdbService.makeRequest = vi.fn(async () => ({ results: [] }));

        const [first, second] = await Promise.all([
            api.getTopRatedMovies('rating.desc'),
            api.getTopRatedMovies('rating.desc')
        ]);

        expect(first).toBe(second);
        expect(api.tmdbService.makeRequest).toHaveBeenCalledTimes(5);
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
