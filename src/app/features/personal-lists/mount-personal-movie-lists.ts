import { createApp, type ComponentPublicInstance } from 'vue';
import type { RandomTicketReplay } from '../../components/random-ticket';
import { appDataLayer } from '../../data/app-data-layer';
import { getMovieTracker } from '../../legacy/movie-tracker-bridge';
import type { MovieData } from '../../data/repositories/movie-repository';
import { useSessionStore } from '../../stores/session';
import { appPinia } from '../../vue-runtime';
import type { MovieSummary } from '../movies/movie.contract';
import PersonalMovieListPage from './PersonalMovieListPage.vue';
import {
    PERSONAL_MOVIE_LISTS_DATA_SOURCE,
    type PersonalMovieListActionContext,
    type PersonalMovieListType,
    type PersonalMovieListsDataSource
} from './personal-lists.contract';

interface PersonalMovieListPageExposed extends ComponentPublicInstance {
    load(): Promise<void>;
    reset(): void;
    showMissingWatchDates(): void;
    readonly count: number;
}

export interface PersonalMovieListsFeatureController {
    load(type: PersonalMovieListType): Promise<void>;
    refresh(): Promise<void>;
    reset(): void;
    showMissingWatchDates(): void;
    count(type: PersonalMovieListType): number;
}

function asMovieSummary(movie: MovieData): MovieSummary {
    const personalRating = movie.userRating;
    return {
        id: Number(movie.id ?? movie.movieId),
        title: typeof movie.title === 'string' ? movie.title : 'Film sconosciuto',
        posterPath: typeof movie.posterPath === 'string' ? movie.posterPath : null,
        releaseDate: typeof movie.releaseDate === 'string' ? movie.releaseDate : null,
        year: typeof movie.year === 'string' || typeof movie.year === 'number' ? movie.year : null,
        rating: typeof movie.rating === 'string' || typeof movie.rating === 'number' ? movie.rating : null,
        userRating: typeof personalRating === 'number' && Number.isFinite(personalRating) ? personalRating : null,
        genres: Array.isArray(movie.genres) ? movie.genres as MovieSummary['genres'] : [],
        overview: typeof movie.overview === 'string' ? movie.overview : null,
        director: typeof movie.director === 'string' ? movie.director : null,
        backdropPath: typeof movie.backdropPath === 'string' ? movie.backdropPath : null,
        runtime: typeof movie.runtime === 'number' ? movie.runtime : null,
        watchDate: typeof movie.watchDate === 'string' ? movie.watchDate : null
    };
}

const dataSource: PersonalMovieListsDataSource = {
    async list(type) {
        const movies = await appDataLayer.movies.list(type);
        return movies.map(asMovieSummary);
    },
    async localize(movies, language) {
        return appDataLayer.movies.localizeMetadata(movies, language);
    }
};

function synchronizeSession(): void {
    const manager = window.authManager;
    const authenticated = manager?.isUserAuthenticated?.() ?? false;
    useSessionStore(appPinia).setSession(
        authenticated,
        authenticated ? manager?.user?.id ?? null : null
    );
}

async function handleAction(context: PersonalMovieListActionContext): Promise<boolean | void> {
    return (await getMovieTracker()).handlePersonalMovieListAction?.(context);
}

let controller: PersonalMovieListsFeatureController | null = null;

export function mountPersonalMovieListsFeature(): PersonalMovieListsFeatureController | null {
    if (controller) return controller;

    const pages = new Map<PersonalMovieListType, PersonalMovieListPageExposed>();
    const types: PersonalMovieListType[] = ['watchlist', 'watched'];

    for (const type of types) {
        const host = document.getElementById(`${type}-vue-root`);
        if (!host) continue;

        const app = createApp(PersonalMovieListPage, {
            listType: type,
            onOpenMovie: (movie: MovieSummary) => {
                void getMovieTracker().then(tracker => tracker.showMovieDetail?.(Number(movie.id)));
            },
            onAction: handleAction,
            onRandomMovie: type === 'watchlist'
                ? async (movie: MovieSummary, origin?: DOMRectReadOnly, replay?: RandomTicketReplay) =>
                    (await getMovieTracker()).showRandomWatchlistMovie?.(movie, null, origin, replay)
                : undefined
        });
        app.use(appPinia);
        app.provide(PERSONAL_MOVIE_LISTS_DATA_SOURCE, dataSource);
        pages.set(type, app.mount(host) as PersonalMovieListPageExposed);
    }

    if (pages.size === 0) return null;

    controller = {
        async load(type) {
            synchronizeSession();
            await pages.get(type)?.load();
        },
        async refresh() {
            synchronizeSession();
            await Promise.all([...pages.values()].map(page => page.load()));
        },
        reset() {
            useSessionStore(appPinia).setSession(false);
            pages.forEach(page => page.reset());
        },
        showMissingWatchDates() {
            pages.get('watched')?.showMissingWatchDates();
        },
        count(type) {
            return pages.get(type)?.count ?? 0;
        }
    };

    window.personalMovieListsFeature = controller;
    return controller;
}
