import type { StatisticsDashboard } from '../../data/repositories/statistics-repository';
import type { InjectionKey } from 'vue';
import type { MovieMetadataLoader } from '../movies/movie.contract';

export interface StatisticsDataSource {
    getDashboard(): Promise<StatisticsDashboard>;
    localize?: MovieMetadataLoader;
}

export const STATISTICS_DATA_SOURCE: InjectionKey<StatisticsDataSource> =
    Symbol('statistics-data-source');

export const EMPTY_STATISTICS: StatisticsDashboard = {
    overview: { totalWatched: 0, totalRuntimeMinutes: 0, undatedWatched: 0 },
    directors: [],
    watching: [],
    releaseYears: [],
    currentYearReleaseYears: [],
    topYear: [],
    topAll: []
};
