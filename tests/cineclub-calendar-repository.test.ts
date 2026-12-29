import { describe, expect, it, vi } from 'vitest';
import { CineClubCalendarRepository } from '../src/app/data/repositories/cineclub-calendar-repository';
import { CineClubRepository } from '../src/app/data/repositories/cineclub-repository';
import type { DataGateway } from '../src/app/data/contracts';
import type { UserScopedCache } from '../src/app/cache/cache.contract';
import { UserContext } from '../src/app/data/user-context';

const event = {
    id: 'event-1', club_id: 'club-a', tmdb_id: 550, title: '<Film>', poster_path: null,
    created_by: 'user-1', creator_name: 'Ada', starts_at: '2035-06-15T18:30:00Z', time_zone: 'Europe/Rome',
    location: 'Cinema', invite_all: false, status: 'scheduled', revision: 1,
    created_at: '2026-10-30T10:00:00Z', updated_at: '2026-10-30T10:00:00Z',
    my_response: 'pending', my_responded_at: null, can_manage: false,
    participants: [{ user_id: 'user-1', display_name: 'Ada', response: 'pending', responded_at: null }]
};
const range = { from: '2035-06-01T00:00:00Z', to: '2035-07-01T00:00:00Z' };
const input = { tmdbId: 550, startsAt: event.starts_at, timeZone: 'Europe/Rome', location: '  Cinema  ', inviteAll: false, participantIds: ['user-2', 'user-2'] };

function fixture() {
    const values = new Map<string, unknown>();
    const cache = {
        get: vi.fn(async (namespace: string, key: string, userId: string) => values.get(`${userId}:${namespace}:${key}`) ?? null),
        set: vi.fn(async (entry: { namespace: string; key: string; userId: string; value: unknown }) => { values.set(`${entry.userId}:${entry.namespace}:${entry.key}`, entry.value); }),
        clearNamespace: vi.fn(async () => { values.clear(); })
    } as unknown as UserScopedCache;
    const responses: Record<string, unknown> = { list_cineclub_screenings: [event], get_cineclub_screening: event, save_cineclub_screening: 'event-1' };
    const upcoming = {
        select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), gt: vi.fn().mockReturnThis(),
        in: vi.fn().mockReturnThis(), range: vi.fn(async () => ({ data: [] as { id: string; starts_at: string }[], error: null })),
        order: vi.fn().mockReturnThis(), limit: vi.fn(async () => ({ data: [{ id: event.id, starts_at: event.starts_at }], error: null }))
    };
    const client = { from: vi.fn(() => upcoming), rpc: vi.fn(async (name: string, _args: unknown) => ({ data: responses[name], error: null })) };
    const gateway = { execute: vi.fn(async (operation) => (await operation(client as never)).data) as DataGateway['execute'] } as DataGateway;
    const users = new UserContext(); users.setUser('user-1');
    return { repository: new CineClubCalendarRepository(gateway, cache, users, 'club-a'), gateway, cache, client, responses, users, upcoming, values };
}

