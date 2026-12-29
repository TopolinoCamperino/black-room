import { describe, expect, it, vi } from 'vitest';
import { CineClubRepository } from '../src/app/data/repositories/cineclub-repository';
import type { DataGateway } from '../src/app/data/contracts';
import type { CacheEntry, UserScopedCache } from '../src/app/cache/cache.contract';
import { UserContext } from '../src/app/data/user-context';

function fixture() {
    const users = new UserContext();
    users.setUser('user-1');
    const cacheValues = new Map<string, unknown>();
    const cache: UserScopedCache = {
        get: vi.fn(async (namespace, key, userId) => cacheValues.get(`${userId}:${namespace}:${key}`) ?? null),
        set: vi.fn(async ({ namespace, key, userId, value }: CacheEntry<unknown>) => {
            cacheValues.set(`${userId}:${namespace}:${key}`, value);
        }),
        clearNamespace: vi.fn(async (namespace, userId) => {
            for (const key of cacheValues.keys()) {
                if (key.startsWith(`${userId}:${namespace}:`)) cacheValues.delete(key);
            }
        }),
        clearUser: vi.fn(),
        delete: vi.fn(),
        clearAll: vi.fn()
    } as UserScopedCache;
    const responses: Record<string, Array<Record<string, unknown>>> = {
        get_my_cineclubs: [{ id: 'club-1', name: 'Amici' }],
        cineclub_proposals: [],
        cineclub_film_ratings: []
    };
    const queries: Array<{ table: string; columns?: string; filters: Array<[string, string, unknown]> }> = [];
    const query = (table: string) => {
        const call = { table, columns: undefined as string | undefined, filters: [] as Array<[string, string, unknown]> };
        queries.push(call);
        const builder: Record<string, unknown> = {};
        builder.select = (columns: string) => { call.columns = columns; return builder; };
        for (const method of ['eq', 'in']) {
            builder[method] = (column: string, value: unknown) => {
                call.filters.push([method, column, value]);
                return builder;
            };
        }
        builder.delete = () => builder;
        // PostgREST queries are thenable, so execute can await the configured rows.
        // eslint-disable-next-line no-thenable -- reproduces the gateway's query contract.
        builder.then = (resolve: (value: unknown) => unknown) => Promise.resolve({
            data: (responses[table] ?? []).filter(row => call.filters.every(([method, column, value]) =>
                method === 'in' ? (value as unknown[]).includes(row[column]) : (column === 'cineclub_votes.vote_type' ? (row.vote_type ?? 'like') : row[column]) === value)),
            error: null
        }).then(resolve);
        return builder;
    };
    const client = { rpc: vi.fn(query), from: vi.fn(query) };
    const gateway = {
        execute: vi.fn(async (operation: Parameters<DataGateway['execute']>[0]) => {
            const result = await operation(client as never) as unknown as { data: unknown };
            return result.data;
        })
    } as unknown as DataGateway;
    const repository = new CineClubRepository(gateway, cache, users);
    return { repository, gateway, client, cache, responses, users, queries };
}

