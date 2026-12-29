import { describe, expect, it, vi } from 'vitest';
import { MemoryUserCache } from '../src/app/cache/memory-user-cache';
import type { DataGateway } from '../src/app/data/contracts';
import { MovieRepository } from '../src/app/data/repositories/movie-repository';
import { UserContext } from '../src/app/data/user-context';

const joinedMovie = (id: number, title = `Film ${id}`) => ({
    id,
    user_id: 'user-a',
    movie_id: id,
    status: 'watchlist',
    date_added: '2026-07-31T00:00:00Z',
    watch_date: null,
    platform: null,
    notes: null,
    rating: null,
    review: null,
    movies_cache: {
        id,
        tmdb_id: id,
        title,
        original_title: title,
        overview: null,
        release_date: null,
        runtime: null,
        rating: null,
        vote_count: null,
        popularity: null,
        poster_path: null,
        backdrop_path: null,
        genres: [],
        director: null,
        movie_cast: [],
        trailer_key: null,
        imdb_id: null,
        created_at: null,
        updated_at: null
    }
});

function fakeGateway(execute: ReturnType<typeof vi.fn>, invoke = vi.fn().mockResolvedValue({ movie: {} })): DataGateway {
    return {
        execute,
        executeWithMeta: vi.fn(),
        invoke
    } as unknown as DataGateway;
}

describe('repository Supabase-first con cache leggera', () => {
    it('usa Supabase come origine e poi riutilizza la cache entro il TTL', async () => {
        const execute = vi.fn().mockResolvedValue([joinedMovie(42, 'Film remoto')]);
        const users = new UserContext();
        users.setUser('user-a');
        const repository = new MovieRepository(fakeGateway(execute), new MemoryUserCache(), users);

        await expect(repository.list('watchlist')).resolves.toEqual([
            expect.objectContaining({ id: 42, title: 'Film remoto' })
        ]);
        await repository.list('watchlist');
        expect(execute).toHaveBeenCalledOnce();
    });

    it('separa la stessa chiave quando cambia utente', async () => {
        const execute = vi.fn()
            .mockResolvedValueOnce([joinedMovie(1)])
            .mockResolvedValueOnce([joinedMovie(2)]);
        const users = new UserContext();
        const repository = new MovieRepository(fakeGateway(execute), new MemoryUserCache(), users);

        users.setUser('user-a');
        await repository.list('watched');
        users.setUser('user-b');
        await repository.list('watched');
        users.setUser('user-a');
        await repository.list('watched');
        expect(execute).toHaveBeenCalledTimes(2);
    });

    it('legge gli stati di una griglia con una sola query e riusa la cache per i risultati noti', async () => {
        const inFilter = vi.fn().mockResolvedValue({
            data: [
                { movie_id: 11, status: 'watched' },
                { movie_id: 12, status: 'favorite' }
            ],
            error: null
        });
        const client = {
            from: vi.fn(() => ({
                select: vi.fn(() => ({
                    eq: vi.fn(() => ({ in: inFilter }))
                }))
            }))
        };
        const execute = vi.fn(async operation => {
            const result = await operation(client);
            if (result.error) throw new Error(result.error.message);
            return result.data;
        });
        const users = new UserContext();
        users.setUser('user-a');
        const repository = new MovieRepository(fakeGateway(execute), new MemoryUserCache(), users);

        await expect(repository.getStatuses([11, 12, 13, 12])).resolves.toEqual(new Map([
            [11, 'watched'],
            [12, 'favorite'],
            [13, null]
        ]));
        await expect(repository.getStatuses([11, 12])).resolves.toEqual(new Map([
            [11, 'watched'],
            [12, 'favorite']
        ]));

        expect(execute).toHaveBeenCalledOnce();
        expect(inFilter).toHaveBeenCalledWith('movie_id', expect.arrayContaining([11, 12, 13]));
    });

    it('non invalida la cache se la scrittura remota fallisce', async () => {
        const execute = vi.fn().mockResolvedValue([joinedMovie(7)]);
        const invoke = vi.fn().mockRejectedValue(new Error('Supabase non raggiungibile'));
        const users = new UserContext();
        users.setUser('user-a');
        const repository = new MovieRepository(fakeGateway(execute, invoke), new MemoryUserCache(), users);

        await repository.list('favorite');
        await expect(repository.updateStatus({ movieId: 7, status: 'watched' }))
            .rejects.toThrow('Supabase non raggiungibile');
        await repository.list('favorite');
        expect(execute).toHaveBeenCalledOnce();
    });

    it('invalida le letture solo dopo una scrittura remota confermata', async () => {
        const execute = vi.fn()
            .mockResolvedValueOnce([joinedMovie(7)])
            .mockResolvedValueOnce({ success: true })
            .mockResolvedValueOnce([]);
        const users = new UserContext();
        users.setUser('user-a');
        const repository = new MovieRepository(fakeGateway(execute), new MemoryUserCache(), users);

        await repository.list('favorite');
        await repository.updateStatus({ movieId: 7, status: 'watched' });
        await expect(repository.list('favorite')).resolves.toEqual([]);
        expect(execute).toHaveBeenCalledTimes(3);
    });
});