describe('CineClub calendar repository', () => {
    it('loads all targeted movie screenings beyond six and continues across server-capped pages', async () => {
        const { repository, upcoming, client } = fixture();
        const events = Array.from({ length: 8 }, (_, index) => ({
            ...event, id: `target-${index}`, starts_at: `2090-06-${String(index + 10).padStart(2, '0')}T18:30:00Z`
        }));
        upcoming.range.mockResolvedValueOnce({ data: events.slice(0, 6), error: null })
            .mockResolvedValueOnce({ data: events.slice(6), error: null });
        client.rpc.mockImplementation(async (_name: string, args: unknown) => ({
            data: events.find(row => row.id === (args as { screening_id_param: string }).screening_id_param)!, error: null
        }));
        const rows = await repository.getUpcomingScreenings([550]);
        expect(rows.map(row => row.id)).toEqual(events.map(row => row.id));
        expect(upcoming.in).toHaveBeenCalledWith('tmdb_id', [550]);
        expect(upcoming.range.mock.calls).toEqual([[0, 499], [6, 505], [8, 507]]);
        expect(upcoming.limit).not.toHaveBeenCalled();
        expect(upcoming.eq).toHaveBeenCalledWith('club_id', 'club-a');
        expect(upcoming.eq).toHaveBeenCalledWith('status', 'scheduled');
        expect(upcoming.eq).toHaveBeenCalledWith('cineclub_screening_participants.user_id', 'user-1');
        expect(client.rpc).toHaveBeenCalledTimes(8);
    });
    it('normalizes movie ID cache keys without mixing them with the Home cache', async () => {
        const { repository, upcoming, values } = fixture();
        await repository.getUpcomingScreenings([550, 2, 550]);
        await repository.getUpcomingScreenings([2, 550]);
        expect(upcoming.range).toHaveBeenCalledOnce();
        expect(upcoming.in).toHaveBeenCalledExactlyOnceWith('tmdb_id', [2, 550]);
        expect(values.has('user-1:cineclub:club-a:upcoming:movies:2,550')).toBe(true);
        await repository.getUpcomingScreenings();
        expect(upcoming.limit).toHaveBeenCalledExactlyOnceWith(6);
    });
    it('scopes cached targeted results to movie IDs, invitations and future scheduled events in chronological order', async () => {
        const { repository, values } = fixture();
        const mapped = await repository.getScreening(event.id);
        values.set('user-1:cineclub:club-a:upcoming:movies:550', [
            { ...mapped, id: 'later', startsAt: '2099-01-01T00:00:00Z' },
            { ...mapped, id: 'other-film', tmdbId: 2 },
            { ...mapped, id: 'expired', startsAt: '2020-01-01T00:00:00Z' },
            { ...mapped, id: 'cancelled', status: 'cancelled' },
            { ...mapped, id: 'uninvited', participants: [] },
            { ...mapped, id: 'other-club', clubId: 'club-b' },
            { ...mapped, id: 'earlier-b', startsAt: '2090-01-01T00:00:00Z' },
            { ...mapped, id: 'earlier-a', startsAt: '2090-01-01T00:00:00Z' }
        ]);
        expect((await repository.getUpcomingScreenings([550])).map(row => row.id)).toEqual(['earlier-a', 'earlier-b', 'later']);
    });
    it('returns empty movie selections without querying the gateway or cache', async () => {
        const { repository, gateway, cache } = fixture();
        expect(await repository.getUpcomingScreenings([])).toEqual([]);
        expect(gateway.execute).not.toHaveBeenCalled();
        expect(cache.get).not.toHaveBeenCalled();
    });
    it.each([0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '550'])(
        'rejects invalid targeted movie ID %s before querying', async id => {
            const { repository, gateway } = fixture();
            await expect(repository.getUpcomingScreenings([550, id] as number[])).rejects.toThrow('Film non valido');
            expect(gateway.execute).not.toHaveBeenCalled();
        }
    );
    it('isolates targeted caches by account and club', async () => {
        const { repository, gateway, cache, users, upcoming, values } = fixture();
        await repository.getUpcomingScreenings([550]);
        users.setUser('user-2');
        await repository.getUpcomingScreenings([550]);
        await new CineClubCalendarRepository(gateway, cache, users, 'club-b').getUpcomingScreenings([550]);
        expect(upcoming.range).toHaveBeenCalledTimes(3);
        expect(upcoming.eq).toHaveBeenCalledWith('cineclub_screening_participants.user_id', 'user-2');
        expect(values.has('user-1:cineclub:club-a:upcoming:movies:550')).toBe(true);
        expect(values.has('user-2:cineclub:club-a:upcoming:movies:550')).toBe(true);
        expect(values.has('user-2:cineclub:club-b:upcoming:movies:550')).toBe(true);
    });
    it('queries the next six invited scheduled screenings without a date horizon and validates their details', async () => {
        const { repository, client, upcoming } = fixture();
        const before = Date.now();
        const rows = await repository.getUpcomingScreenings();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ id: event.id, clubId: 'club-a', myResponse: 'pending' });
        expect(client.from).toHaveBeenCalledExactlyOnceWith('cineclub_screenings');
        expect(upcoming.select).toHaveBeenCalledWith('id, starts_at, cineclub_screening_participants!inner(user_id)');
        expect(upcoming.eq.mock.calls).toEqual([
            ['club_id', 'club-a'], ['status', 'scheduled'], ['cineclub_screening_participants.user_id', 'user-1']
        ]);
        expect(upcoming.gt).toHaveBeenCalledOnce();
        const [column, after] = upcoming.gt.mock.calls[0]!;
        expect(column).toBe('starts_at');
        expect(Date.parse(after)).toBeGreaterThanOrEqual(before);
        expect(Date.parse(after)).toBeLessThanOrEqual(Date.now());
        expect(upcoming.order.mock.calls).toEqual([['starts_at', { ascending: true }], ['id', { ascending: true }]]);
        expect(upcoming.limit).toHaveBeenCalledExactlyOnceWith(6);
        expect(client.rpc).toHaveBeenCalledExactlyOnceWith('get_cineclub_screening', { screening_id_param: event.id });
        await repository.getUpcomingScreenings();
        expect(client.from).toHaveBeenCalledOnce();
    });
    it('filters expired, cancelled, uninvited and other-club cached screenings and orders the first six', async () => {
        const { repository, values } = fixture();
        const mapped = await repository.getScreening(event.id);
        const future = Array.from({ length: 8 }, (_, index) => ({ ...mapped, id: `event-${index}`, startsAt: '2090-06-15T18:30:00Z' })).reverse();
        values.set('user-1:cineclub:club-a:upcoming', [
            { ...mapped, id: 'expired', startsAt: '2020-01-01T00:00:00Z' },
            { ...mapped, id: 'cancelled', status: 'cancelled' },
            { ...mapped, id: 'uninvited', participants: [] },
            { ...mapped, id: 'other-club', clubId: 'club-b' },
            ...future
        ]);
        expect((await repository.getUpcomingScreenings()).map(row => row.id)).toEqual([
            'event-0', 'event-1', 'event-2', 'event-3', 'event-4', 'event-5'
        ]);
        values.set('user-1:cineclub:club-a:upcoming', [
            { ...mapped, id: 'later', startsAt: '2099-01-01T00:00:00Z' },
            { ...mapped, id: 'earlier', startsAt: '2090-01-01T00:00:00Z' }
        ]);
        expect((await repository.getUpcomingScreenings()).map(row => row.id)).toEqual(['earlier', 'later']);
    });
    it('rechecks cached future dates as time advances', async () => {
        const { repository, client } = fixture();
        const now = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2035-06-15T18:00:00Z'));
        try {
            expect(await repository.getUpcomingScreenings()).toHaveLength(1);
            now.mockReturnValue(Date.parse(event.starts_at));
            expect(await repository.getUpcomingScreenings()).toEqual([]);
            expect(client.from).toHaveBeenCalledOnce();
        } finally { now.mockRestore(); }
    });
    it('isolates upcoming caches by account and club', async () => {
        const { repository, gateway, cache, users, client, responses, values } = fixture();
        await repository.getUpcomingScreenings();
        users.setUser('user-2');
        responses.get_cineclub_screening = { ...event, participants: [{ ...event.participants[0], user_id: 'user-2' }] };
        expect(await repository.getUpcomingScreenings()).toHaveLength(1);
        expect(values.has('user-1:cineclub:club-a:upcoming')).toBe(true);
        expect(values.has('user-2:cineclub:club-a:upcoming')).toBe(true);
        responses.get_cineclub_screening = { ...responses.get_cineclub_screening as typeof event, club_id: 'club-b' };
        const otherClub = new CineClubCalendarRepository(gateway, cache, users, 'club-b');
        expect((await otherClub.getUpcomingScreenings())[0]?.clubId).toBe('club-b');
        expect(client.from).toHaveBeenCalledTimes(3);
        expect(values.has('user-2:cineclub:club-b:upcoming')).toBe(true);
        users.setUser(null);
        await expect(repository.getUpcomingScreenings()).rejects.toThrow();
    });
    it('rejects an upcoming query that completes after an account change without caching its result', async () => {
        const { repository, gateway, users, cache, client } = fixture();
        let resolve!: (value: { id: string; starts_at: string }[]) => void;
        vi.mocked(gateway.execute).mockImplementationOnce(() => new Promise(done => { resolve = done; }) as never);
        const pending = repository.getUpcomingScreenings();
        await vi.waitFor(() => expect(resolve).toBeTypeOf('function'));
        users.setUser('another-user');
        resolve([{ id: event.id, starts_at: event.starts_at }]);
        await expect(pending).rejects.toThrow('Utente cambiato');
        expect(client.rpc).not.toHaveBeenCalled();
        expect(cache.set).not.toHaveBeenCalled();
    });
    it('rejects upcoming details that complete after an account change', async () => {
        const { repository, client, users, cache } = fixture();
        let resolve!: (value: { data: typeof event; error: null }) => void;
        client.rpc.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
        const pending = repository.getUpcomingScreenings();
        await vi.waitFor(() => expect(resolve).toBeTypeOf('function'));
        users.setUser('another-user');
        resolve({ data: event, error: null });
        await expect(pending).rejects.toThrow('Utente cambiato');
        expect(cache.set).not.toHaveBeenCalled();
    });
    it('maps the invitation-specific calendar and caches only within the user and club', async () => {
        const { repository, responses, client } = fixture();
        responses.list_cineclub_screenings = [event, { ...event, club_id: 'another-club' }];
        const rows = await repository.getScreenings(range);
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ id: 'event-1', clubId: 'club-a', title: '<Film>', myResponse: 'pending', myRespondedAt: null,
            participants: [{ userId: 'user-1', displayName: 'Ada', response: 'pending', respondedAt: null }] });
        await repository.getScreenings(range);
        expect(client.rpc).toHaveBeenCalledExactlyOnceWith('list_cineclub_screenings', { club_id_param: 'club-a', from_param: range.from, to_param: range.to });
    });
    it('refuses malformed records and events from another club', async () => {
        const { repository, responses } = fixture();
        responses.get_cineclub_screening = { ...event, club_id: 'club-b' };
        await expect(repository.getScreening('event-1')).rejects.toThrow('questo club');
        responses.get_cineclub_screening = { ...event, participants: null };
        await expect(repository.getScreening('event-1')).rejects.toThrow('non valido');
    });
    it('normalizes recipients and optional location before the atomic server save', async () => {
        const { repository, client, cache } = fixture();
        await expect(repository.saveScreening(input)).resolves.toBe('event-1');
        expect(client.rpc).toHaveBeenCalledWith('save_cineclub_screening', {
            club_id_param: 'club-a', tmdb_id_param: 550, starts_at_param: event.starts_at, time_zone_param: 'Europe/Rome',
            location_param: 'Cinema', invite_all_param: false, participant_ids_param: ['user-2'], screening_id_param: undefined
        });
        expect(cache.clearNamespace).toHaveBeenCalledWith('cineclub', 'user-1');
    });
    it('checks range, future date, timezone and place before sending invalid data', async () => {
        const { repository, client } = fixture();
        await expect(repository.getScreenings({ from: range.to, to: range.from })).rejects.toThrow('Intervallo');
        await expect(repository.getScreenings({ from: range.from, to: '2037-01-01' })).rejects.toThrow('Intervallo');
        await expect(repository.saveScreening({ ...input, startsAt: '2020-01-01' })).rejects.toThrow('futura');
        await expect(repository.saveScreening({ ...input, timeZone: 'not/a-zone' })).rejects.toThrow('Fuso');
        await expect(repository.saveScreening({ ...input, location: 'x'.repeat(301) })).rejects.toThrow('300');
        expect(client.rpc).not.toHaveBeenCalled();
    });
    it('persists every supported RSVP and cancellation through authorized RPCs', async () => {
        const { repository, client, cache } = fixture();
        for (const response of ['accepted', 'pending', 'declined'] as const) {
            await repository.respondToScreening('event-1', response);
            expect(client.rpc).toHaveBeenLastCalledWith('respond_cineclub_screening', { screening_id_param: 'event-1', response_param: response });
        }
        await repository.cancelScreening('event-1');
        expect(client.rpc).toHaveBeenLastCalledWith('cancel_cineclub_screening', { screening_id_param: 'event-1' });
        expect(cache.clearNamespace).toHaveBeenCalledTimes(4);
    });
    it('keeps cached data on a failed mutation and propagates the server error', async () => {
        const { repository, gateway, cache } = fixture();
        vi.mocked(gateway.execute).mockRejectedValueOnce(new Error('Accesso negato'));
        await expect(repository.saveScreening(input)).rejects.toThrow('Accesso negato');
        expect(cache.clearNamespace).not.toHaveBeenCalled();
    });
    it('does not publish a load that finishes after an account change', async () => {
        const { repository, gateway, users } = fixture();
        let resolve!: (value: typeof event[]) => void;
        vi.mocked(gateway.execute).mockImplementationOnce(() => new Promise(done => { resolve = done; }) as never);
        const pending = repository.getScreenings(range);
        await vi.waitFor(() => expect(resolve).toBeTypeOf('function'));
        users.setUser('another-user'); resolve([event]);
        await expect(pending).rejects.toThrow('Utente cambiato');
    });
    it('requires authentication and binds calendars to the selected club', async () => {
        const { gateway, cache, users, repository } = fixture();
        const directory = new CineClubRepository(gateway, cache, users);
        expect(directory.calendar).toBeNull();
        await directory.forClub('club-b').calendar!.getScreenings(range);
        users.setUser(null);
        await expect(repository.getScreening('event-1')).rejects.toThrow();
    });
});
