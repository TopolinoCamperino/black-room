import { CACHE_POLICIES } from '../cache-policies';
import { ApiError } from '../api-error';
import type { UserScopedCache } from '../../cache/cache.contract';
import type { DataGateway } from '../contracts';
import type { UserContext } from '../user-context';
import type { Database } from '../../../types/database.generated';
import { RepositoryBase } from './repository-base';
import { CineClubCalendarRepository } from './cineclub-calendar-repository';

type JsonObject = Record<string, unknown>;
type ProposalRow = Database['public']['Tables']['cineclub_proposals']['Row'];
type WatchedRow = Database['public']['Tables']['cineclub_watched_films']['Row'];
type FilmRatingRow = Database['public']['Tables']['cineclub_film_ratings']['Row'];

// Legacy values remain in the stored schema; current preference writes accept only 'like'.
export type CineClubVoteType = 'like' | 'neutral' | 'dislike';

export interface CineClubSummary {
    id: string;
    name: string;
    inviteCode: string;
    createdBy: string | null;
    role: 'admin' | 'member';
    joinedAt: string;
}

export interface CineClubMembership {
    isMember: boolean;
    clubs?: CineClubSummary[];
}

export interface CineClubMovieStatus {
    clubId: string;
    clubName: string;
    proposed: boolean;
    watched: boolean;
}

export interface CineClubDashboardMember {
    userId: string;
    displayName: string;
    sessionCount: number;
    role: 'admin' | 'member';
}

export interface CineClubDashboardFilm {
    tmdbId: number;
    title: string;
    posterPath: string | null;
    avgRating: number;
    ratingCount: number;
}

export interface CineClubDashboard {
    members: CineClubDashboardMember[];
    topFilms: CineClubDashboardFilm[];
    daVedereCount: number;
    vistiCount: number;
}

export interface CineClubUserFilm {
    tmdbId: number;
    title: string;
    posterPath: string | null;
}

export interface CineClubUser {
    userId: string;
    displayName: string;
    films: CineClubUserFilm[];
    role: 'admin' | 'member';
}

export interface CineClubProposal {
    id: string;
    tmdbId: number;
    title: string;
    posterPath: string | null;
    proposedBy: string | null;
    proposedAt: string | null;
    votes: Record<CineClubVoteType, number>;
    voters: Record<CineClubVoteType, string[]>;
    myVote: CineClubVoteType | null;
}

export interface CineClubWatchedFilm {
    id: string;
    tmdbId: number;
    title: string;
    posterPath: string | null;
    watchDate: string;
    avgRating: number | null;
    ratingCount: number;
}

export interface CineClubFilmRating {
    userId: string;
    displayName: string;
    rating: number;
    review: string | null;
}

export type CineClubFilmParticipant = Omit<CineClubFilmRating, 'rating'> & { rating: number | null };

export interface CineClubFilmRatings {
    tmdbId: number;
    title: string;
    posterPath: string | null;
    watchDate: string;
    avgRating: number | null;
    ratings: CineClubFilmRating[];
    participants?: CineClubFilmParticipant[];
}

export interface CineClubFilmScreening {
    id: string;
    startsAt: string;
    timeZone: string;
    attendees: (Omit<CineClubFilmParticipant, 'displayName'> & { displayName: string | null })[];
}

export interface CineClubMutationResponse {
    data: JsonObject;
    status: number;
}

function positiveInteger(value: unknown, field: string): number {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) throw new Error(`${field} non valido`);
    return parsed;
}

export class CineClubRepository extends RepositoryBase {
    readonly calendar: CineClubCalendarRepository | null;
    constructor(
        gateway: DataGateway,
        cache: UserScopedCache,
        users: UserContext,
        private readonly clubId: string | null = null
    ) {
        super(gateway, cache, users);
        this.calendar = clubId ? new CineClubCalendarRepository(gateway, cache, users, clubId) : null;
    }

