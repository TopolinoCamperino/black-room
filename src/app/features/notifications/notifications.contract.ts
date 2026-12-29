import type { InjectionKey } from 'vue';

export type NotificationKind = 'friend_request' | 'friend_accepted' | 'club_member_joined'
    | 'club_proposal' | 'club_watched' | 'club_review' | 'club_screening_invite' | 'club_screening_updated'
    | 'club_screening_cancelled' | 'club_screening_response' | 'club_screening_rating_request';

export interface AppNotification {
    id: number;
    kind: NotificationKind;
    actorId: string | null;
    actorName: string;
    clubId: string | null;
    clubName: string | null;
    movieId: number | null;
    movieTitle: string | null;
    friendshipId: number | null;
    screeningId?: string | null;
    screeningResponse?: 'accepted' | 'pending' | 'declined' | null;
    createdAt: string;
    readAt: string | null;
}

export interface NotificationPage {
    items: AppNotification[];
    unreadCount: number;
    nextBeforeId: number | null;
}

export interface NotificationsDataSource {
    list(options?: { beforeId?: number; unreadOnly?: boolean; limit?: number }): Promise<NotificationPage>;
    markRead(id: number): Promise<void>;
    markAllRead(): Promise<void>;
}

export const NOTIFICATIONS_DATA_SOURCE: InjectionKey<NotificationsDataSource> = Symbol('NotificationsDataSource');
export const SOCIAL_DATA_CHANGED_EVENT = 'movietracker:social-changed';
export const NOTIFICATION_FEED_CHANGED_EVENT = 'movietracker:notifications-changed';
