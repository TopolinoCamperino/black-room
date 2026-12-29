// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { movieActionFeatureMethods } from '../src/js/features/movie-actions.js';

function makeDataSource(overrides = {}) {
    return {
        getMyProposals: vi.fn().mockResolvedValue({ tmdbIds: [] }),
        createProposal: vi.fn().mockResolvedValue({ status: 201, data: {} }),
        vote: vi.fn().mockResolvedValue({ success: true }),
        markWatched: vi.fn().mockResolvedValue({ data: { created: true }, status: 201 }),
        rateFilm: vi.fn().mockResolvedValue({ success: true }),
        getProposals: vi.fn().mockResolvedValue([]),
        deleteProposal: vi.fn().mockResolvedValue({ success: true }),
        ...overrides
    };
}

function makeFeature() {
    return {
        ...movieActionFeatureMethods,
        showConfirmationModalAsync: vi.fn().mockResolvedValue(true),
        database: { getMovieStatus: vi.fn().mockResolvedValue('watchlist'), invalidateDataCache: vi.fn() },
        buttonStateCache: new Map(),
        updateAllMovieCardsForMovie: vi.fn(),
        updateAllCounters: vi.fn(),
        showNotification: vi.fn(),
        movieDetail: { updateActionButtons: vi.fn() }
    };
}

function selectClub(id, dataSource) {
    window.cineclubMembership.activeClub = { id };
    window.cineclubMembership.dataSource = dataSource;
    window.cineclubMembership.isMember = true;
}

function actionContext(id, dataSource, isValid = () => true) {
    return { clubId: id, clubName: id.toUpperCase(), dataSource, isValid };
}

beforeEach(() => {
    window.cineclubMembership = {
        isMember: true,
        hasClubs: false,
        clubs: [],
        activeClub: null,
        dataSource: null,
        proposedTmdbIds: new Set(),
        initialize: vi.fn().mockResolvedValue(undefined),
        chooseProposalClub: vi.fn()
    };
});

afterEach(() => {
    window.cineclubMembership = undefined;
});

describe('CineClub movie actions use the selected club scope', () => {
    it('writes a proposal only to the picked club B while A is active', async () => {
        const sourceA = makeDataSource();
        const sourceB = makeDataSource();
        const feature = makeFeature();
        selectClub('club-a', sourceA);
        window.cineclubMembership.clubs = [{ id: 'club-a' }, { id: 'club-b' }];
        window.cineclubMembership.hasClubs = true;
        window.cineclubMembership.chooseProposalClub.mockResolvedValue(actionContext('club-b', sourceB));

        await expect(feature.handleProponiAlCineClub(550, null, {
            title: 'Fight Club', posterPath: '/poster.jpg'
        })).resolves.toBe(true);

        expect(window.cineclubMembership.chooseProposalClub).toHaveBeenCalledWith({ tmdbId: 550, title: 'Fight Club' });
        expect(sourceA.createProposal).not.toHaveBeenCalled();
        expect(sourceB.createProposal).toHaveBeenCalledWith({ tmdb_id: 550, title: 'Fight Club', poster_path: '/poster.jpg' });
    });

    it('does not write when the picker is cancelled', async () => {
        const sourceA = makeDataSource();
        const feature = makeFeature();
        selectClub('club-a', sourceA);
        window.cineclubMembership.chooseProposalClub.mockResolvedValue(null);

        await expect(feature.handleProponiAlCineClub(550, null, { title: 'Fight Club' })).resolves.toBe(false);
        expect(sourceA.createProposal).not.toHaveBeenCalled();
    });

    it('allows the same film to be proposed to B when it is already proposed in A', async () => {
        const sourceA = makeDataSource();
        const sourceB = makeDataSource();
        const feature = makeFeature();
        selectClub('club-a', sourceA);
        window.cineclubMembership.proposedTmdbIds = new Set([550]);
        window.cineclubMembership.chooseProposalClub.mockResolvedValue(actionContext('club-b', sourceB));

        await expect(feature.handleProponiAlCineClub(550, null, { title: 'Fight Club' })).resolves.toBe(true);
        expect(sourceB.createProposal).toHaveBeenCalledOnce();
        expect(sourceA.createProposal).not.toHaveBeenCalled();
    });

    it('updates the personal watchlist state after proposing a film', async () => {
        const source = makeDataSource();
        const feature = makeFeature();
        window.cineclubMembership.chooseProposalClub.mockResolvedValue(actionContext('club-a', source));
        await expect(feature.handleProponiAlCineClub(550, null, { title: 'Fight Club' })).resolves.toBe(true);
        expect(feature.updateAllMovieCardsForMovie).toHaveBeenCalledWith(550, 'watchlist');
        expect(feature.movieDetail.updateActionButtons).toHaveBeenCalledWith('watchlist', 550);
        expect(window.cineclubMembership.proposedTmdbIds.has(550)).toBe(true);
    });

    it.each([true, false])("requires confirmation (%s) before removing only the current user's like", async confirmed => {
        const source = makeDataSource({
            getProposals: vi.fn().mockResolvedValue([{ id: 'proposal-a', tmdbId: 550, myVote: 'like' }]),
            removeVote: vi.fn().mockResolvedValue(undefined)
        });
        const feature = makeFeature();
        feature.showConfirmationModalAsync.mockResolvedValue(confirmed);
        window.cineclubMembership.proposedTmdbIds = new Set([550]);
        window.cineclubMembership.chooseProposalClub.mockResolvedValue(actionContext('club-a', source));
        window.cineclubMembership.refreshProposalLikes = vi.fn(async () => {
            window.cineclubMembership.proposedTmdbIds = new Set();
        });
        await expect(feature.handleProponiAlCineClub(550, null, { title: 'Fight Club' })).resolves.toBe(confirmed);
        expect(feature.showConfirmationModalAsync).toHaveBeenCalledOnce();
        expect(source.removeVote.mock.calls).toEqual(confirmed ? [['proposal-a']] : []);
        expect(source.createProposal).not.toHaveBeenCalled();
        expect(source.deleteProposal).not.toHaveBeenCalled();
        expect(feature.database.invalidateDataCache).not.toHaveBeenCalled();
        expect(window.cineclubMembership.proposedTmdbIds.has(550)).toBe(!confirmed);
    });
});