    forClub(clubId: string): CineClubRepository {
        const id = String(clubId ?? '').trim();
        if (!id) throw new Error('Club non selezionato');
        return new CineClubRepository(this.gateway, this.cache, this.users, id);
    }

    private requireClubId(): string {
        if (!this.clubId) throw new Error('Club non selezionato');
        return this.clubId;
    }

    private cacheKey(key: string): string {
        return `${this.requireClubId()}:${key}`;
    }

    private normalizeClub(row: Record<string, unknown>): CineClubSummary {
        return {
            id: String(row.id ?? ''),
            name: String(row.name ?? ''),
            inviteCode: String(row.invite_code ?? row.inviteCode ?? ''),
            createdBy: typeof row.created_by === 'string' ? row.created_by : null,
            role: row.role === 'admin' ? 'admin' : 'member',
            joinedAt: String(row.joined_at ?? row.joinedAt ?? '')
        };
    }

    async listClubs(): Promise<CineClubSummary[]> {
        const rows = await this.gateway.execute(client => client.rpc('get_my_cineclubs'));
        return rows.map(row => this.normalizeClub(row as unknown as Record<string, unknown>));
    }

    async getListedMovieIds(tmdbIds: number[]): Promise<Set<number>> {
        const userId = this.users.require();
        if (tmdbIds.length === 0) return new Set();

        // RLS scopes both lists to clubs the current user belongs to.
        const [proposals, watched] = await Promise.all([
            this.gateway.execute<Array<{ tmdb_id: number }>>(client => client
                .from('cineclub_proposals')
                .select('tmdb_id, cineclub_votes!inner()')
                .eq('cineclub_votes.vote_type', 'like')
                .in('tmdb_id', tmdbIds)),
            this.gateway.execute<Array<{ tmdb_id: number }>>(client => client
                .from('cineclub_watched_films')
                .select('tmdb_id')
                .in('tmdb_id', tmdbIds))
        ]);
        if (this.users.current() !== userId) throw new Error('Utente cambiato durante il caricamento');
        return new Set([...proposals, ...watched].map(row => row.tmdb_id));
    }

    async getMovieStatuses(tmdbId: string | number): Promise<CineClubMovieStatus[]> {
        const numericId = positiveInteger(tmdbId, 'tmdb_id');
        const userId = this.users.require();
        const assertCurrentUser = () => {
            if (this.users.current() !== userId) throw new Error('Utente cambiato durante il caricamento');
        };
        const statuses = await this.cached('cineclub', `active-movie-statuses:${numericId}`, CACHE_POLICIES.cineClub, async () => {
            assertCurrentUser();
            const clubs = await this.listClubs();
            assertCurrentUser();
            if (clubs.length === 0) return [];
            const clubIds = clubs.map(club => club.id);
            const [proposals, ratings] = await Promise.all([
                this.gateway.execute(client => client
                    .from('cineclub_proposals')
                    .select('club_id, cineclub_votes!inner(vote_type)')
                    .eq('cineclub_votes.vote_type', 'like')
                    .eq('tmdb_id', numericId)
                    .in('club_id', clubIds)),
                this.gateway.execute(client => client
                    .from('cineclub_film_ratings')
                    .select('club_id')
                    .eq('tmdb_id', numericId)
                    .eq('user_id', userId)
                    .in('club_id', clubIds))
            ]);
            assertCurrentUser();
            const proposedClubs = new Set(proposals.map(row => row.club_id));
            const watchedClubs = new Set(ratings.map(row => row.club_id));
            return clubs.flatMap(club => {
                const proposed = proposedClubs.has(club.id);
                const watched = watchedClubs.has(club.id);
                return proposed || watched ? [{ clubId: club.id, clubName: club.name, proposed, watched }] : [];
            });
        });
        // RepositoryBase captures the cache owner, but does not guard a pending read against auth changes.
        assertCurrentUser();
        return statuses;
    }

