import type { InjectionKey } from 'vue';

export type AppPage = 'home' | 'watchlist' | 'watched' | 'stats' | 'friendlist' | 'profile';

export interface ShellSearchResult {
    id?: number | string;
    movieId?: number | string;
    personId?: number | string;
    type?: 'movie' | 'person';
    title?: string;
    name?: string;
    year?: number | string | null;
    posterPath?: string | null;
    profilePath?: string | null;
    department?: string | null;
    knownFor?: Array<{ title?: string }> | null;
}

export interface ShellDataSource {
    search(query: string, signal?: AbortSignal): Promise<ShellSearchResult[]>;
    counts(): Promise<{ watchlist: number; watched: number }>;
}

export const SHELL_DATA_SOURCE: InjectionKey<ShellDataSource> = Symbol('shell-data-source');
