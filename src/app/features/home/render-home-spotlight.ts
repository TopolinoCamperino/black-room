import { h, render } from 'vue';
import type { MovieMetadataLoader, MovieSummary } from '../movies/movie.contract';
import HomeSpotlight from './HomeSpotlight.vue';

export interface SpotlightMovie extends MovieSummary {
    backdropPath?: string | null;
}
export interface SpotlightActions {
    onOpenMovie: (movieId: number) => void;
    onMarkWatched: (movie: SpotlightMovie) => void;
    localizeMovies?: MovieMetadataLoader;
}

export function renderHomeSpotlight(movies: SpotlightMovie[], actions: SpotlightActions): void {
    const host = document.getElementById('hero-spotlight');
    if (!host) return;
    const candidates = movies.filter(movie => movie.title && Number.isFinite(Number(movie.id)) && Number(movie.id) > 0);
    if (candidates.length === 0) {
        render(null, host);
        host.hidden = true;
        return;
    }
    host.hidden = false;
    render(h(HomeSpotlight, { key: 'watchlist-spotlight', movies: candidates, ...actions }), host);
}
