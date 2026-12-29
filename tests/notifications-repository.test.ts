import { describe, expect, it, vi } from 'vitest';
import { NotificationsRepository } from '../src/app/data/repositories/notifications-repository';
import { FriendRequestError, FriendshipRepository } from '../src/app/data/repositories/friendship-repository';
import { ApiError } from '../src/app/data/api-error';
import type { DataGateway } from '../src/app/data/contracts';
import type { UserScopedCache } from '../src/app/cache/cache.contract';
import { UserContext } from '../src/app/data/user-context';

const notification = {
    id: 42, kind: 'club_review', actor_id: 'friend-1', actor_name: 'Ada',
    club_id: 'club-1', club_name: 'Cinema', movie_id: 123, movie_title: 'Film',
    friendship_id: null, created_at: '2026-10-26T10:00:00Z', read_at: null
};

function fixture() {
    const values = new Map<string, unknown>();
    const cache = {
        get: vi.fn(async (namespace: string, key: string, userId: string) => values.get(`${userId}:${namespace}:${key}`) ?? null),
        set: vi.fn(async (entry: { namespace: string; key: string; userId: string; value: unknown }) => {
            values.set(`${entry.userId}:${entry.namespace}:${entry.key}`, entry.value);
        }),
        clearNamespace: vi.fn(async (namespace: string, userId: string) => {
            for (const key of values.keys()) if (key.startsWith(`${userId}:${namespace}:`)) values.delete(key);
        })
    } as unknown as UserScopedCache;
    const responses: Record<string, unknown> = {
        list_notifications: { items: [notification], unread_count: 17, next_before_id: 42 },
        mark_notification_read: null, mark_all_notifications_read: null, cancel_friend_request: null,
        get_user_friends: [{
            friendship_id: 9, friend_id: 'friend-1', friend_display_name: 'Ada', friend_email: 'ada@test',
            friend_avatar_data: null, friend_privacy_settings: { public_lists: false, cover_id: 'neon' },
            friendship_date: '2026-10-01', watchlist_count: 0, watched_count: 0
        }],
        get_pending_requests: [{
            friendship_id: 10, requester_id: 'friend-2', requester_display_name: 'Bob',
            requester_email: 'bob@test', requester_avatar_data: 'avatar', request_date: '2026-10-25'
        }],
        get_sent_friend_requests: [{
            friendship_id: 11, addressee_id: 'friend-3', addressee_display_name: '',
            addressee_email: 'cara@test', addressee_avatar_data: null, request_date: '2026-10-26'
        }]
    };
    let failure: Error | null = null;
    const client = {
        rpc: vi.fn(async (name: string) => ({ data: responses[name], error: failure })),
        from: vi.fn(() => { throw new Error('Unexpected direct table access'); })
    };
    const gateway = {
        execute: vi.fn(async (operation) => {
            const result = await operation(client as never);
            if (result.error) throw result.error;
            return result.data;
        }) as DataGateway['execute']
    } as DataGateway;
    const users = new UserContext();
    users.setUser('user-1');
    return {
        notifications: new NotificationsRepository(gateway, cache, users),
        friendships: new FriendshipRepository(gateway, cache, users),
        client, cache, users, responses, fail: (error: Error) => { failure = error; }
    };
}

describe('NotificationsRepository', () => {
    it.each(['club_screening_invite', 'club_screening_updated', 'club_screening_cancelled', 'club_screening_response', 'club_screening_rating_request'])('maps invitation-scoped screening metadata for %s', async kind => {
        const { notifications, responses } = fixture();
        responses.list_notifications = { items: [{ ...notification, kind, screening_id: 'screening-42', screening_response: kind === 'club_screening_response' ? 'declined' : null }], unread_count: 1, next_before_id: null };
        const page = await notifications.list();
        expect(page.items[0]).toMatchObject({ kind, screeningId: 'screening-42', screeningResponse: kind === 'club_screening_response' ? 'declined' : null });
    });
    it('maps persisted events and preserves the server total and cursor', async () => {
        const { notifications, client, cache } = fixture();
        await expect(notifications.list({ beforeId: 50, unreadOnly: true, limit: 5 })).resolves.toEqual({
            items: [{
                id: 42, kind: 'club_review', actorId: 'friend-1', actorName: 'Ada', clubId: 'club-1',
                clubName: 'Cinema', movieId: 123, movieTitle: 'Film', friendshipId: null,
                createdAt: '2026-10-26T10:00:00Z', readAt: null
            }], unreadCount: 17, nextBeforeId: 42
        });
        expect(client.rpc).toHaveBeenCalledWith('list_notifications', {
            before_id_param: 50, unread_only_param: true, limit_param: 5
        });
        await notifications.list();
        expect(client.rpc).toHaveBeenCalledTimes(2);
        expect(cache.get).not.toHaveBeenCalled();
    });

    it('reads again after user switches and never supplies a recipient selected by the client', async () => {
        const { notifications, users, responses, client } = fixture();
        await notifications.list();
        users.setUser('user-2');
        responses.list_notifications = { items: [], unread_count: 0, next_before_id: null };
        await expect(notifications.list()).resolves.toEqual({ items: [], unreadCount: 0, nextBeforeId: null });
        expect(client.rpc).toHaveBeenLastCalledWith('list_notifications', {
            before_id_param: undefined, unread_only_param: false, limit_param: 30
        });
    });

    it('marks reads only through ownership-checked RPCs and propagates denial', async () => {
        const { notifications, client, fail } = fixture();
        await notifications.markRead(42);
        await notifications.markAllRead();
        expect(client.rpc).toHaveBeenNthCalledWith(1, 'mark_notification_read', { notification_id_param: 42 });
        expect(client.rpc).toHaveBeenNthCalledWith(2, 'mark_all_notifications_read');
        fail(new Error('Notifica non disponibile'));
        await expect(notifications.markRead(99)).rejects.toThrow('Notifica non disponibile');
        expect(client.from).not.toHaveBeenCalled();
    });

    it('requires login for every operation and rejects malformed kinds', async () => {
        const { notifications, users, responses, client } = fixture();
        responses.list_notifications = { items: [{ ...notification, kind: 'unexpected' }], unread_count: 1, next_before_id: null };
        await expect(notifications.list()).rejects.toThrow('Tipo di notifica non valido');
        users.setUser(null);
        await expect(notifications.list()).rejects.toThrow('login');
        await expect(notifications.markRead(42)).rejects.toThrow('login');
        await expect(notifications.markAllRead()).rejects.toThrow('login');
        expect(client.rpc).toHaveBeenCalledTimes(1);
    });
});