    async createClub(name: string): Promise<CineClubSummary> {
        const trimmed = String(name ?? '').trim();
        if (!trimmed) throw new Error('Nome club obbligatorio');
        const row = await this.gateway.execute(client => client.rpc('create_cineclub', { name_param: trimmed }));
        return this.normalizeClub(row as unknown as Record<string, unknown>);
    }

    async getMembership(): Promise<CineClubMembership> {
        const clubs = await this.listClubs();
        return { isMember: clubs.length > 0, clubs };
    }

    async join(code: string): Promise<CineClubSummary> {
        const result = await this.gateway.invoke<JsonObject>('cineclub-join', {
            body: { code: code.trim() }
        });
        await this.invalidate('cineclub');
        return this.normalizeClub((result.club ?? result) as Record<string, unknown>);
    }

    async getDashboard(): Promise<CineClubDashboard> {
        const clubId = this.requireClubId();
        return this.cached('cineclub', this.cacheKey('dashboard-active-proposals'), CACHE_POLICIES.cineClub, async () => {
            const [membersData, ratingsData, watchedData, proposalsMeta] = await Promise.all([
                this.gateway.execute(client => client.rpc('get_cineclub_members', { club_id_param: clubId })),
                this.gateway.execute(client => client
                    .from('cineclub_film_ratings')
                    .select('user_id, tmdb_id, title, poster_path, rating')
                    .eq('club_id', clubId)),
                this.gateway.execute(client => client
                    .from('cineclub_watched_films')
                    .select('tmdb_id, watch_date')
                    .eq('club_id', clubId)),
                this.gateway.executeWithMeta(client => client
                    .from('cineclub_proposals')
                    .select('id, cineclub_votes!inner(vote_type)', { count: 'exact', head: true })
                    .eq('cineclub_votes.vote_type', 'like')
                    .eq('club_id', clubId))
            ]);
            const dates = new Map(watchedData.map(row => [row.tmdb_id, row.watch_date]));
            const memberDates = new Map<string, Set<string>>();
            const filmRatings = new Map<number, {
                tmdbId: number;
                title: string;
                posterPath: string | null;
                ratings: number[];
            }>();
            for (const rating of ratingsData) {
                const date = dates.get(rating.tmdb_id);
                if (date) {
                    const set = memberDates.get(rating.user_id) ?? new Set<string>();
                    set.add(date);
                    memberDates.set(rating.user_id, set);
                }
                if (rating.rating === null) continue;
                const film = filmRatings.get(rating.tmdb_id) ?? {
                    tmdbId: rating.tmdb_id,
                    title: rating.title,
                    posterPath: rating.poster_path,
                    ratings: []
                };
                film.ratings.push(rating.rating);
                filmRatings.set(rating.tmdb_id, film);
            }
            const members = membersData.map(member => ({
                userId: member.user_id,
                displayName: member.display_name || 'Membro',
                sessionCount: memberDates.get(member.user_id)?.size ?? 0,
                role: member.role === 'admin' ? 'admin' as const : 'member' as const
            }));
            const topFilms = [...filmRatings.values()].map(film => ({
                tmdbId: film.tmdbId,
                title: film.title,
                posterPath: film.posterPath,
                avgRating: Number((film.ratings.reduce((a, b) => a + b, 0) / film.ratings.length).toFixed(2)),
                ratingCount: film.ratings.length
            })).sort((a, b) => b.avgRating - a.avgRating).slice(0, 10);
            return {
                members,
                topFilms,
                daVedereCount: proposalsMeta.count ?? 0,
                vistiCount: watchedData.length
            };
        });
    }

