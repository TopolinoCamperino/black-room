import type { CineClubMovieStatus } from '../../data/repositories/cineclub-repository';

export type MovieId = number | string;

export type MovieListType = 'watchlist' | 'watched' | null;

export type MovieUserStatus = Exclude<MovieListType, null>;

export type MovieCardAction =
    | MovieUserStatus
    | 'remove'
    | 'view-rating'
    | 'proponi-club'
    | 'move-to-watched'
    | 'move-to-watchlist'
    | 'complete-watch-date';

export type MovieDetailAction = MovieUserStatus | 'view-rating' | 'proponi-club' | 'remove';

export interface MovieGenre {
    id?: number;
    name: string;
}

export interface MoviePerson {
    id?: number;
    name: string;
    profilePath?: string | null;
    character?: string | null;
}

export interface MovieCountry {
    isoCode?: string;
    name: string;
}

export interface MovieSummary {
    id: MovieId;
    title: string;
    mediaType?: 'movie' | 'tv';
    credit?: string | null;
    posterPath?: string | null;
    backdropPath?: string | null;
    director?: string | null;
    releaseDate?: string | null;
    year?: number | string | null;
    rating?: number | string | null;
    userRating?: number | null;
    genres?: Array<MovieGenre | string> | null;
    genreIds?: number[] | null;
    overview?: string | null;
    runtime?: number | null;
    watchDate?: string | null;
}

export type MovieMetadataPatch = Pick<MovieSummary, 'id' | 'title'> &
    Partial<Pick<MovieSummary, 'overview' | 'genres' | 'posterPath' | 'backdropPath' | 'year'>>;

export type MovieMetadataLoader = (movies: MovieSummary[], language: string) => Promise<MovieMetadataPatch[]>;

export interface MovieDetailModel extends MovieSummary {
    cast?: MoviePerson[] | null;
    productionCountries?: MovieCountry[] | null;
    budget?: number | null;
    revenue?: number | null;
    imdbRating?: number | string | null;
    rottenTomatoesRating?: number | string | null;
    trailerKey?: string | null;
}

export interface MovieReferer {
    type?: string;
    shouldHide?: boolean;
    callback?: () => void;
    [key: string]: unknown;
}

export interface MovieVideo {
    key: string;
    site: string;
    type: string;
}

export interface MovieCardRenderOptions {
    viewMode?: 'grid' | 'list';
    showRemoveButton?: boolean;
    currentListType?: MovieListType;
    showRating?: boolean;
    showCineClubProposalButton?: boolean;
    sharedWatched?: boolean;
    onOpen?: (movie: MovieSummary) => void;
    onAction?: (action: MovieCardAction, movie: MovieSummary, button: HTMLButtonElement) => void;
}

export interface MovieActionDetail {
    movieId: MovieId;
    action: MovieDetailAction;
    movie: MovieDetailModel;
    btnElement: HTMLButtonElement;
}

export interface MovieDetailDependencies {
    loadVideos(movieId: MovieId): Promise<MovieVideo[]>;
    loadRecommendations?(movieId: MovieId): Promise<MovieSummary[]>;
    loadCineClubStatuses?(movieId: MovieId): Promise<CineClubMovieStatus[]>;
}

export interface LegacyI18nBridge {
    t(key: string, params?: Record<string, unknown>): string;
    formatDate?(value?: string | null): string;
    formatRuntime?(minutes?: number | null): string;
    formatCurrency?(amount?: number | null): string;
    getCurrentLanguage?(): string;
    setLanguage?(language: string): void;
    addListener?(callback: (language: string) => void): void;
    removeListener?(callback: (language: string) => void): void;
}