describe('CineClubRepository movie statuses', () => {
    it('marks active proposals and club screenings even without a personal vote or rating', async () => {
        const { repository, responses, queries } = fixture();
        responses.cineclub_proposals = [
            { tmdb_id: 42, vote_type: 'like', proposed_by: 'another-user' },
            { tmdb_id: 43, vote_type: 'neutral' },
            { tmdb_id: 99, vote_type: 'like' }
        ];
        responses.cineclub_watched_films = [{ tmdb_id: 44 }, { tmdb_id: 42 }];

        await expect(repository.getListedMovieIds([42, 43, 44, 45])).resolves.toEqual(new Set([42, 44]));
        expect(queries.map(query => query.table)).toEqual(['cineclub_proposals', 'cineclub_watched_films']);
    });

    it('batches all memberships and combines any proposal with personal participation, including zero ratings', async () => {
        const { repository, responses, queries, client } = fixture();
        responses.get_my_cineclubs = [
            { id: 'club-1', name: 'Amici' },
            { id: 'club-2', name: 'Cinema insieme' },
            { id: 'club-3', name: 'Cinefili' },
            { id: 'club-4', name: 'Solo altri partecipanti' },
            { id: 'club-5', name: 'Nessuno stato' }
        ];
        responses.cineclub_proposals = [
            { club_id: 'club-1', tmdb_id: 42, proposed_by: 'another-user' },
            { club_id: 'club-2', tmdb_id: 42, proposed_by: 'another-user' },
            { club_id: 'club-4', tmdb_id: 99, proposed_by: 'user-1' },
            { club_id: 'club-4', tmdb_id: 42, vote_type: 'neutral' },
            { club_id: 'outside-club', tmdb_id: 42 }
        ];
        responses.cineclub_film_ratings = [
            { club_id: 'club-1', tmdb_id: 42, user_id: 'user-1', rating: 0 },
            { club_id: 'club-3', tmdb_id: 42, user_id: 'user-1', rating: 8 },
            { club_id: 'club-4', tmdb_id: 42, user_id: 'another-user', rating: 9 },
            { club_id: 'club-5', tmdb_id: 99, user_id: 'user-1', rating: 10 },
            { club_id: 'outside-club', tmdb_id: 42, user_id: 'user-1', rating: 6 }
        ];

        const expected = [
            { clubId: 'club-1', clubName: 'Amici', proposed: true, watched: true },
            { clubId: 'club-2', clubName: 'Cinema insieme', proposed: true, watched: false },
            { clubId: 'club-3', clubName: 'Cinefili', proposed: false, watched: true }
        ];
        await expect(repository.getMovieStatuses('42')).resolves.toEqual(expected);
        await expect(repository.forClub('unrelated-active-club').getMovieStatuses(42)).resolves.toEqual(expected);
        expect(client.rpc).toHaveBeenCalledExactlyOnceWith('get_my_cineclubs');
        expect(client.from).toHaveBeenCalledTimes(2);
        const clubIds = responses.get_my_cineclubs.map(club => club.id);
        expect(queries).toContainEqual({
            table: 'cineclub_proposals', columns: 'club_id, cineclub_votes!inner(vote_type)',
            filters: [['eq', 'cineclub_votes.vote_type', 'like'], ['eq', 'tmdb_id', 42], ['in', 'club_id', clubIds]]
        });
        expect(queries).toContainEqual({
            table: 'cineclub_film_ratings', columns: 'club_id',
            filters: [['eq', 'tmdb_id', 42], ['eq', 'user_id', 'user-1'], ['in', 'club_id', clubIds]]
        });
    });

    it('returns an empty list without film queries when there are no memberships', async () => {
        const { repository, responses, client } = fixture();
        responses.get_my_cineclubs = [];
        await expect(repository.getMovieStatuses(42)).resolves.toEqual([]);
        expect(client.from).not.toHaveBeenCalled();
    });

    it.each([0, -1, 1.5, NaN, Infinity, '', 'invalid'])('rejects invalid film id %s before querying', async tmdbId => {
        const { repository, gateway, cache } = fixture();
        await expect(repository.getMovieStatuses(tmdbId)).rejects.toThrow('tmdb_id non valido');
        expect(gateway.execute).not.toHaveBeenCalled();
        expect(cache.get).not.toHaveBeenCalled();
    });

    it('requires an authenticated user', async () => {
        const { repository, users, gateway } = fixture();
        users.setUser(null);
        await expect(repository.getMovieStatuses(42)).rejects.toThrow('solo dopo il login');
        expect(gateway.execute).not.toHaveBeenCalled();
    });

    it('uses the cineclub cache and reloads after existing club mutations invalidate it', async () => {
        const { repository, responses, cache, client } = fixture();
        await expect(repository.getMovieStatuses(42)).resolves.toEqual([]);
        responses.cineclub_proposals = [{ club_id: 'club-1', tmdb_id: 42 }];
        await expect(repository.getMovieStatuses('42')).resolves.toEqual([]);
        expect(client.rpc).toHaveBeenCalledTimes(1);
        expect(cache.set).toHaveBeenCalledWith(expect.objectContaining({
            namespace: 'cineclub', key: 'active-movie-statuses:42', userId: 'user-1', version: expect.any(Number)
        }));
        await repository.forClub('club-1').removeVote('proposal-1');
        expect(cache.clearNamespace).toHaveBeenCalledWith('cineclub', 'user-1');
        await expect(repository.getMovieStatuses(42)).resolves.toEqual([
            { clubId: 'club-1', clubName: 'Amici', proposed: true, watched: false }
        ]);
        expect(client.rpc).toHaveBeenCalledTimes(2);
    });

    it('keeps cached statuses separate between users', async () => {
        const { repository, responses, users } = fixture();
        responses.cineclub_proposals = [{ club_id: 'club-1', tmdb_id: 42 }];
        await repository.getMovieStatuses(42);
        users.setUser('user-2');
        responses.get_my_cineclubs = [{ id: 'club-2', name: 'Altro utente' }];
        responses.cineclub_film_ratings = [{ club_id: 'club-2', tmdb_id: 42, user_id: 'user-2', rating: 7 }];
        await expect(repository.getMovieStatuses(42)).resolves.toEqual([
            { clubId: 'club-2', clubName: 'Altro utente', proposed: false, watched: true }
        ]);
    });

    it.each([null, [{ clubId: 'club-1', clubName: 'Amici', proposed: true, watched: false }]])(
        'rejects an auth change during a cache read, whether hit or miss (%s)', async cached => {
            const { repository, users, cache, gateway } = fixture();
            vi.mocked(cache.get).mockImplementationOnce(async () => {
                users.setUser('user-2');
                return cached;
            });
            await expect(repository.getMovieStatuses(42)).rejects.toThrow('Utente cambiato');
            expect(gateway.execute).not.toHaveBeenCalled();
        }
    );

    it('rejects an auth change during membership loading before querying films', async () => {
        const { repository, users, cache, client } = fixture();
        vi.spyOn(repository, 'listClubs').mockImplementationOnce(async () => {
            users.setUser(null);
            return [];
        });
        await expect(repository.getMovieStatuses(42)).rejects.toThrow('Utente cambiato');
        expect(client.from).not.toHaveBeenCalled();
        expect(cache.set).not.toHaveBeenCalled();
    });

    it('rejects an auth change during film loading without caching the stale result', async () => {
        const { repository, users, cache, gateway } = fixture();
        const execute = vi.mocked(gateway.execute).getMockImplementation()!;
        vi.mocked(gateway.execute).mockImplementation(async operation => {
            const result = await execute(operation);
            users.setUser('user-2');
            return result;
        });
        vi.spyOn(repository, 'listClubs').mockResolvedValueOnce([{
            id: 'club-1', name: 'Amici', inviteCode: '', createdBy: null, role: 'member', joinedAt: ''
        }]);
        await expect(repository.getMovieStatuses(42)).rejects.toThrow('Utente cambiato');
        expect(cache.set).not.toHaveBeenCalled();
    });
});