    async getUsers(): Promise<CineClubUser[]> {
        const clubId = this.requireClubId();
        return this.cached('cineclub', this.cacheKey('users'), CACHE_POLICIES.cineClub, async () => {
            const [members, ratings, watched] = await Promise.all([
                this.gateway.execute(client => client.rpc('get_cineclub_members', { club_id_param: clubId })),
                this.gateway.execute(client => client
                    .from('cineclub_film_ratings')
                    .select('user_id, tmdb_id, rated_at')
                    .eq('club_id', clubId)
                    .order('rated_at', { ascending: false })),
                this.gateway.execute(client => client
                    .from('cineclub_watched_films')
                    .select('tmdb_id, title, poster_path')
                    .eq('club_id', clubId))
            ]);
            const films = new Map(watched.map(film => [film.tmdb_id, film]));
            return members.map(member => ({
                userId: member.user_id,
                displayName: member.display_name || 'Membro',
                role: member.role === 'admin' ? 'admin' as const : 'member' as const,
                films: ratings
                    .filter(rating => rating.user_id === member.user_id && films.has(rating.tmdb_id))
                    .map(rating => {
                        const film = films.get(rating.tmdb_id)!;
                        return {
                            tmdbId: rating.tmdb_id,
                            title: film.title,
                            posterPath: film.poster_path
                        };
                    })
            }));
        });
    }

    async getProposals(): Promise<CineClubProposal[]> {
        const clubId = this.requireClubId();
        const proposals = await this.cached('cineclub', this.cacheKey('proposals'), CACHE_POLICIES.cineClub, async () => {
            const currentUser = this.users.require();
            const [proposals, votes, members] = await Promise.all([
                this.gateway.execute(client => client
                    .from('cineclub_proposals')
                    .select('id, tmdb_id, title, poster_path, proposed_by, proposed_at')
                    .eq('club_id', clubId)
                    .order('proposed_at', { ascending: false })),
                this.gateway.execute(client => client
                    .from('cineclub_votes')
                    .select('proposal_id, user_id, vote_type')
                    .eq('club_id', clubId)),
                this.gateway.execute(client => client.rpc('get_cineclub_members', { club_id_param: clubId }))
            ]);
            const names = new Map(members.map(member => [
                member.user_id,
                member.display_name || 'Membro'
            ]));
            return proposals.map(proposal => {
                // Historical neutral/negative votes are not preferences in the like-only system.
                const proposalVotes = votes.filter(vote => vote.proposal_id === proposal.id && vote.vote_type === 'like');
            const counts: Record<CineClubVoteType, number> = { like: 0, dislike: 0, neutral: 0 };
            const voters: Record<CineClubVoteType, string[]> = { like: [], dislike: [], neutral: [] };
            let myVote: CineClubVoteType | null = null;
            for (const vote of proposalVotes) {
                    if (vote.vote_type in counts) {
                        const voteType = vote.vote_type as CineClubVoteType;
                        counts[voteType] += 1;
                        voters[voteType].push(names.get(vote.user_id) ?? 'Membro');
                    }
                    if (vote.user_id === currentUser) myVote = vote.vote_type as CineClubVoteType;
                }
                return {
                    id: proposal.id,
                    tmdbId: proposal.tmdb_id,
                    title: proposal.title,
                    posterPath: proposal.poster_path,
                    proposedBy: proposal.proposed_by,
                    proposedAt: proposal.proposed_at,
                    votes: counts,
                    voters,
                    myVote
                };
            });
        });
        // Filter cached results as well so older entries follow the active proposal rule.
        return proposals.filter(film => film.votes.like > 0);
    }

    async getMyProposals(): Promise<{ tmdbIds?: number[] }> {
        const clubId = this.requireClubId();
        return this.cached('cineclub', this.cacheKey('my-proposals'), CACHE_POLICIES.cineClub, async () => {
            const userId = this.users.require();
            const votes = await this.gateway.execute(client => client
                .from('cineclub_votes')
                .select('proposal_id')
                .eq('club_id', clubId)
                .eq('user_id', userId)
                .eq('vote_type', 'like'));
            if (votes.length === 0) return { tmdbIds: [] };
            const proposals = await this.gateway.execute(client => client
                .from('cineclub_proposals')
                .select('tmdb_id')
                .eq('club_id', clubId)
                .in('id', votes.map(vote => vote.proposal_id)));
            return { tmdbIds: proposals.map(proposal => proposal.tmdb_id) };
        });
    }

