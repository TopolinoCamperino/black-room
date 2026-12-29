// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { movieActionFeatureMethods } from '../src/js/features/movie-actions.js';

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
}

function source(overrides = {}) {
    return {
        getMyFilmRating: vi.fn().mockResolvedValue({ found: false }),
        markWatched: vi.fn().mockResolvedValue({ data: { created: true } }),
        rateFilm: vi.fn().mockResolvedValue({}),
        getProposals: vi.fn().mockResolvedValue([]),
        deleteProposal: vi.fn().mockResolvedValue({}),
        removeUserFilm: vi.fn().mockResolvedValue({}),
        ...overrides
    };
}

function context(clubId, dataSource) {
    return { clubId, clubName: clubId, dataSource, isValid: () => true };
}

function prepareWatchedForm() {
    document.body.innerHTML = `
        <div id="cineclub-watched-toggle-row"><input id="visto-con-cineclub-toggle" type="checkbox">
            <div id="cineclub-watched-selection" hidden><select id="cineclub-watched-club"></select>
                <p id="cineclub-watched-status"></p><p id="cineclub-watched-error" hidden></p>
                <button id="cineclub-watched-retry" hidden>Riprova</button>
            </div>
        </div>
        <input id="movie-rating" value="8.5"><textarea id="movie-comment">Review</textarea>
        <input id="watch-date" value="2026-10-23"><input id="watch-location" value="Cinema">
        <button id="watched-form-save"><span>Salva</span></button>`;
}

function membership({ activeClub = null, clubs, sources }) {
    return {
        isMember: !!activeClub,
        activeClub,
        dataSource: activeClub ? sources[activeClub.id] : null,
        clubs,
        hasClubs: clubs.length > 0,
        proposedTmdbIds: new Set(),
        initialize: vi.fn().mockResolvedValue(undefined),
        contextForClub: vi.fn(id => sources[id] ? context(id, sources[id]) : null)
    };
}

function makeFeature(overrides = {}) {
    return {
        ...movieActionFeatureMethods,
        currentWatchedMovie: { id: 550, title: 'Fight Club', posterPath: '/poster.jpg' },
        currentPage: 'home',
        database: {
            cacheMovie: vi.fn().mockResolvedValue(undefined),
            addToWatchedWithDetails: vi.fn().mockResolvedValue(undefined)
        },
        movieDetail: { updateActionButtons: vi.fn() },
        buttonStateCache: new Map(),
        updateAllMovieCardsForMovie: vi.fn(),
        updateAllCounters: vi.fn().mockResolvedValue(undefined),
        refreshCurrentPage: vi.fn().mockResolvedValue(undefined),
        _refreshStatsIfVisible: vi.fn(),
        showLoading: vi.fn(),
        showNotification: vi.fn(),
        hideWatchedForm: vi.fn(),
        ...overrides
    };
}

function setToggle(checked) {
    const toggle = document.getElementById('visto-con-cineclub-toggle');
    toggle.checked = checked;
    toggle.dispatchEvent(new Event('change', { bubbles: true }));
}

function selectClub(id) {
    const select = document.getElementById('cineclub-watched-club');
    select.value = id;
    select.dispatchEvent(new Event('change', { bubbles: true }));
}

beforeEach(() => {
    prepareWatchedForm();
});

afterEach(() => {
    document.body.innerHTML = '';
    window.cineclubMembership = undefined;
    window.cineclubFeature = undefined;
});

