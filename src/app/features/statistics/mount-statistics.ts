import { createApp, type ComponentPublicInstance } from 'vue';
import { appDataLayer } from '../../data/app-data-layer';
import { getMovieTracker } from '../../legacy/movie-tracker-bridge';
import { useSessionStore } from '../../stores/session';
import { appPinia } from '../../vue-runtime';
import StatisticsPage from './StatisticsPage.vue';
import { STATISTICS_DATA_SOURCE } from './statistics.contract';
import type { StatisticsDashboard } from '../../data/repositories/statistics-repository';

interface StatisticsPageExposed extends ComponentPublicInstance {
    load(): Promise<void>;
}

export interface StatisticsFeatureController {
    load(): Promise<void>;
}

let controller: StatisticsFeatureController | null = null;

function normalizeDirectorName(name: string): string {
    return name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/gi, ' ')
        .trim()
        .toLowerCase();
}

async function loadDashboard(): Promise<StatisticsDashboard> {
    const dashboard = await appDataLayer.statistics.getDashboard();
    const api = (await getMovieTracker()).api;
    if (!api?.getDirectorFilmographySummaries || dashboard.directors.length === 0) {
        return dashboard;
    }

    try {
        const summaries = await api.getDirectorFilmographySummaries(
            dashboard.directors.map(({ director }) => director)
        );
        const byName = new Map(summaries.map(summary => [
            normalizeDirectorName(summary.director),
            summary
        ]));
        const directors = dashboard.directors.map((director) => {
            const summary = byName.get(normalizeDirectorName(director.director));
            const filmographyCount = summary?.filmographyCount === null
                || summary?.filmographyCount === undefined
                ? null
                : Math.max(director.watchedCount, summary.filmographyCount);
            return {
                ...director,
                filmographyCount,
                directorId: summary?.directorId ?? null,
                profilePath: summary?.profilePath ?? null
            };
        }).sort((a, b) => {
            const completionA = a.filmographyCount
                ? a.watchedCount / a.filmographyCount
                : -1;
            const completionB = b.filmographyCount
                ? b.watchedCount / b.filmographyCount
                : -1;
            return completionB - completionA || b.watchedCount - a.watchedCount;
        });
        return { ...dashboard, directors };
    } catch (error) {
        console.warn('Completamento filmografie non disponibile:', error);
        return dashboard;
    }
}

function synchronizeSession(): void {
    const manager = window.authManager;
    const authenticated = manager?.isUserAuthenticated?.() ?? false;
    useSessionStore(appPinia).setSession(
        authenticated,
        authenticated ? manager?.user?.id ?? null : null
    );
}

export function mountStatisticsFeature(): StatisticsFeatureController | null {
    if (controller) return controller;
    const host = document.getElementById('statistics-vue-root');
    if (!host) return null;

    const app = createApp(StatisticsPage, {
        onOpenDirector: (directorName: string) => {
            void getMovieTracker().then(tracker => tracker.showDirectorFilmography?.(directorName));
        },
        onOpenMovie: (movieId: number) => {
            void getMovieTracker().then(tracker => tracker.showMovieDetail?.(movieId));
        },
        onOpenUndatedWatched: async () => {
            if (window.shellFeature) {
                await window.shellFeature.navigate('watched');
            } else {
                await (await getMovieTracker()).navigateToPage?.('watched');
            }
            window.personalMovieListsFeature?.showMissingWatchDates();
        }
    });
    app.use(appPinia);
    app.provide(STATISTICS_DATA_SOURCE, {
        getDashboard: loadDashboard,
        localize: (movies, language) => appDataLayer.movies.localizeMetadata(movies, language)
    });
    const page = app.mount(host) as StatisticsPageExposed;

    controller = {
        async load() {
            synchronizeSession();
            await page.load();
        }
    };
    window.statisticsFeature = controller;
    return controller;
}
