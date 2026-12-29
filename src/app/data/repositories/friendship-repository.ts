import { CACHE_POLICIES } from '../cache-policies';
import { RepositoryBase } from './repository-base';
import type { Database } from '../../../types/database.generated';
import { ApiError } from '../api-error';

export class FriendRequestError extends Error {
    constructor(readonly reason: 'ambiguous' | 'notFound' | 'existing', message: string) {
        super(message);
        this.name = 'FriendRequestError';
    }
}

export interface FriendDirectoryEntry {
    friendshipId: number;
    userId: string;
    displayName: string;
    email: string;
    avatarData: string | null;
    coverId?: string;
    publicLists: boolean;
    watchlistCount: number;
    watchedCount: number;
    since: string | null;
}

export interface FriendRequestEntry {
    friendshipId: number;
    userId: string;
    displayName: string;
    email: string;
    avatarData: string | null;
    direction: 'received' | 'sent';
    createdAt: string;
}

export interface FriendshipOverview {
    friends: FriendDirectoryEntry[];
    received: FriendRequestEntry[];
    sent: FriendRequestEntry[];
}

type FriendRow = Database['public']['Functions']['get_user_friends']['Returns'][number];
type PendingRow = Database['public']['Functions']['get_pending_requests']['Returns'][number];

export class FriendshipRepository extends RepositoryBase {
    async getFriends(): Promise<{ friends: FriendRow[] }> {
        return this.cached('friendships', 'friends', CACHE_POLICIES.friendships, async () => {
            const userId = this.users.require();
            const friends = await this.gateway.execute(client => client.rpc(
                'get_user_friends',
                { user_uuid: userId }
            ));
            return { friends: friends ?? [] };
        });
    }

    async getPending(): Promise<{ requests: PendingRow[] }> {
        // Older persisted pending entries have no friendship_id for response actions.
        return this.cached('friendships', 'pending:with-id', CACHE_POLICIES.friendships, async () => {
            const userId = this.users.require();
            const requests = await this.gateway.execute(client => client.rpc(
                'get_pending_requests',
                { user_uuid: userId }
            ));
            return { requests: requests ?? [] };
        });
    }

    async getOverview(options: { force?: boolean } = {}): Promise<FriendshipOverview> {
        const userId = this.users.require();
        if (options.force) await this.invalidate('friendships');
        const [friends, received, sent] = await Promise.all([
            this.getFriends(),
            this.getPending(),
            this.gateway.execute(client => client.rpc('get_sent_friend_requests', { user_uuid: userId }))
        ]);
        return {
            friends: friends.friends.map(row => ({
                friendshipId: row.friendship_id, userId: row.friend_id,
                displayName: row.friend_display_name || row.friend_email || 'Utente',
                email: row.friend_email ?? '', avatarData: row.friend_avatar_data ?? null,
                coverId: row.friend_privacy_settings && typeof row.friend_privacy_settings === 'object'
                    && !Array.isArray(row.friend_privacy_settings) && typeof row.friend_privacy_settings.cover_id === 'string'
                    ? row.friend_privacy_settings.cover_id : undefined,
                publicLists: !(row.friend_privacy_settings && typeof row.friend_privacy_settings === 'object'
                    && !Array.isArray(row.friend_privacy_settings) && row.friend_privacy_settings.public_lists === false),
                watchlistCount: Number(row.watchlist_count ?? 0), watchedCount: Number(row.watched_count ?? 0),
                since: row.friendship_date ?? null
            })),
            received: received.requests.map(row => ({
                friendshipId: row.friendship_id, userId: row.requester_id,
                displayName: row.requester_display_name || row.requester_email || 'Utente',
                email: row.requester_email ?? '', avatarData: row.requester_avatar_data ?? null,
                direction: 'received', createdAt: row.request_date
            })),
            sent: (sent ?? []).map(row => ({
                friendshipId: row.friendship_id, userId: row.addressee_id,
                displayName: row.addressee_display_name || row.addressee_email || 'Utente',
                email: row.addressee_email ?? '', avatarData: row.addressee_avatar_data ?? null,
                direction: 'sent', createdAt: row.request_date
            }))
        };
    }

    async cancelRequest(id: number | string): Promise<void> {
        this.users.require();
        await this.gateway.execute(client => client.rpc('cancel_friend_request', { friendship_id_param: Number(id) }));
        await this.invalidate('friendships');
    }

    async send(identifier: string): Promise<unknown> {
        const rows = await this.gateway.execute(client => client.rpc('send_friend_request', {
            // Preserve the RPC parameter for existing clients; it accepts either identifier.
            addressee_email: identifier.trim()
        })).catch(error => {
            const payload = error instanceof ApiError ? error.payload : null;
            const code = payload && typeof payload === 'object' && 'code' in payload ? payload.code : null;
            const reason = code === 'P0003' ? 'ambiguous' : code === 'P0002' ? 'notFound' : code === '23505' ? 'existing' : null;
            if (reason) throw new FriendRequestError(reason, error.message);
            throw error;
        });
        const created = rows?.[0] ?? null;
        await this.invalidate('friendships');
        return {
            message: 'Richiesta di amicizia inviata',
            friendship: created ? {
                id: created.friendship_id,
                requester_id: created.requester_id,
                addressee_id: created.addressee_id,
                status: created.friendship_status,
                created_at: created.request_date
            } : null
        };
    }

    async respond(friendshipId: string | number, action: string): Promise<unknown> {
        if (!['accept', 'reject'].includes(action)) throw new Error('Azione non valida');
        const userId = this.users.require();
        const friendship = await this.gateway.execute(client => client
            .from('friendships')
            .update({ status: action === 'accept' ? 'accepted' : 'rejected' })
            .eq('id', Number(friendshipId))
            .eq('addressee_id', userId)
            .eq('status', 'pending')
            .select('*')
            .single());
        await this.invalidate('friendships');
        return {
            message: action === 'accept' ? 'Richiesta accettata' : 'Richiesta rifiutata',
            friendship
        };
    }

    async remove(friendshipId: string | number): Promise<unknown> {
        const removed = await this.gateway.execute<Array<{ id: number }>>(client => client
            .from('friendships')
            .delete()
            .eq('id', Number(friendshipId))
            .select('id'));
        if (!removed?.length) throw new Error('Amicizia non trovata o non rimovibile');
        await this.invalidate('friendships');
        return { message: 'Amicizia rimossa' };
    }

    async check(userId: string): Promise<unknown> {
        const currentUserId = this.users.require();
        const areFriends = await this.gateway.execute(client => client.rpc('are_friends', {
            user1_uuid: currentUserId,
            user2_uuid: userId
        }));
        return { areFriends: areFriends ?? false };
    }

    async getFriendMovies(friendId: string): Promise<unknown> {
        return this.cached(
            'friendships',
            `movies:${friendId}`,
            CACHE_POLICIES.friendships,
            async () => {
                const rows = await this.gateway.execute(client => client.rpc(
                    'get_friend_movies',
                    { friend_uuid: friendId }
                ));
                const movies = (rows ?? []).map(item => ({
                    id: item.movie_id,
                    title: item.title,
                    originalTitle: item.original_title,
                    overview: item.overview,
                    releaseDate: item.release_date,
                    runtime: item.runtime,
                    rating: item.movie_rating,
                    posterPath: item.poster_path,
                    backdropPath: item.backdrop_path,
                    genres: item.genres,
                    status: item.list_status,
                    userRating: item.user_rating,
                    watchDate: item.watch_date,
                    review: item.review,
                    platform: item.platform
                }));
                return { movies };
            }
        );
    }
}
