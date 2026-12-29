import { describe, expect, it, vi } from 'vitest';
import { MemoryUserCache } from '../src/app/cache/memory-user-cache';
import type { DataGateway } from '../src/app/data/contracts';
import { MovieRepository } from '../src/app/data/repositories/movie-repository';
import { UserContext } from '../src/app/data/user-context';
import type { MovieSummary } from '../src/app/features/movies/movie.contract';

function setup(invoke: ReturnType<typeof vi.fn>) {
    const gateway = { invoke } as unknown as DataGateway;
    const users = new UserContext();
    users.setUser('user-a');
    return { repository: new MovieRepository(gateway, new MemoryUserCache(), users), users };
}

const movie = (id: number, extra: Partial<MovieSummary> = {}): MovieSummary => ({
    id,
    title: `Fallback ${id}`,
    overview: `Fallback overview ${id}`,
    genres: ['Fallback genre'],
    posterPath: `/fallback-${id}.jpg`,
    backdropPath: `/fallback-bg-${id}.jpg`,
    watchDate: '2024-02-03',
    rating: 8,
    director: 'Fallback director',
    runtime: 90,
    ...extra
});

describe('MovieRepository.localizeMetadata', () => {
    it('separa le cache per lingua e utente e conserva i campi personali fuori dalle patch', async () => {
        const invoke = vi.fn().mockResolvedValue({
            title: 'Titolo localizzato',
            overview: 'Sinossi localizzata',
            genres: [{ id: 1, name: 'Dramma' }],
            poster_path: '/localized.jpg',
            backdrop_path: '/localized-bg.jpg',
            release_date: '2006-10-11',
            runtime: 180,
            director: 'TMDb director',
            rating: 2
        });
        const { repository, users } = setup(invoke);
        const source = movie(42);

        await expect(repository.localizeMetadata([source], 'it')).resolves.toEqual([{
            id: 42,
            title: 'Titolo localizzato',
            overview: 'Sinossi localizzata',
            genres: ['Dramma'],
            posterPath: '/localized.jpg',
            backdropPath: '/localized-bg.jpg',
            year: 2006
        }]);
        await expect(repository.localizeMetadata([source], 'it-IT')).resolves.toMatchObject([{ year: 2006 }]);
        expect(invoke).toHaveBeenCalledOnce();
        expect(invoke).toHaveBeenLastCalledWith('movie-metadata', {
            body: { provider: 'tmdb', path: 'movie/42', params: { language: 'it-IT' } }
        });

        await repository.localizeMetadata([source], 'en');
        users.setUser('user-b');
        await repository.localizeMetadata([source], 'it');
        expect(invoke).toHaveBeenCalledTimes(3);
        expect(source).toEqual(movie(42));
    });

    it('deduplica ID e limita le richieste concorrenti a quattro', async () => {
        let active = 0;
        let maxActive = 0;
        const invoke = vi.fn(async () => {
            active += 1;
            maxActive = Math.max(maxActive, active);
            await new Promise(resolve => setTimeout(resolve, 5));
            active -= 1;
            return { title: 'Localized title' };
        });
        const { repository } = setup(invoke);
        const movies = Array.from({ length: 12 }, (_, index) => movie(index + 1));
        movies.push(movie(1), movie(0), movie(-3), movie(1.5));

        const patches = await repository.localizeMetadata(movies, 'en');
        expect(invoke).toHaveBeenCalledTimes(12);
        expect(maxActive).toBeGreaterThan(1);
        expect(maxActive).toBeLessThanOrEqual(4);
        expect(patches).toHaveLength(12);
    });

    it('ignora risposte vuote senza cache e conserva i campi esistenti dopo traduzioni mancanti', async () => {
        const invoke = vi.fn()
            .mockResolvedValueOnce({ title: ' ', overview: '', genres: [], poster_path: null })
            .mockRejectedValueOnce(new Error('TMDb unavailable'));
        const { repository } = setup(invoke);
        const source = [movie(5), movie(6)];

        await expect(repository.localizeMetadata(source, 'it')).resolves.toEqual([]);
        await expect(repository.localizeMetadata(source, 'it')).resolves.toEqual([]);
        expect(invoke).toHaveBeenCalledTimes(4);
        expect(source[0]).toMatchObject({
            title: 'Fallback 5', overview: 'Fallback overview 5', genres: ['Fallback genre'],
            posterPath: '/fallback-5.jpg', watchDate: '2024-02-03', rating: 8
        });
    });

    it('restituisce patch parziali quando alcuni film falliscono, senza personal fields', async () => {
        const invoke = vi.fn()
            .mockResolvedValueOnce({ title: '', overview: 'Localized overview', genres: [] })
            .mockRejectedValueOnce(new Error('Request failed'));
        const { repository } = setup(invoke);

        await expect(repository.localizeMetadata([movie(1), movie(2)], 'it')).resolves.toEqual([{
            id: 1,
            title: 'Fallback 1',
            overview: 'Localized overview'
        }]);
    });
});
