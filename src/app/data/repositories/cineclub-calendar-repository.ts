import { RepositoryBase } from './repository-base';
import { CACHE_POLICIES } from '../cache-policies';
import type { DataGateway } from '../contracts';
import type { UserScopedCache } from '../../cache/cache.contract';
import type { UserContext } from '../user-context';
import type { CineClubCalendarDataSource, CineClubScreening, CineClubScreeningInput, CineClubScreeningResponse } from './cineclub-calendar-types';

function record(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Evento CineClub non valido');
    return value as Record<string, unknown>;
}
function text(value: unknown): string {
    if (typeof value !== 'string') throw new Error('Evento CineClub non valido');
    return value;
}
function identifier(value: unknown): string {
    const id = text(value).trim();
    if (!id || id.length > 128) throw new Error('Identificativo evento non valido');
    return id;
}
function timestamp(value: unknown): string {
    const date = text(value);
    if (!Number.isFinite(Date.parse(date))) throw new Error('Data evento non valida');
    return date;
}
function response(value: unknown): CineClubScreeningResponse {
    if (value !== 'accepted' && value !== 'pending' && value !== 'declined') throw new Error('Risposta di partecipazione non valida');
    return value;
}
function screening(value: unknown): CineClubScreening {
    const row = record(value);
    if (!Array.isArray(row.participants) || !Number.isSafeInteger(row.tmdb_id) || Number(row.tmdb_id) <= 0
        || !Number.isSafeInteger(row.revision) || Number(row.revision) <= 0
        || (row.status !== 'scheduled' && row.status !== 'cancelled')
        || typeof row.can_manage !== 'boolean' || typeof row.invite_all !== 'boolean') {
        throw new Error('Evento CineClub non valido');
    }
    return {
        id: identifier(row.id), clubId: identifier(row.club_id), tmdbId: Number(row.tmdb_id),
        title: text(row.title), posterPath: row.poster_path === null ? null : text(row.poster_path),
        createdBy: identifier(row.created_by), creatorName: text(row.creator_name),
        startsAt: timestamp(row.starts_at), timeZone: text(row.time_zone),
        location: row.location === null ? null : text(row.location), inviteAll: row.invite_all,
        status: row.status, revision: Number(row.revision), createdAt: timestamp(row.created_at), updatedAt: timestamp(row.updated_at),
        myResponse: response(row.my_response), myRespondedAt: row.my_responded_at === null ? null : timestamp(row.my_responded_at),
        canManage: row.can_manage,
        participants: row.participants.map(value => {
            const participant = record(value);
            return { userId: identifier(participant.user_id), displayName: text(participant.display_name),
                response: response(participant.response), respondedAt: participant.responded_at === null ? null : timestamp(participant.responded_at) };
        })
    };
}

export class CineClubCalendarRepository extends RepositoryBase implements CineClubCalendarDataSource {
    constructor(gateway: DataGateway, cache: UserScopedCache, users: UserContext, private readonly clubId: string) {
        super(gateway, cache, users);
    }

    private assertUser(userId: string): void {
        if (this.users.current() !== userId) throw new Error('Utente cambiato durante il caricamento del calendario');
    }

