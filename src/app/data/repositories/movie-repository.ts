import { CACHE_POLICIES } from '../cache-policies';
import type { MovieCacheRow, UserMovieRow } from '../contracts';
import type { MovieMetadataPatch, MovieSummary } from '../../features/movies/movie.contract';
import { RepositoryBase } from './repository-base';

export type MovieList = 'watchlist' | 'watched' | 'favorite';
export type MovieData = Record<string, unknown> & { id?: number; movieId?: number };

type LocalizedMovieMetadata = Partial<Omit<MovieMetadataPatch, 'id'>>;

const LOCALIZED_METADATA_CONCURRENCY = 4;

function metadataLanguage(language: string): 'en-US' | 'it-IT' {
    return language.toLowerCase().startsWith('en') ? 'en-US' : 'it-IT';
}

function usefulString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value : undefined;
}

function localizedMetadataFrom(value: unknown): LocalizedMovieMetadata | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const details = value as Record<string, unknown>;
    const localized: LocalizedMovieMetadata = {};
    const title = usefulString(details.title);
    const overview = usefulString(details.overview);
    const posterPath = usefulString(details.poster_path);
    const backdropPath = usefulString(details.backdrop_path);
    const releaseDate = usefulString(details.release_date);
    if (title) localized.title = title;
    if (overview) localized.overview = overview;
    if (posterPath) localized.posterPath = posterPath;
    if (backdropPath) localized.backdropPath = backdropPath;
    if (releaseDate && /^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) localized.year = Number(releaseDate.slice(0, 4));
    if (Array.isArray(details.genres)) {
        const genres = details.genres.flatMap(genre => {
            if (typeof genre === 'string' && genre.trim()) return [genre];
            if (genre && typeof genre === 'object' && 'name' in genre) {
                const name = usefulString((genre as { name?: unknown }).name);
                if (name) return [name];
            }
            return [];
        });
        if (genres.length > 0) localized.genres = genres;
    }
    return Object.keys(localized).length > 0 ? localized : null;
}

export interface MovieStatusInput {
    movieId: number;
    status: string;
    dateAdded?: string;
    watchDate?: string | null;
    platform?: string | null;
    movieData?: unknown;
}

type JoinedUserMovie = UserMovieRow & { movies_cache: MovieCacheRow | null };
type MovieStatusRow = Pick<UserMovieRow, 'movie_id' | 'status'>;

function movieFromRow(row: MovieCacheRow): MovieData {
    return {
        id: row.tmdb_id,
        title: row.title,
        originalTitle: row.original_title,
        overview: row.overview,
        releaseDate: row.release_date,
        runtime: row.runtime,
        rating: row.rating,
        voteCount: row.vote_count,
        popularity: row.popularity,
        posterPath: row.poster_path,
        backdropPath: row.backdrop_path,
        genres: row.genres ?? [],
        director: row.director,
        cast: row.movie_cast ?? [],
        trailerKey: row.trailer_key,
        imdbId: row.imdb_id
    };
}

function userMovieFromRow(item: JoinedUserMovie): MovieData {
    const movie = item.movies_cache
        ? movieFromRow(item.movies_cache)
        : {
            id: item.movie_id,
            title: `Movie ${item.movie_id}`,
            originalTitle: `Movie ${item.movie_id}`,
            overview: 'Movie data not cached',
            genres: []
        };
    return {
        ...movie,
        dateAdded: item.date_added,
        watchDate: item.watch_date,
        platform: item.platform,
        notes: item.notes,
        userRating: item.rating,
        review: item.review
    };
}

