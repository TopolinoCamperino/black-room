import { CACHE_POLICIES } from '../cache-policies';
import { RepositoryBase } from './repository-base';

type StatsPayload = Record<string, unknown>;

export interface StatisticsOverview {
    totalWatched: number;
    totalRuntimeMinutes: number;
    undatedWatched: number;
}

export interface DirectorStatistic {
    director: string;
    watchedCount: number;
    filmographyCount: number | null;
    directorId: number | null;
    profilePath: string | null;
}

export interface WatchingStatistic {
    month: string;
    moviesWatched: number;
    totalRuntimeMinutes: number;
}

export interface ReleaseYearStatistic {
    releaseYear: number;
    moviesWatched: number;
}

export interface RankedMovie {
    tmdbId: number;
    title: string;
    year: string | null;
    rating: number;
    posterPath: string | null;
}

export interface StatisticsDashboard {
    overview: StatisticsOverview;
    directors: DirectorStatistic[];
    watching: WatchingStatistic[];
    releaseYears: ReleaseYearStatistic[];
    currentYearReleaseYears: ReleaseYearStatistic[];
    topYear: RankedMovie[];
    topAll: RankedMovie[];
}

function asRecord(value: unknown): StatsPayload {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? value as StatsPayload
        : {};
}

function asNumber(value: unknown, fallback = 0): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
}

function asNullableNumber(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}

function asRows(value: unknown): StatsPayload[] {
    return Array.isArray(value) ? value.map(asRecord) : [];
}

export function normalizeOverview(value: unknown): StatisticsOverview {
    const row = asRecord(value);
    return {
        totalWatched: asNumber(row.total_watched ?? row.totalWatched),
        totalRuntimeMinutes: asNumber(row.total_runtime_minutes ?? row.totalRuntimeMinutes),
        undatedWatched: asNumber(row.undated_watched ?? row.undatedWatched)
    };
}

export function normalizeDirectors(value: unknown): DirectorStatistic[] {
    return asRows(value).map((row) => ({
        director: String(row.director ?? '').trim(),
        watchedCount: asNumber(row.watched_count),
        filmographyCount: asNullableNumber(row.filmography_count ?? row.filmographyCount),
        directorId: asNullableNumber(row.director_id ?? row.directorId),
        profilePath: typeof (row.profile_path ?? row.profilePath) === 'string'
            ? String(row.profile_path ?? row.profilePath)
            : null
    })).filter((row) => row.director.length > 0);
}

export function normalizeWatching(value: unknown): WatchingStatistic[] {
    return asRows(value).map((row) => ({
        month: String(row.month ?? '').trim(),
        moviesWatched: asNumber(row.movies_watched ?? row.moviesWatched),
        totalRuntimeMinutes: asNumber(row.total_runtime ?? row.totalRuntimeMinutes)
    })).filter((row) => /^\d{4}-\d{2}$/.test(row.month));
}

export function countUndatedWatched(
    totalWatched: number,
    watching: WatchingStatistic[]
): number {
    const datedWatched = watching.reduce(
        (total, month) => total + month.moviesWatched,
        0
    );
    return Math.max(0, totalWatched - datedWatched);
}

export function normalizeReleaseYears(value: unknown): ReleaseYearStatistic[] {
    return asRows(value).map((row) => ({
        releaseYear: asNumber(row.release_year ?? row.releaseYear),
        moviesWatched: asNumber(row.movies_watched ?? row.moviesWatched)
    })).filter((row) => row.releaseYear > 1800 && row.moviesWatched > 0);
}

export function normalizeRankedMovies(value: unknown): RankedMovie[] {
    return asRows(value).map((row) => ({
        tmdbId: asNumber(row.tmdb_id),
        title: String(row.title ?? '').trim(),
        year: row.year === null || row.year === undefined ? null : String(row.year),
        rating: asNumber(row.rating),
        posterPath: typeof row.poster_path === 'string' ? row.poster_path : null
    })).filter((row) => row.tmdbId > 0 && row.title.length > 0);
}

export class StatisticsRepository extends RepositoryBase {
    async getOverview(): Promise<StatisticsOverview> {
        return this.cached('statistics', 'overview', CACHE_POLICIES.statistics, async () => {
            const response = await this.gateway.execute(client => client.rpc('get_user_stats', {
                section_param: 'overview'
            }));
            return normalizeOverview(response);
        });
    }

    async getDashboard(): Promise<StatisticsDashboard> {
        const [
            overview,
            directors,
            watching,
            releaseYears,
            currentYearReleaseYears,
            topYear,
            topAll
        ] = await Promise.all([
            this.getOverview(),
            this.getSection('directors').then(normalizeDirectors),
            this.getSection('watching').then(normalizeWatching),
            this.getSection('years').then(normalizeReleaseYears),
            this.getSection('years-current').then(normalizeReleaseYears),
            this.getSection('top-year').then(normalizeRankedMovies),
            this.getSection('top-all').then(normalizeRankedMovies)
        ]);
        return {
            overview: {
                ...overview,
                undatedWatched: countUndatedWatched(overview.totalWatched, watching)
            },
            directors,
            watching,
            releaseYears,
            currentYearReleaseYears,
            topYear,
            topAll
        };
    }

    async getSection(section: string): Promise<unknown> {
        return this.cached(
            'statistics',
            section,
            CACHE_POLICIES.statistics,
            () => this.gateway.execute(client => client.rpc('get_user_stats', {
                section_param: section
            }))
        );
    }
}