describe('FriendshipRepository overview', () => {
    it.each([' Cinema Night ', ' friend@example.test '])('sends either identifier through the compatible RPC: %s', async identifier => {
        const { friendships, client, cache, responses } = fixture();
        responses.send_friend_request = [{ friendship_id: 99, requester_id: 'user-1', addressee_id: 'friend-1', friendship_status: 'pending', request_date: '2026-10-26' }];
        await expect(friendships.send(identifier)).resolves.toHaveProperty('friendship.id', 99);
        expect(client.rpc).toHaveBeenCalledWith('send_friend_request', { addressee_email: identifier.trim() });
        expect(cache.clearNamespace).toHaveBeenCalledWith('friendships', 'user-1');
    });

    it.each([['P0003', 'ambiguous'], ['P0002', 'notFound'], ['23505', 'existing']] as const)('maps %s to an invite error without invalidating successful cached data', async (code, reason) => {
        const { friendships, cache, fail } = fixture();
        fail(new ApiError('request error', 400, { code }));
        const error = await friendships.send('Cinema').catch(cause => cause);
        expect(error).toBeInstanceOf(FriendRequestError);
        expect(error.reason).toBe(reason);
        expect(cache.clearNamespace).not.toHaveBeenCalled();
    });
    it('normalizes friends and both request directions while preserving legacy envelopes', async () => {
        const { friendships } = fixture();
        const overview = await friendships.getOverview();
        expect(overview.friends).toEqual([{
            friendshipId: 9, userId: 'friend-1', displayName: 'Ada', email: 'ada@test', avatarData: null,
            coverId: 'neon', publicLists: false, watchlistCount: 0, watchedCount: 0, since: '2026-10-01'
        }]);
        expect(overview.received[0]).toMatchObject({ friendshipId: 10, userId: 'friend-2', direction: 'received' });
        expect(overview.sent[0]).toMatchObject({ friendshipId: 11, userId: 'friend-3', displayName: 'cara@test', direction: 'sent' });
        await expect(friendships.getPending()).resolves.toHaveProperty('requests.0.requester_id', 'friend-2');
        await expect(friendships.getFriends()).resolves.toHaveProperty('friends.0.friend_id', 'friend-1');
    });

    it('force refresh invalidates the current user cache and requests use the current identity', async () => {
        const { friendships, cache, users, responses, client } = fixture();
        await friendships.getOverview();
        responses.get_pending_requests = [];
        expect((await friendships.getOverview()).received).toHaveLength(1);
        expect((await friendships.getOverview({ force: true })).received).toEqual([]);
        expect(cache.clearNamespace).toHaveBeenCalledWith('friendships', 'user-1');
        users.setUser('user-2');
        await friendships.getOverview();
        expect(client.rpc).toHaveBeenCalledWith('get_pending_requests', { user_uuid: 'user-2' });
        expect(client.rpc).toHaveBeenCalledWith('get_sent_friend_requests', { user_uuid: 'user-2' });
    });

    it('cancels only through the server RPC, invalidating cache after success', async () => {
        const { friendships, client, cache, fail } = fixture();
        await friendships.cancelRequest('11');
        expect(client.rpc).toHaveBeenCalledWith('cancel_friend_request', { friendship_id_param: 11 });
        expect(cache.clearNamespace).toHaveBeenCalledTimes(1);
        fail(new Error('Richiesta non annullabile'));
        await expect(friendships.cancelRequest(12)).rejects.toThrow('non annullabile');
        expect(cache.clearNamespace).toHaveBeenCalledTimes(1);
        expect(client.from).not.toHaveBeenCalled();
    });
});