export class MovieRepository extends RepositoryBase {
    async localizeMetadata(
        movies: MovieSummary[],
        language: string
    ): Promise<MovieMetadataPatch[]> {
        if (movies.length === 0) return [];
        const userId = this.users.require();
        const locale = metadataLanguage(language);
        const moviesById = new Map<number, MovieSummary>();
        for (const movie of movies) {
            const id = Number(movie.id);
            if (Number.isInteger(id) && id > 0 && !moviesById.has(id)) moviesById.set(id, movie);
        }
        const entries = [...moviesById.entries()];
        const patches = Array.from<MovieMetadataPatch | undefined>({ length: entries.length });
        let cursor = 0;

        const localizeNext = async (): Promise<void> => {
            while (cursor < entries.length) {
                const index = cursor++;
                const [id, movie] = entries[index];
                const key = `${locale}:${id}`;
                let localized: LocalizedMovieMetadata | null = null;
                try {
                    localized = await this.cache.get<LocalizedMovieMetadata>(
                        'localized-movie-metadata', key, userId, CACHE_POLICIES.localizedMovieMetadata
                    );
                } catch (error) {
                    console.warn('Cache localized-movie-metadata non leggibile:', error);
                }

                if (!localized) {
                    try {
                        const response = await this.fetchMetadata('tmdb', `movie/${id}`, {
                            language: locale
                        });
                        localized = localizedMetadataFrom(response);
                    } catch {
                        // Una traduzione non disponibile lascia intatti i dati già visibili.
                    }
                    if (localized) {
                        try {
                            await this.cache.set({
                                namespace: 'localized-movie-metadata',
                                key,
                                userId,
                                value: localized,
                                expiresAt: Date.now() + CACHE_POLICIES.localizedMovieMetadata.ttlMs,
                                version: CACHE_POLICIES.localizedMovieMetadata.version
                            });
                        } catch (error) {
                            console.warn('Cache localized-movie-metadata non aggiornabile:', error);
                        }
                    }
                }

                if (localized) {
                    patches[index] = {
                        id,
                        title: localized.title ?? usefulString(movie.title) ?? 'Film sconosciuto',
                        ...(localized.overview ? { overview: localized.overview } : {}),
                        ...(localized.genres ? { genres: localized.genres } : {}),
                        ...(localized.posterPath ? { posterPath: localized.posterPath } : {}),
                        ...(localized.backdropPath ? { backdropPath: localized.backdropPath } : {}),
                        ...(localized.year ? { year: localized.year } : {})
                    };
                }
            }
        };

        await Promise.all(Array.from(
            { length: Math.min(LOCALIZED_METADATA_CONCURRENCY, entries.length) },
            () => localizeNext()
        ));
        return patches.filter((patch): patch is MovieMetadataPatch => patch !== undefined);
    }

    async list(list: MovieList): Promise<MovieData[]> {
        return this.cached('movies', `list:${list}`, CACHE_POLICIES.movieLists, async () => {
            const userId = this.users.require();
            const rows = await this.gateway.execute(client => client
                .from('user_movies')
                .select('*, movies_cache(*)')
                .eq('user_id', userId)
                .eq('status', list)
                .order('date_added', { ascending: false }));
            return (rows as JoinedUserMovie[]).map(userMovieFromRow);
        });
    }

    async getStatus(movieId: number | string): Promise<string | null> {
        return this.cached(
            'movie-status',
            String(movieId),
            CACHE_POLICIES.movieStatus,
            async () => {
                const userId = this.users.require();
                const rows = await this.gateway.execute(client => client
                    .from('user_movies')
                    .select('status')
                    .eq('user_id', userId)
                    .eq('movie_id', Number(movieId))
                    .limit(1));
                return rows[0]?.status ?? null;
            }
        );
    }