describe('watched CineClub club selection', () => {
    it('preselects the notified club even when the attendee has no club rating yet', async () => {
        const clubA = { id: 'a', name: 'A' };
        const clubB = { id: 'b', name: 'B' };
        const dataSource = source();
        dataSource.getMyFilmRating.mockResolvedValue({ found: true, rating: null });
        window.cineclubMembership = membership({ activeClub: clubA, clubs: [clubA, clubB], sources: { a: source(), b: dataSource } });
        const feature = makeFeature();
        feature.setupWatchedCineClubSelection({ id: 550 }, { editing: true, ratingClubId: 'b' });
        await vi.waitFor(() => expect(feature.getWatchedCineClubSelection()).toMatchObject({
            valid: true, enabled: true, context: { clubId: 'b' }
        }));
        expect(dataSource.getMyFilmRating).toHaveBeenCalledWith(550);
    });

    it('saves attendance without giving the slider’s default score', async () => {
        document.getElementById('movie-rating').insertAdjacentHTML('beforebegin',
            '<input type="checkbox" id="watched-rating-enabled">');
        const clubSource = source({ getMyFilmRating: vi.fn().mockResolvedValue({ found: true, rating: null }) });
        window.cineclubMembership = membership({ clubs: [{ id: 'b' }], sources: { b: clubSource } });
        const feature = makeFeature();
        feature.setupWatchedCineClubSelection(feature.currentWatchedMovie, { editing: true, ratingClubId: 'b' });
        await vi.waitFor(() => expect(feature.getWatchedCineClubSelection()).toMatchObject({ valid: true, enabled: true }));
        await feature.saveWatchedForm();
        expect(feature.database.addToWatchedWithDetails).toHaveBeenCalledWith(550, expect.objectContaining({ rating: null }));
        expect(clubSource.rateFilm).toHaveBeenCalledWith(expect.objectContaining({ rating: null }));
    });

    it.each(['home', 'watchlist'])('aggiorna scheda, cache e card solo dopo il salvataggio personale da %s', async currentPage => {
        const saved = deferred();
        const feature = makeFeature({ currentPage });
        feature.database.addToWatchedWithDetails.mockReturnValueOnce(saved.promise);
        const saving = feature.saveWatchedForm();
        await vi.waitFor(() => expect(feature.database.addToWatchedWithDetails).toHaveBeenCalledOnce());
        expect(feature.movieDetail.updateActionButtons).not.toHaveBeenCalled();
        expect(feature.buttonStateCache.has(550)).toBe(false);
        expect(feature.updateAllMovieCardsForMovie).not.toHaveBeenCalled();
        saved.resolve();
        await saving;
        expect(feature.movieDetail.updateActionButtons).toHaveBeenCalledExactlyOnceWith('watched', 550, 8.5);
        expect(feature.buttonStateCache.get(550)).toBe('watched');
        expect(feature.updateAllMovieCardsForMovie).toHaveBeenCalledExactlyOnceWith(550, 'watched');
        expect(feature.hideWatchedForm).toHaveBeenCalledExactlyOnceWith(true);
    });

    it('mantiene lo stato precedente della scheda quando il salvataggio personale fallisce', async () => {
        const feature = makeFeature();
        feature.database.addToWatchedWithDetails.mockRejectedValueOnce(new Error('offline'));
        await feature.saveWatchedForm();
        expect(feature.movieDetail.updateActionButtons).not.toHaveBeenCalled();
        expect(feature.updateAllMovieCardsForMovie).not.toHaveBeenCalled();
        expect(feature.buttonStateCache.has(550)).toBe(false);
        expect(feature.hideWatchedForm).not.toHaveBeenCalled();
    });

    it('aggiorna la scheda personale prima di una sincronizzazione club lenta o fallita', async () => {
        const clubSaved = deferred();
        const data = source({ markWatched: vi.fn(() => clubSaved.promise) });
        window.cineclubMembership = membership({ clubs: [{ id: 'a' }], sources: { a: data } });
        const feature = makeFeature();
        feature.setupWatchedCineClubSelection(feature.currentWatchedMovie);
        setToggle(true);
        await vi.waitFor(() => expect(feature.watchedCineClubSelection.pending).toBe(false));
        const saving = feature.saveWatchedForm();
        await vi.waitFor(() => expect(data.markWatched).toHaveBeenCalledOnce());
        expect(feature.movieDetail.updateActionButtons).toHaveBeenCalledExactlyOnceWith('watched', 550, 8.5);
        expect(feature.buttonStateCache.get(550)).toBe('watched');
        clubSaved.reject(new Error('offline'));
        await saving;
        expect(feature.movieDetail.updateActionButtons).toHaveBeenCalledTimes(1);
        expect(feature.buttonStateCache.get(550)).toBe('watched');
    });

    it('shows the toggle with memberships even without an active club and requires an explicit multi-club choice', async () => {
        const sources = { a: source(), b: source() };
        window.cineclubMembership = membership({ clubs: [{ id: 'a', name: 'Club A' }, { id: 'b', name: 'Club B' }], sources });
        const feature = makeFeature();
        feature.setupWatchedCineClubSelection(feature.currentWatchedMovie);

        await vi.waitFor(() => expect(document.getElementById('cineclub-watched-toggle-row').style.display).toBe('flex'));
        expect(document.getElementById('visto-con-cineclub-toggle').checked).toBe(false);
        expect(document.getElementById('cineclub-watched-club').value).toBe('');
        setToggle(true);
        const result = feature.getWatchedCineClubSelection();
        expect(result.valid).toBe(false);
        expect(document.getElementById('cineclub-watched-club').required).toBe(true);
    });

    it('saves the checked selection to B only and preserves the captured B context if the dropdown changes', async () => {
        const sourceA = source();
        const sourceB = source();
        window.cineclubMembership = membership({ clubs: [{ id: 'a' }, { id: 'b' }], sources: { a: sourceA, b: sourceB } });
        const feature = makeFeature();
        feature.setupWatchedCineClubSelection(feature.currentWatchedMovie);
        setToggle(true);
        selectClub('b');
        await vi.waitFor(() => expect(feature.getWatchedCineClubSelection().context?.clubId).toBe('b'));
        const captured = feature.getWatchedCineClubSelection();
        selectClub('a');
        await vi.waitFor(() => expect(feature.watchedCineClubSelection.context.clubId).toBe('a'));
        expect(captured.context.clubId).toBe('b');
        expect(captured.context.dataSource).toBe(sourceB);

        // Save while the form still contains B's selection.
        selectClub('b');
        await vi.waitFor(() => expect(feature.watchedCineClubSelection.context.clubId).toBe('b'));
        await feature.saveWatchedForm();
        expect(feature.database.cacheMovie).toHaveBeenCalledOnce();
        expect(feature.database.addToWatchedWithDetails).toHaveBeenCalledOnce();
        expect(sourceB.markWatched).toHaveBeenCalledOnce();
        expect(sourceB.rateFilm).toHaveBeenCalledOnce();
        expect(sourceA.markWatched).not.toHaveBeenCalled();
        expect(sourceA.rateFilm).not.toHaveBeenCalled();
    });

    it('hydrates edit mode for active B and removes only B when unchecked', async () => {
        const sourceA = source();
        const sourceB = source({ getMyFilmRating: vi.fn().mockResolvedValue({ found: true }) });
        window.cineclubMembership = membership({ activeClub: { id: 'b' }, clubs: [{ id: 'a' }, { id: 'b' }], sources: { a: sourceA, b: sourceB } });
        const feature = makeFeature();
        feature.setupWatchedCineClubSelection(feature.currentWatchedMovie, { editing: true });
        await vi.waitFor(() => expect(document.getElementById('visto-con-cineclub-toggle').checked).toBe(true));
        setToggle(false);
        const selection = feature.getWatchedCineClubSelection();
        expect(selection.removeContext.clubId).toBe('b');

        await feature.saveWatchedForm();
        expect(sourceB.removeUserFilm).toHaveBeenCalledWith(550);
        expect(sourceA.removeUserFilm).not.toHaveBeenCalled();
        expect(sourceA.markWatched).not.toHaveBeenCalled();
        expect(sourceB.markWatched).not.toHaveBeenCalled();
    });

    it('resets a removal request when switching to another club with an existing rating', async () => {
        const sources = { a: source({ getMyFilmRating: vi.fn().mockResolvedValue({ found: true }) }), b: source({ getMyFilmRating: vi.fn().mockResolvedValue({ found: true }) }) };
        window.cineclubMembership = membership({ activeClub: { id: 'a' }, clubs: [{ id: 'a' }, { id: 'b' }], sources });
        const feature = makeFeature();
        feature.setupWatchedCineClubSelection(feature.currentWatchedMovie, { editing: true });
        await vi.waitFor(() => expect(document.getElementById('visto-con-cineclub-toggle').checked).toBe(true));
        setToggle(false);
        expect(feature.getWatchedCineClubSelection().removeContext.clubId).toBe('a');
        selectClub('b');
        await vi.waitFor(() => expect(document.getElementById('visto-con-cineclub-toggle').checked).toBe(true));
        expect(feature.getWatchedCineClubSelection().context.clubId).toBe('b');
        expect(feature.getWatchedCineClubSelection().removeContext).toBeNull();
        setToggle(false);
        expect(feature.getWatchedCineClubSelection().removeContext.clubId).toBe('b');
    });

    it('keeps the submitted club after the dropdown changes during the personal save', async () => {
        const sources = { a: source(), b: source() };
        window.cineclubMembership = membership({ clubs: [{ id: 'a' }, { id: 'b' }], sources });
        const feature = makeFeature();
        feature.setupWatchedCineClubSelection(feature.currentWatchedMovie);
        setToggle(true);
        selectClub('b');
        await vi.waitFor(() => expect(feature.watchedCineClubSelection.pending).toBe(false));
        const cached = deferred();
        feature.database.cacheMovie.mockReturnValueOnce(cached.promise);
        const saving = feature.saveWatchedForm();
        selectClub('a');
        cached.resolve();
        await saving;
        expect(sources.b.markWatched).toHaveBeenCalledOnce();
        expect(sources.b.rateFilm).toHaveBeenCalledOnce();
        expect(sources.a.markWatched).not.toHaveBeenCalled();
        expect(sources.a.rateFilm).not.toHaveBeenCalled();
    });

    it('blocks an edit with an unknown club rating and exposes its retry control', async () => {
        const data = source({ getMyFilmRating: vi.fn().mockRejectedValue(new Error('offline')) });
        window.cineclubMembership = membership({ activeClub: { id: 'b' }, clubs: [{ id: 'b' }], sources: { b: data } });
        const feature = makeFeature();
        feature.setupWatchedCineClubSelection(feature.currentWatchedMovie, { editing: true });
        await vi.waitFor(() => expect(feature.watchedCineClubSelection.error).toBe(true));
        expect(document.getElementById('cineclub-watched-selection').hidden).toBe(false);
        expect(document.getElementById('cineclub-watched-retry').hidden).toBe(false);
        await feature.saveWatchedForm();
        expect(feature.database.cacheMovie).not.toHaveBeenCalled();
        expect(data.removeUserFilm).not.toHaveBeenCalled();
    });

    it('does not let a delayed club A hydration overwrite B or a hidden form', async () => {
        const delayedA = deferred();
        const sourceA = source({ getMyFilmRating: vi.fn(() => delayedA.promise) });
        const sourceB = source({ getMyFilmRating: vi.fn().mockResolvedValue({ found: false }) });
        window.cineclubMembership = membership({ activeClub: { id: 'a' }, clubs: [{ id: 'a' }, { id: 'b' }], sources: { a: sourceA, b: sourceB } });
        const feature = makeFeature();
        feature.setupWatchedCineClubSelection(feature.currentWatchedMovie);
        selectClub('b');
        await vi.waitFor(() => expect(feature.watchedCineClubSelection.context.clubId).toBe('b'));
        await vi.waitFor(() => expect(sourceB.getMyFilmRating).toHaveBeenCalledOnce());
        expect(feature.watchedCineClubSelection.originalRating).toBe(false);

        feature.clearWatchedCineClubSelection();
        delayedA.resolve({ found: true });
        await vi.waitFor(() => expect(feature.watchedCineClubSelection).toBeNull());
        expect(feature.watchedCineClubSelection).toBeNull();
        expect(document.getElementById('visto-con-cineclub-toggle').checked).toBe(false);
    });

    it('shows a verification error and retries the selected club lookup', async () => {
        const sourceB = source({ getMyFilmRating: vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ found: false }) });
        window.cineclubMembership = membership({ activeClub: { id: 'b' }, clubs: [{ id: 'b' }], sources: { b: sourceB } });
        const feature = makeFeature();
        feature.setupWatchedCineClubSelection(feature.currentWatchedMovie);
        await vi.waitFor(() => expect(document.getElementById('cineclub-watched-retry').hidden).toBe(false));
        expect(document.getElementById('cineclub-watched-error').hidden).toBe(false);
        document.getElementById('cineclub-watched-retry').click();
        await vi.waitFor(() => expect(sourceB.getMyFilmRating).toHaveBeenCalledTimes(2));
        await vi.waitFor(() => expect(document.getElementById('cineclub-watched-error').hidden).toBe(true));
    });

    it('blocks personal writes before saving when the enabled picker selection is invalid', async () => {
        const sources = { a: source(), b: source() };
        window.cineclubMembership = membership({ clubs: [{ id: 'a' }, { id: 'b' }], sources });
        const feature = makeFeature();
        feature.setupWatchedCineClubSelection(feature.currentWatchedMovie);
        setToggle(true);

        await feature.saveWatchedForm();
        expect(feature.database.cacheMovie).not.toHaveBeenCalled();
        expect(feature.database.addToWatchedWithDetails).not.toHaveBeenCalled();
        expect(sources.a.markWatched).not.toHaveBeenCalled();
        expect(sources.b.markWatched).not.toHaveBeenCalled();
    });
});
