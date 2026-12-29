// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { homeFeatureMethods } from '../src/js/features/home.js';

const { list, localizeMetadata } = vi.hoisted(() => ({ list: vi.fn(), localizeMetadata: vi.fn() }));
vi.mock('../src/app/data/app-data-layer.ts', () => ({
    appDataLayer: { movies: { list, localizeMetadata }, users: { current: () => 'user-1' } }
}));

const renderHomeTabs = () => {
    document.body.innerHTML = `
        <button class="home-tab active" data-tab="recent">Recent</button>
        <button class="home-tab" data-tab="trending">Trending</button>
        <section id="recent-tab" class="home-tab-content active">
            <div id="recent-movies" class="movie-grid"></div>
        </section>
        <section id="trending-tab" class="home-tab-content">
            <div id="trending-movies" class="movie-grid"></div>
        </section>
    `;
};

const createController = (overrides = {}) => Object.assign({}, homeFeatureMethods, {
    currentHomeTab: 'recent',
    loadedHomeTabs: new Set(['recent']),
    homeTabLoadPromises: new Map(),
    homeTabTransitionId: 0,
    loadHomeTabContent: vi.fn().mockResolvedValue(undefined)
}, overrides);

describe('navigazione tab della home', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        renderHomeTabs();
        window.authManager = { user: { id: 'user-1' }, isUserAuthenticated: () => true };
        list.mockReset();
        localizeMetadata.mockReset().mockResolvedValue([]);
    });

    afterEach(() => {
        vi.useRealTimers();
        document.body.innerHTML = '';
        window.authManager = undefined;
    });

    it('conserva le card gia renderizzate quando si ritorna su una tab', async () => {
        const trendingGrid = document.getElementById('trending-movies');
        trendingGrid.innerHTML = '<article class="movie-card" data-movie-id="42">Film</article>';
        const originalMarkup = trendingGrid.innerHTML;
        const controller = createController({
            loadedHomeTabs: new Set(['recent', 'trending'])
        });

        const transition = controller.switchHomeTab('trending');
        await vi.advanceTimersByTimeAsync(150);
        await transition;

        expect(controller.loadHomeTabContent).not.toHaveBeenCalled();
        expect(trendingGrid.innerHTML).toBe(originalMarkup);
        expect(trendingGrid.textContent).not.toContain('Caricamento');
        expect(document.getElementById('trending-tab').classList).toContain('active');
    });

    it('deduplica due richieste contemporanee per la stessa tab', async () => {
        let completeLoad;
        const loadResult = new Promise(resolve => {
            completeLoad = resolve;
        });
        const controller = createController({
            loadHomeTabContent: vi.fn().mockReturnValue(loadResult)
        });

        const firstLoad = controller.ensureHomeTabContent('trending');
        const secondLoad = controller.ensureHomeTabContent('trending');

        expect(controller.loadHomeTabContent).toHaveBeenCalledTimes(1);
        completeLoad();
        await Promise.all([firstLoad, secondLoad]);
        expect(controller.loadedHomeTabs.has('trending')).toBe(true);
        expect(controller.homeTabLoadPromises.has('trending')).toBe(false);
    });

    it('annulla una transizione superata da un click successivo', async () => {
        const controller = createController({
            loadedHomeTabs: new Set(['recent', 'trending'])
        });

        const toTrending = controller.switchHomeTab('trending');
        const backToRecent = controller.switchHomeTab('recent');
        await vi.advanceTimersByTimeAsync(150);
        await Promise.all([toTrending, backToRecent]);

        expect(controller.currentHomeTab).toBe('recent');
        expect(document.getElementById('recent-tab').classList).toContain('active');
        expect(document.getElementById('trending-tab').classList).not.toContain('active');
    });

    it.each([
        ['trending', 'getWeeklyTrendingMovies', false],
        ['upcoming', 'getUpcomingMovies', false]
    ])('mostra i risultati della sorgente corretta nella sezione %s', async (tab, method, showRating) => {
        const movies = [{ id: 42, title: 'Film' }];
        const renderMovieGrid = vi.fn();
        const api = { [method]: vi.fn().mockResolvedValue(movies) };

        await homeFeatureMethods.loadHomeTabContent.call({ api, renderMovieGrid }, tab);

        expect(api[method]).toHaveBeenCalledOnce();
        expect(renderMovieGrid).toHaveBeenCalledOnce();
        expect(renderMovieGrid.mock.calls[0][0]).toBe(`${tab}-movies`);
        expect(renderMovieGrid.mock.calls[0][1]).toBe(movies);
        expect(renderMovieGrid.mock.calls[0][2] ?? false).toBe(showRating);
    });

    it('carica lo spotlight soltanto dalla watchlist personale', async () => {
        const personalMovie = { id: 42, title: 'Arrival' };
        list.mockResolvedValue([personalMovie]);
        const render = vi.spyOn(await import('../src/app/features/home/render-home-spotlight.ts'), 'renderHomeSpotlight');
        const controller = createController({ showMovieDetail: vi.fn(), navigateToPage: vi.fn(), handleWatchedActionForMovie: vi.fn() });

        await controller.loadHomeWatchlistSpotlight();

        expect(list).toHaveBeenCalledExactlyOnceWith('watchlist');
        expect(render).toHaveBeenCalledWith([expect.objectContaining({ id: 42, title: 'Arrival' })], expect.any(Object));
        await expect(render.mock.calls.at(-1)[1].localizeMovies([personalMovie], 'en')).resolves.toEqual([]);
        expect(localizeMetadata).toHaveBeenCalledExactlyOnceWith([personalMovie], 'en');
        render.mockRestore();
    });

    it('ignora la risposta della watchlist se nel frattempo cambia utente', async () => {
        let resolveList;
        list.mockReturnValue(new Promise(resolve => { resolveList = resolve; }));
        window.authManager = { user: { id: 'user-1' }, isUserAuthenticated: () => true };
        const render = vi.spyOn(await import('../src/app/features/home/render-home-spotlight.ts'), 'renderHomeSpotlight');
        const controller = createController({ showMovieDetail: vi.fn(), navigateToPage: vi.fn(), handleWatchedActionForMovie: vi.fn() });
        const pending = controller.loadHomeWatchlistSpotlight();
        window.authManager.user = { id: 'user-2' };
        resolveList([{ id: 42, title: 'Arrival' }]);
        await pending;

        expect(render).not.toHaveBeenCalled();
        render.mockRestore();
    });
});