    async getUpcomingScreenings(tmdbIds?: number[]): Promise<CineClubScreening[]> {
        const userId = this.users.require();
        if (tmdbIds !== undefined && (!Array.isArray(tmdbIds)
            || tmdbIds.some(id => !Number.isSafeInteger(id) || id <= 0))) throw new Error('Film non valido');
        const movieIds = tmdbIds === undefined ? undefined : [...new Set(tmdbIds)].sort((a, b) => a - b);
        if (movieIds?.length === 0) return [];
        const key = movieIds === undefined ? `${this.clubId}:upcoming` : `${this.clubId}:upcoming:movies:${movieIds.join(',')}`;
        const result = await this.cached('cineclub', key, CACHE_POLICIES.cineClub, async () => {
            this.assertUser(userId);
            const from = new Date().toISOString();
            const rows: unknown[] = [];
            let offset = 0;
            do {
                const page = await this.gateway.execute(client => {
                    const query = client.from('cineclub_screenings')
                        .select('id, starts_at, cineclub_screening_participants!inner(user_id)')
                        .eq('club_id', this.clubId)
                        .eq('status', 'scheduled')
                        .eq('cineclub_screening_participants.user_id', userId)
                        .gt('starts_at', from)
                        .order('starts_at', { ascending: true })
                        .order('id', { ascending: true });
                    return movieIds === undefined ? query.limit(6)
                        : query.in('tmdb_id', movieIds).range(offset, offset + 499);
                });
                this.assertUser(userId);
                if (!Array.isArray(page)) throw new Error('Calendario CineClub non valido');
                rows.push(...page);
                offset += page.length;
                // Continue until empty, including when the server caps pages below the requested size.
                if (movieIds === undefined || page.length === 0) break;
            } while (movieIds !== undefined);
            this.assertUser(userId);
            const events = await Promise.all(rows.map(row => {
                this.assertUser(userId);
                return this.getScreening(identifier(record(row).id));
            }));
            this.assertUser(userId);
            return events;
        });
        this.assertUser(userId);
        return result.filter(event => event.clubId === this.clubId && event.status === 'scheduled'
            && (movieIds === undefined || movieIds.includes(event.tmdbId))
            && Date.parse(event.startsAt) > Date.now()
            && event.participants.some(participant => participant.userId === userId))
            .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id))
            .slice(0, movieIds === undefined ? 6 : undefined);
    }

    async getScreenings(range: { from: string; to: string }): Promise<CineClubScreening[]> {
        const userId = this.users.require();
        const from = timestamp(range.from);
        const to = timestamp(range.to);
        const duration = Date.parse(to) - Date.parse(from);
        if (duration <= 0 || duration > 370 * 86_400_000) throw new Error('Intervallo calendario non valido');
        const result = await this.cached('cineclub', `${this.clubId}:calendar:${from}:${to}`, CACHE_POLICIES.cineClub, async () => {
            this.assertUser(userId);
            const rows = await this.gateway.execute(client => client.rpc('list_cineclub_screenings', {
                club_id_param: this.clubId, from_param: from, to_param: to
            }));
            this.assertUser(userId);
            if (!Array.isArray(rows)) throw new Error('Calendario CineClub non valido');
            return rows.map(screening).filter(event => event.clubId === this.clubId);
        });
        this.assertUser(userId);
        return result;
    }

    async getScreening(id: string): Promise<CineClubScreening> {
        const userId = this.users.require();
        const screeningId = identifier(id);
        const result = await this.cached('cineclub', `${this.clubId}:screening:${screeningId}`, CACHE_POLICIES.cineClub, async () => {
            this.assertUser(userId);
            const row = await this.gateway.execute(client => client.rpc('get_cineclub_screening', { screening_id_param: screeningId }));
            this.assertUser(userId);
            const result = screening(row);
            if (result.clubId !== this.clubId) throw new Error('Evento non disponibile in questo club');
            return result;
        });
        this.assertUser(userId);
        return result;
    }

    async saveScreening(input: CineClubScreeningInput): Promise<string> {
        const userId = this.users.require();
        if (!Number.isSafeInteger(input.tmdbId) || input.tmdbId <= 0) throw new Error('Film non valido');
        const startsAt = timestamp(input.startsAt);
        if (Date.parse(startsAt) <= Date.now()) throw new Error('Scegli una data futura');
        try { new Intl.DateTimeFormat('it', { timeZone: input.timeZone }); }
        catch { throw new Error('Fuso orario non valido'); }
        const location = input.location?.trim() || null;
        if (location && location.length > 300) throw new Error('Il luogo può contenere al massimo 300 caratteri');
        const id = await this.gateway.execute(client => client.rpc('save_cineclub_screening', {
            club_id_param: this.clubId, tmdb_id_param: input.tmdbId, starts_at_param: startsAt,
            time_zone_param: input.timeZone, location_param: location ?? undefined,
            invite_all_param: input.inviteAll, participant_ids_param: [...new Set(input.participantIds.map(identifier))],
            screening_id_param: input.id ? identifier(input.id) : undefined
        }));
        this.assertUser(userId);
        await this.invalidate('cineclub');
        return identifier(id);
    }

    async respondToScreening(id: string, nextResponse: CineClubScreeningResponse): Promise<void> {
        const userId = this.users.require();
        await this.gateway.execute(client => client.rpc('respond_cineclub_screening', {
            screening_id_param: identifier(id), response_param: response(nextResponse)
        }));
        this.assertUser(userId);
        await this.invalidate('cineclub');
    }

    async cancelScreening(id: string): Promise<void> {
        const userId = this.users.require();
        await this.gateway.execute(client => client.rpc('cancel_cineclub_screening', { screening_id_param: identifier(id) }));
        this.assertUser(userId);
        await this.invalidate('cineclub');
    }
}
