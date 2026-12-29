import type { Json } from '../../../types/database.generated';
import { RepositoryBase } from './repository-base';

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

function object(value: Json | undefined): { [key: string]: Json | undefined } {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Risposta notifiche non valida');
    return value;
}

function text(value: Json | undefined): string {
    if (typeof value !== 'string') throw new Error('Risposta notifiche non valida');
    return value;
}

function number(value: Json | undefined): number {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('Risposta notifiche non valida');
    return value;
}

function nullableText(value: Json | undefined): string | null {
    return value === null ? null : text(value);
}

function nullableNumber(value: Json | undefined): number | null {
    return value === null ? null : number(value);
}

function kind(value: Json | undefined): NotificationKind {
    switch (value) {
        case 'friend_request': case 'friend_accepted': case 'club_member_joined':
        case 'club_proposal': case 'club_watched': case 'club_review':
        case 'club_screening_invite': case 'club_screening_updated': case 'club_screening_cancelled': case 'club_screening_response':
        case 'club_screening_rating_request': return value;
        default: throw new Error('Tipo di notifica non valido');
    }
}

export class NotificationsRepository extends RepositoryBase {
    async list(options: { beforeId?: number; unreadOnly?: boolean; limit?: number } = {}): Promise<NotificationPage> {
        this.users.require();
        const payload = object(await this.gateway.execute(client => client.rpc('list_notifications', {
            before_id_param: options.beforeId,
            unread_only_param: options.unreadOnly ?? false,
            limit_param: options.limit ?? 30
        })));
        if (!Array.isArray(payload.items)) throw new Error('Risposta notifiche non valida');
        return {
            items: payload.items.map(value => {
                const row = object(value);
                const eventKind = kind(row.kind);
                return {
                    id: number(row.id), kind: eventKind, actorId: nullableText(row.actor_id),
                    actorName: text(row.actor_name), clubId: nullableText(row.club_id), clubName: nullableText(row.club_name),
                    movieId: nullableNumber(row.movie_id), movieTitle: nullableText(row.movie_title),
                    friendshipId: nullableNumber(row.friendship_id), createdAt: text(row.created_at), readAt: nullableText(row.read_at),
                    ...(eventKind.startsWith('club_screening_') ? {
                        screeningId: text(row.screening_id),
                        screeningResponse: row.screening_response === 'accepted' || row.screening_response === 'pending' || row.screening_response === 'declined'
                            ? row.screening_response : null
                    } : {})
                };
            }),
            unreadCount: number(payload.unread_count),
            nextBeforeId: nullableNumber(payload.next_before_id)
        };
    }

    async markRead(id: number): Promise<void> {
        this.users.require();
        await this.gateway.execute(client => client.rpc('mark_notification_read', { notification_id_param: id }));
    }

    async markAllRead(): Promise<void> {
        this.users.require();
        await this.gateway.execute(client => client.rpc('mark_all_notifications_read'));
    }
}
