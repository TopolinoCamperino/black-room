import { describe, expect, it, vi } from 'vitest';
import { CineClubRepository } from '../src/app/data/repositories/cineclub-repository';
import type { DataGateway } from '../src/app/data/contracts';
import type { UserScopedCache } from '../src/app/cache/cache.contract';
import { UserContext } from '../src/app/data/user-context';

const clubRow = {
    id: 'club-1',
    name: 'Amici',
    invite_code: 'INVITE1',
    created_by: 'user-1',
    role: 'admin',
    joined_at: '2026-10-23T00:00:00Z'
};

function fixture() {
    const filters: Array<[string, unknown]> = [];
    const cacheValues = new Map<string, unknown>();
    const cache: UserScopedCache = {
        get: vi.fn(async (namespace: string, key: string) => cacheValues.get(`${namespace}:${key}`) ?? null),
        set: vi.fn(async ({ namespace, key, value }: { namespace: string; key: string; value: unknown }) => {
            cacheValues.set(`${namespace}:${key}`, value);
        }),
        clearNamespace: vi.fn(async (namespace: string) => {
            for (const key of cacheValues.keys()) if (key.startsWith(`${namespace}:`)) cacheValues.delete(key);
        }),
        clearUser: vi.fn(async () => { cacheValues.clear(); }),
        delete: vi.fn(async (namespace: string, key: string) => { cacheValues.delete(`${namespace}:${key}`); }),
        clearAll: vi.fn(async () => { cacheValues.clear(); })
    } as unknown as UserScopedCache;
    const responses: Record<string, unknown> = {
        get_my_cineclubs: [clubRow],
        create_cineclub: clubRow,
        cineclub_proposals: [],
        cineclub_votes: []
    };
    const query = (table: string) => {
        const builder: Record<string, unknown> = {};
        for (const method of ['select', 'eq', 'in', 'order', 'insert', 'update', 'delete', 'upsert']) {
            builder[method] = (...args: unknown[]) => {
                if (method === 'eq' && args[0] === 'club_id') filters.push([table, args[1]]);
                return builder;
            };
        }
        builder.maybeSingle = async () => ({ data: null, error: null });
        builder.single = async () => ({ data: null, error: null });
        // The fake reproduces PostgREST's thenable query builder for DataGateway.execute.
        // eslint-disable-next-line no-thenable -- the thenable behavior is the test subject.
        builder.then = (resolve: (value: unknown) => unknown) => Promise.resolve({
            data: responses[table] ?? [], error: null, count: 0, status: 200
        }).then(resolve);
        return builder;
    };
    const client = {
        rpc: vi.fn((name: string) => query(name)),
        from: vi.fn((table: string) => query(table))
    };
    const gateway: DataGateway = {
        execute: vi.fn(async (operation) => {
            const result = await operation(client as never) as unknown as { data: unknown; error: unknown };
            if (result.error) throw result.error;
            return result.data;
        }) as DataGateway['execute'],
        executeWithMeta: vi.fn(async (operation) => {
            const result = await operation(client as never) as unknown as { data: unknown; error: unknown; count: number | null; status: number };
            if (result.error) throw result.error;
            return { data: result.data, count: result.count, status: result.status };
        }) as DataGateway['executeWithMeta'],
        invoke: vi.fn(async () => ({ club: clubRow }))
    };
    const users = new UserContext();
    users.setUser('user-1');
    const repository = new CineClubRepository(gateway, cache, users);
    return { repository, gateway, client, filters, cache, responses };
}

describe('CineClubRepository multi-club scope', () => {
    it.each(['neutral', 'dislike', ''])('rejects unsupported preference %s before writing', async voteType => {
        const { repository, client } = fixture();
        await expect(repository.forClub('club-1').vote({ proposal_id: 'proposal-1', vote_type: voteType })).rejects.toThrow('Preferenza non valida');
        expect(client.from).not.toHaveBeenCalled();
    });

    it('counts only likes and treats a historical neutral vote as no preference', async () => {
        const { repository, responses } = fixture();
        responses.cineclub_proposals = [
            { id: 'proposal-1', tmdb_id: 42, title: 'Film', poster_path: null, proposed_by: 'user-1', proposed_at: null },
            { id: 'proposal-2', tmdb_id: 43, title: 'Film senza like', poster_path: null, proposed_by: 'user-1', proposed_at: null }
        ];
        responses.cineclub_votes = [
            { proposal_id: 'proposal-1', user_id: 'user-1', vote_type: 'neutral' },
            { proposal_id: 'proposal-1', user_id: 'user-2', vote_type: 'like' },
            { proposal_id: 'proposal-1', user_id: 'user-3', vote_type: 'dislike' }
        ];
        responses.get_cineclub_members = [{ user_id: 'user-2', display_name: 'Ada' }];
        const films = await repository.forClub('club-1').getProposals();
        expect(films.map(film => film.tmdbId)).toEqual([42]);
        expect(films[0]).toMatchObject({ myVote: null, votes: { like: 1, neutral: 0, dislike: 0 }, voters: { like: ['Ada'], neutral: [], dislike: [] } });
    });

    it('lists and creates clubs through the registry RPCs', async () => {
        const { repository, client } = fixture();
        await expect(repository.listClubs()).resolves.toEqual([{
            id: 'club-1', name: 'Amici', inviteCode: 'INVITE1', createdBy: 'user-1',
            role: 'admin', joinedAt: '2026-10-23T00:00:00Z'
        }]);
        await expect(repository.createClub(' Nuovo ')).resolves.toMatchObject({ id: 'club-1', role: 'admin' });
        expect(client.rpc).toHaveBeenNthCalledWith(1, 'get_my_cineclubs');
        expect(client.rpc).toHaveBeenNthCalledWith(2, 'create_cineclub', { name_param: 'Nuovo' });
    });

    it('joins and normalizes the club payload returned by the Edge Function', async () => {
        const { repository, gateway } = fixture();
        await expect(repository.join(' INVITE1 ')).resolves.toMatchObject({ id: 'club-1', inviteCode: 'INVITE1' });
        expect(gateway.invoke).toHaveBeenCalledWith('cineclub-join', { body: { code: 'INVITE1' } });
    });

    it('returns immutable scoped repositories and includes club id in query/cache scope', async () => {
        const { repository, filters, cache } = fixture();
        const first = repository.forClub('club-1');
        const second = repository.forClub('club-2');
        expect(first).not.toBe(repository);
        expect(second).not.toBe(first);
        await Promise.all([first.getProposals(), second.getProposals()]);
        expect(filters).toContainEqual(['cineclub_proposals', 'club-1']);
        expect(filters).toContainEqual(['cineclub_proposals', 'club-2']);
        expect(cache.get).toHaveBeenCalledWith('cineclub', 'club-1:proposals', 'user-1', expect.any(Object));
        expect(cache.get).toHaveBeenCalledWith('cineclub', 'club-2:proposals', 'user-1', expect.any(Object));
    });

    it('rejects operational calls on the unscoped registry repository', async () => {
        const { repository } = fixture();
        await expect(repository.getProposals()).rejects.toThrow('Club non selezionato');
    });
});
