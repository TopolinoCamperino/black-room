import type { InjectionKey } from 'vue';
import type {
    FriendDirectoryEntry,
    FriendRequestEntry,
    FriendshipOverview
} from '../../data/repositories/friendship-repository';

export type { FriendDirectoryEntry, FriendRequestEntry, FriendshipOverview };

export interface FriendsDataSource {
    getOverview(): Promise<FriendshipOverview>;
    send(identifier: string): Promise<unknown>;
    respond(id: number | string, action: 'accept' | 'reject'): Promise<unknown>;
    cancel(id: number | string): Promise<unknown>;
    remove(id: number | string): Promise<unknown>;
}

export const FRIENDS_DATA_SOURCE: InjectionKey<FriendsDataSource> =
    Symbol('friends-data-source');