    async createProposal(payload: JsonObject): Promise<CineClubMutationResponse> {
        const clubId = this.requireClubId();
        const tmdbId = positiveInteger(payload.tmdb_id, 'tmdb_id');
        const title = String(payload.title ?? '').trim();
        if (!title) throw new Error('Titolo obbligatorio');
        const cached = await this.gateway.execute(client => client
            .from('movies_cache')
            .select('tmdb_id')
            .eq('tmdb_id', tmdbId)
            .maybeSingle());
        if (!cached) {
            const language = document.documentElement.lang === 'en' ? 'en-US' : 'it-IT';
            await this.gateway.invoke('movie-cache', { body: { movieId: tmdbId, language } });
        }
        const existing = await this.gateway.execute<ProposalRow | null>(client => client
            .from('cineclub_proposals')
            .select('*')
            .eq('club_id', clubId)
            .eq('tmdb_id', tmdbId)
            .maybeSingle());
        const proposal = existing ?? await this.gateway.execute<ProposalRow>(client => client
            .from('cineclub_proposals')
            .insert({
                tmdb_id: tmdbId,
                club_id: clubId,
                title,
                poster_path: typeof payload.poster_path === 'string' ? payload.poster_path : null,
                proposed_by: this.users.require()
            })
            .select('*')
            .single());
        await this.gateway.execute(client => client
            .from('cineclub_votes')
            .upsert({
                proposal_id: proposal.id,
                club_id: clubId,
                user_id: this.users.require(),
                vote_type: 'like'
            }, { onConflict: 'club_id,proposal_id,user_id' })
            .select('id'));
        await this.invalidate('cineclub', 'movies', 'movie-status', 'statistics');
        return {
            status: existing ? 200 : 201,
            data: {
                id: proposal.id,
                tmdbId: proposal.tmdb_id,
                title: proposal.title,
                posterPath: proposal.poster_path,
                proposedBy: proposal.proposed_by,
                proposedAt: proposal.proposed_at
            }
        };
    }

    async deleteProposal(proposalId: string | number): Promise<unknown> {
        const clubId = this.requireClubId();
        await this.gateway.execute(client => client
            .from('cineclub_proposals')
            .delete()
            .eq('club_id', clubId)
            .eq('id', String(proposalId))
            .select('id'));
        await this.invalidate('cineclub');
        return { success: true };
    }

    async vote(payload: JsonObject): Promise<unknown> {
        const clubId = this.requireClubId();
        const voteType = String(payload.vote_type ?? '');
        if (voteType !== 'like') throw new Error('Preferenza non valida');
        await this.gateway.execute(client => client
            .from('cineclub_votes')
            .upsert({
                proposal_id: String(payload.proposal_id),
                club_id: clubId,
                user_id: this.users.require(),
                vote_type: voteType
            }, { onConflict: 'club_id,proposal_id,user_id' })
            .select('id'));
        await this.invalidate('cineclub', 'movies', 'movie-status', 'statistics');
        return { success: true, vote_type: voteType };
    }

    async removeVote(proposalId: string | number): Promise<unknown> {
        const clubId = this.requireClubId();
        await this.gateway.execute(client => client
            .from('cineclub_votes')
            .delete()
            .eq('club_id', clubId)
            .eq('proposal_id', String(proposalId))
            .eq('user_id', this.users.require())
            .select('id'));
        await this.invalidate('cineclub');
        return { success: true };
    }

