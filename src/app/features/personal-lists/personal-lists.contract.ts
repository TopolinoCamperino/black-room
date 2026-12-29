import type { InjectionKey } from 'vue';
import type {
    MovieCardAction,
    MovieListType,
    MovieSummary
} from '../movies/movie.contract';
export type PersonalMovieListType = Exclude<MovieListType, null>;
export type MovieListViewMode = 'grid' | 'list';
export type PersonalMovieListMetadata = Pick<MovieSummary, 'id' | 'title'> &
    Partial<Pick<MovieSummary, 'overview' | 'genres' | 'posterPath' | 'backdropPath'>>;

export interface PersonalMovieListsDataSource {
    list(type: PersonalMovieListType): Promise<MovieSummary[]>;
    localize?(movies: MovieSummary[], language: string): Promise<PersonalMovieListMetadata[]>;
}

export interface PersonalMovieListActionContext {
    type: PersonalMovieListType;
    action: MovieCardAction;
    movie: MovieSummary;
    button: HTMLButtonElement;
}

export type PersonalMovieListActionHandler = (
    context: PersonalMovieListActionContext
) => Promise<boolean | void> | boolean | void;

export const PERSONAL_MOVIE_LISTS_DATA_SOURCE: InjectionKey<PersonalMovieListsDataSource> =
    Symbol('personal-movie-lists-data-source');
