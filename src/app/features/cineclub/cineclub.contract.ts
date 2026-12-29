import type {
    CineClubDashboard,
    CineClubFilmRatings,
    CineClubFilmScreening,
    CineClubSummary,
    CineClubMutationResponse,
    CineClubProposal,
    CineClubUser,
    CineClubWatchedFilm
} from '../../data/repositories/cineclub-repository';
import type { InjectionKey } from 'vue';
import type { MovieDetailModel, MovieMetadataLoader } from '../movies/movie.contract';
import type { CineClubCalendarDataSource } from '../../data/repositories/cineclub-calendar-types';

export type CineClubSection = 'dashboard' | 'da-vedere' | 'visti' | 'utenti' | 'calendario' | 'statistiche';

export interface CineClubDataSource {
    readonly calendar?: CineClubCalendarDataSource | null;
    getDashboard(): Promise<CineClubDashboard>;
    getUsers(): Promise<CineClubUser[]>;
    getProposals(): Promise<CineClubProposal[]>;
    vote(payload: { proposal_id: string; vote_type: 'like' }): Promise<unknown>;
    removeVote(proposalId: string): Promise<unknown>;
    getWatchedFilms(): Promise<CineClubWatchedFilm[]>;
    getWatchedFilmRatings(tmdbId: number): Promise<CineClubFilmRatings | null>;
    getFilmScreenings?(tmdbId: number): Promise<CineClubFilmScreening[] | null>;
    createProposal(payload: Record<string, unknown>): Promise<CineClubMutationResponse>;
    deleteProposal(proposalId: string | number): Promise<unknown>;
    getMyProposals(): Promise<{ tmdbIds?: number[] }>;
    markWatched(payload: Record<string, unknown>): Promise<CineClubMutationResponse>;
    updateWatchedDate(tmdbId: string | number, watchDate: string): Promise<unknown>;
    removeWatchedFilm(tmdbId: string | number): Promise<unknown>;
    getMyFilmRating(tmdbId: string | number): Promise<Record<string, unknown>>;
    rateFilm(payload: Record<string, unknown>): Promise<unknown>;
    removeUserFilm(tmdbId: string | number): Promise<unknown>;
}

export interface CineClubDirectoryDataSource {
    listClubs(): Promise<CineClubSummary[]>;
    createClub(name: string): Promise<CineClubSummary>;
    join(code: string): Promise<CineClubSummary>;
    forClub(clubId: string): CineClubDataSource;
}

export interface CineClubActionContext {
    clubId: string;
    clubName: string;
    dataSource: CineClubDataSource;
    isValid(): boolean;
}

export const CINECLUB_DATA_SOURCE: InjectionKey<CineClubDirectoryDataSource> =
    Symbol('cineclub-data-source');

export const CINECLUB_MOVIE_LOADER: InjectionKey<(movieId: number) => Promise<MovieDetailModel>> =
    Symbol('cineclub-movie-loader');

export const CINECLUB_MOVIE_LOCALIZER: InjectionKey<MovieMetadataLoader> =
    Symbol('cineclub-movie-localizer');
