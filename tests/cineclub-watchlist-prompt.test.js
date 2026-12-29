// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { movieActionFeatureMethods } from '../src/js/features/movie-actions.js';

const movie = { id: 550, title: 'Fight Club', posterPath: '/poster.jpg' };

function makeFeature(page = 'home', status = null) {
    return {
        ...movieActionFeatureMethods,
        api: { getMovieDetails: vi.fn().mockResolvedValue(movie) },
        database: {
            getMovieStatus: vi.fn().mockResolvedValue(status),
            cacheMovie: vi.fn().mockResolvedValue(undefined),
            updateMovieStatus: vi.fn().mockResolvedValue(undefined)
        },
        buttonStateCache: new Map(), currentPage: page,
        updateAllCounters: vi.fn().mockResolvedValue(undefined),
        refreshCurrentPage: vi.fn().mockResolvedValue(undefined),
        _refreshStatsIfVisible: vi.fn(), showNotification: vi.fn(),
        showConfirmationModalAsync: vi.fn().mockResolvedValue(true),
        promptCineClubProposalAfterWatchlist: vi.fn(),
        handleProponiAlCineClub: vi.fn(),
        loadHomeWatchlistSpotlight: vi.fn().mockResolvedValue(undefined)
    };
}

beforeEach(() => {
    window.i18n = { t: vi.fn(key => key) };
    globalThis.authManager = { isUserAuthenticated: () => true };
    window.cineclubMembership = {
        hasClubs: true, isMember: true, clubs: [{ id: 'club-a' }, { id: 'club-b' }],
        initialize: vi.fn().mockResolvedValue(undefined), chooseProposalClub: vi.fn()
    };
});
afterEach(() => {
    document.body.innerHTML = '';
    window.cineclubMembership = undefined;
    window.i18n = undefined;
    delete globalThis.authManager;
});

describe('salvataggio Da Vedere separato dalle proposte CineClub', () => {
    it.each(['home', 'watchlist', 'watched'])('salva da %s senza aprire proposte o selezione club', async page => {
        const feature = makeFeature(page);
        await expect(feature.handleMovieAction(550, 'watchlist')).resolves.toBe(true);
        expect(feature.database.updateMovieStatus).toHaveBeenCalledWith(550, 'watchlist', null, null, movie);
        expect(feature.updateAllCounters).toHaveBeenCalledOnce();
        expect(feature.promptCineClubProposalAfterWatchlist).not.toHaveBeenCalled();
        expect(feature.handleProponiAlCineClub).not.toHaveBeenCalled();
        expect(window.cineclubMembership.initialize).not.toHaveBeenCalled();
        expect(window.cineclubMembership.chooseProposalClub).not.toHaveBeenCalled();
        if (page === 'home') expect(feature.loadHomeWatchlistSpotlight).toHaveBeenCalledOnce();
    });

    it('conserva la conferma dello spostamento da Visti senza proporre il film al club', async () => {
        const feature = makeFeature('watched', 'watched');
        await expect(feature.handleMovieAction(550, 'watchlist')).resolves.toBe(true);
        expect(feature.showConfirmationModalAsync).toHaveBeenCalledOnce();
        expect(feature.promptCineClubProposalAfterWatchlist).not.toHaveBeenCalled();
        expect(window.cineclubMembership.chooseProposalClub).not.toHaveBeenCalled();
    });

    it('non aggiorna lo spotlight se il salvataggio fallisce', async () => {
        const feature = makeFeature();
        feature.database.updateMovieStatus.mockRejectedValueOnce(new Error('write failed'));
        await expect(feature.handleMovieAction(550, 'watchlist')).resolves.toBe(false);
        expect(feature.loadHomeWatchlistSpotlight).not.toHaveBeenCalled();
        expect(window.cineclubMembership.chooseProposalClub).not.toHaveBeenCalled();
    });

    it('abilita il tasto CineClub nelle griglie Home e delega un solo click alla proposta', async () => {
        document.body.innerHTML = '<div id="home-page"><div id="recent-movies"></div></div>';
        const container = document.getElementById('recent-movies');
        const feature = {
            ...movieActionFeatureMethods,
            i18n: { t: key => key },
            ensureMovieActionEventListeners: vi.fn(),
            updateHomeMovieButtonStates: vi.fn(),
            showMovieDetail: vi.fn(), handleMovieAction: vi.fn(),
            handleProponiAlCineClub: vi.fn()
        };
        window.i18n = undefined;
        await feature.renderMovieGrid('recent-movies', [movie]);
        feature.setupMovieCardListeners(container);
        const button = container.querySelector('[data-action="proponi-club"]');
        expect(button).not.toBeNull();
        button.querySelector('i').click();
        expect(feature.handleProponiAlCineClub).toHaveBeenCalledExactlyOnceWith(550, button);
        expect(feature.handleMovieAction).not.toHaveBeenCalled();
        expect(feature.showMovieDetail).not.toHaveBeenCalled();
    });
});