    async getStatuses(movieIds: Array<number | string>): Promise<Map<number, string | null>> {
        const ids = Array.from(new Set(
            movieIds
                .map(movieId => Number(movieId))
                .filter(movieId => Number.isInteger(movieId) && movieId > 0)
        ));
        const statuses = new Map<number, string | null>();
        if (ids.length === 0) return statuses;

        const userId = this.users.require();
        const missingIds: number[] = [];
        await Promise.all(ids.map(async (movieId) => {
            try {
                const cached = await this.cache.get<string>(
                    'movie-status',
                    String(movieId),
                    userId,
                    CACHE_POLICIES.movieStatus
                );
                if (cached !== null) {
                    statuses.set(movieId, cached);
                    return;
                }
            } catch (error) {
                console.warn('Cache movie-status non leggibile:', error);
            }
            missingIds.push(movieId);
        }));

        if (missingIds.length === 0) return statuses;

        const rows = await this.gateway.execute(client => client
            .from('user_movies')
            .select('movie_id, status')
            .eq('user_id', userId)
            .in('movie_id', missingIds));
        const freshStatuses = new Map(
            (rows as MovieStatusRow[]).map(row => [row.movie_id, row.status])
        );

        await Promise.all(missingIds.map(async (movieId) => {
            const status = freshStatuses.get(movieId) ?? null;
            statuses.set(movieId, status);
            if (status === null) return;
            try {
                await this.cache.set({
                    namespace: 'movie-status',
                    key: String(movieId),
                    userId,
                    value: status,
                    expiresAt: Date.now() + CACHE_POLICIES.movieStatus.ttlMs,
                    version: CACHE_POLICIES.movieStatus.version
                });
            } catch (error) {
                console.warn('Cache movie-status non aggiornabile:', error);
            }
        }));

        return statuses;
    }

    async updateStatus(input: MovieStatusInput): Promise<unknown> {
        if (!['watched', 'watchlist', 'favorite'].includes(input.status)) {
            throw new Error('Stato film non valido');
        }
        await this.cacheMovie(input.movieId, input.movieData);
        const args = {
            movie_id_param: input.movieId,
            status_param: input.status,
            date_added_param: input.dateAdded ?? new Date().toISOString(),
            ...(input.watchDate ? { watch_date_param: input.watchDate } : {}),
            ...(input.platform ? { platform_param: input.platform } : {})
        };
        const result = await this.gateway.execute(client => client.rpc('set_movie_status', args));
        await this.invalidate('movies', 'movie-status', 'statistics');
        return result;
    }

    async removeFromList(movieId: number | string, status: MovieList): Promise<unknown> {
        const result = await this.gateway.execute(client => client.rpc('remove_movie_status', {
            movie_id_param: Number(movieId),
            status_param: status
        }));
        await this.invalidate('movies', 'movie-status', 'statistics');
        return result;
    }

    async removeFromAllLists(movieId: number | string): Promise<unknown[]> {
        const result = await this.gateway.execute(client => client.rpc('remove_movie_status', {
            movie_id_param: Number(movieId)
        }));
        await this.invalidate('movies', 'movie-status', 'statistics');
        return [result];
    }

    async cacheMovie(movieId: number, _movieData?: unknown): Promise<unknown> {
        return this.gateway.invoke('movie-cache', {
            body: { movieId, language: this.currentMetadataLanguage() }
        });
    }

    async getCachedMovie(movieId: number | string): Promise<MovieData | null> {
        const row = await this.gateway.execute(client => client
            .from('movies_cache')
            .select('*')
            .eq('tmdb_id', Number(movieId))
            .maybeSingle());
        return row ? movieFromRow(row) : null;
    }

    async fetchMetadata(
        provider: 'tmdb' | 'omdb',
        path: string,
        params: Record<string, string>,
        signal?: AbortSignal
    ): Promise<unknown> {
        return this.gateway.invoke('movie-metadata', {
            body: { provider, path, params },
            signal
        });
    }

    async getDirector(directorId: string | number, quality: string): Promise<unknown> {
        const [details, movieCredits, tvCredits] = await Promise.all([
            this.fetchMetadata('tmdb', `person/${directorId}`, {
                language: this.currentMetadataLanguage()
            }),
            this.fetchMetadata('tmdb', `person/${directorId}/movie_credits`, {
                language: this.currentMetadataLanguage()
            }),
            quality === 'high'
                ? this.fetchMetadata('tmdb', `person/${directorId}/tv_credits`, {
                    language: this.currentMetadataLanguage()
                })
                : Promise.resolve({ cast: [], crew: [] })
        ]);
        return { details, movieCredits, tvCredits };
    }

    private currentMetadataLanguage(): string {
        const language = (window.i18n as { getCurrentLanguage?: () => string } | undefined)
            ?.getCurrentLanguage?.();
        return language === 'en' ? 'en-US' : 'it-IT';
    }
}