    async getWatchedFilms(): Promise<CineClubWatchedFilm[]> {
        const clubId = this.requireClubId();
        return this.cached('cineclub', this.cacheKey('watched-films'), CACHE_POLICIES.cineClub, async () => {
            const [films, ratings] = await Promise.all([
                this.gateway.execute(client => client
                    .from('cineclub_watched_films')
                    .select('*')
                    .eq('club_id', clubId)
                    .order('watch_date', { ascending: false })),
                this.gateway.execute(client => client
                    .from('cineclub_film_ratings')
                    .select('tmdb_id, rating')
                    .eq('club_id', clubId))
            ]);
            return films.map(film => {
                const values = ratings.filter(row => row.tmdb_id === film.tmdb_id)
                    .flatMap(row => row.rating === null ? [] : [row.rating]);
                return {
                    id: film.id,
                    tmdbId: film.tmdb_id,
                    title: film.title,
                    posterPath: film.poster_path,
                    watchDate: film.watch_date,
                    avgRating: values.length
                        ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2))
                        : null,
                    ratingCount: values.length
                };
            });
        });
    }

    async markWatched(payload: JsonObject): Promise<CineClubMutationResponse> {
        const clubId = this.requireClubId();
        const tmdbId = positiveInteger(payload.tmdb_id, 'tmdb_id');
        const existing = await this.gateway.execute<Pick<WatchedRow, 'watch_date'> | null>(client => client
            .from('cineclub_watched_films')
            .select('watch_date')
            .eq('club_id', clubId)
            .eq('tmdb_id', tmdbId)
            .maybeSingle());
        if (existing) return { data: { created: false, existingDate: existing.watch_date }, status: 200 };
        const watchDate = typeof payload.watch_date === 'string'
            ? payload.watch_date
            : new Date().toISOString().slice(0, 10);
        await this.gateway.execute(client => client
            .from('cineclub_watched_films')
            .insert({
                club_id: clubId,
                tmdb_id: tmdbId,
                title: String(payload.title ?? '').trim(),
                poster_path: typeof payload.poster_path === 'string' ? payload.poster_path : null,
                watch_date: watchDate,
                added_by: this.users.require()
            })
            .select('id'));
        await this.invalidate('cineclub');
        return { data: { created: true, watchDate }, status: 201 };
    }

    async updateWatchedDate(tmdbId: string | number, watchDate: string): Promise<unknown> {
        const clubId = this.requireClubId();
        const updated = await this.gateway.execute(client => client
            .from('cineclub_watched_films')
            .update({ watch_date: watchDate })
            .eq('club_id', clubId)
            .eq('tmdb_id', Number(tmdbId))
            .select('tmdb_id, watch_date')
            .single());
        await this.invalidate('cineclub');
        return updated;
    }

    async removeWatchedFilm(tmdbId: string | number): Promise<unknown> {
        const clubId = this.requireClubId();
        await this.gateway.execute(client => client
            .from('cineclub_watched_films')
            .delete()
            .eq('club_id', clubId)
            .eq('tmdb_id', Number(tmdbId))
            .select('id'));
        await this.invalidate('cineclub');
        return { success: true };
    }

    async getMyFilmRating(tmdbId: string | number): Promise<JsonObject> {
        const clubId = this.requireClubId();
        const rating = await this.gateway.execute<Pick<FilmRatingRow, 'rating' | 'review'> | null>(client => client
            .from('cineclub_film_ratings')
            .select('rating, review')
            .eq('club_id', clubId)
            .eq('tmdb_id', Number(tmdbId))
            .eq('user_id', this.users.require())
            .maybeSingle());
        return rating ? { found: true, ...rating } : { found: false };
    }

    async getWatchedFilmRatings(tmdbId: string | number): Promise<CineClubFilmRatings | null> {
        const clubId = this.requireClubId();
        return this.cached('cineclub', this.cacheKey(`film-ratings:${tmdbId}`), CACHE_POLICIES.cineClub, async () => {
            const [film, ratings, members] = await Promise.all([
                this.gateway.execute<Pick<WatchedRow, 'tmdb_id' | 'title' | 'poster_path' | 'watch_date'> | null>(client => client
                    .from('cineclub_watched_films')
                    .select('tmdb_id, title, poster_path, watch_date')
                    .eq('club_id', clubId)
                    .eq('tmdb_id', Number(tmdbId))
                    .maybeSingle()),
                this.gateway.execute(client => client
                    .from('cineclub_film_ratings')
                    .select('user_id, rating, review, rated_at')
                    .eq('club_id', clubId)
                    .eq('tmdb_id', Number(tmdbId))
                    .order('rated_at', { ascending: true })),
                this.gateway.execute(client => client.rpc('get_cineclub_members', { club_id_param: clubId }))
            ]);
            if (!film) return null;
            const names = new Map(members.map(member => [member.user_id, member.display_name || 'Membro']));
            const participants = ratings.map(rating => ({
                userId: rating.user_id,
                displayName: names.get(rating.user_id) ?? 'Membro',
                rating: rating.rating,
                review: rating.review ?? null
            }));
            const normalized = participants.filter((entry): entry is CineClubFilmRating => entry.rating !== null);
            return {
                tmdbId: film.tmdb_id,
                title: film.title,
                posterPath: film.poster_path,
                watchDate: film.watch_date,
                avgRating: normalized.length
                    ? Number((normalized.reduce((sum, item) => sum + item.rating, 0) / normalized.length).toFixed(2))
                    : null,
                ratings: normalized,
                participants
            };
        });
    }

    async getFilmScreenings(tmdbId: number): Promise<CineClubFilmScreening[] | null> {
        const clubId = this.requireClubId();
        try {
            const data = await this.gateway.execute(client => client.rpc('get_cineclub_film_screenings', {
                club_id_param: clubId,
                tmdb_id_param: positiveInteger(tmdbId, 'tmdb_id')
            }));
            if (!Array.isArray(data)) throw new Error('Cronologia delle proiezioni non valida');
            return data as unknown as CineClubFilmScreening[];
        } catch (error) {
            // The renderer and the database are deployed independently.
            if (error instanceof ApiError && (error.payload as JsonObject | null)?.code === 'PGRST202') return null;
            throw error;
        }
    }

    async rateFilm(payload: JsonObject): Promise<unknown> {
        const clubId = this.requireClubId();
        const tmdbId = positiveInteger(payload.tmdb_id, 'tmdb_id');
        const rating = payload.rating == null ? null : Math.round(Number(payload.rating) * 4) / 4;
        if (rating !== null && (!Number.isFinite(rating) || rating < 0 || rating > 10)) throw new Error('Voto non valido');
        await this.gateway.execute(client => client
            .from('cineclub_film_ratings')
            .upsert({
                club_id: clubId,
                tmdb_id: tmdbId,
                title: String(payload.title ?? '').trim(),
                poster_path: typeof payload.poster_path === 'string' ? payload.poster_path : null,
                user_id: this.users.require(),
                rating,
                review: typeof payload.review === 'string' && payload.review.trim()
                    ? payload.review.trim()
                    : null,
                rated_at: rating === null && !payload.review ? null : new Date().toISOString()
            }, { onConflict: 'club_id,user_id,tmdb_id' })
            .select('tmdb_id, rating')
            .single());
        await this.invalidate('cineclub');
        return { success: true, tmdbId, rating };
    }

    async removeUserFilm(tmdbId: string | number): Promise<unknown> {
        const clubId = this.requireClubId();
        const numericId = Number(tmdbId);
        const screenings = await this.getFilmScreenings(numericId);
        await this.gateway.execute(client => client
            .from('cineclub_film_ratings')
            .delete()
            .eq('club_id', clubId)
            .eq('tmdb_id', numericId)
            .eq('user_id', this.users.require())
            .select('id'));
        const remaining = await this.gateway.executeWithMeta(client => client
            .from('cineclub_film_ratings')
            .select('id', { count: 'exact', head: true })
            .eq('club_id', clubId)
            .eq('tmdb_id', numericId));
        const watchedFilmRemoved = (remaining.count ?? 0) === 0 && !screenings?.length;
        if (watchedFilmRemoved) {
            await this.gateway.execute(client => client
                .from('cineclub_watched_films')
                .delete()
                .eq('club_id', clubId)
                .eq('tmdb_id', numericId)
                .select('id'));
        }
        await this.invalidate('cineclub');
        return { success: true, watchedFilmRemoved };
    }
}
