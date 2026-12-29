// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { movieActionFeatureMethods } from '../src/js/features/movie-actions.js';

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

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
        cineClubProposalsLoaded: false,
        cineClubProposalsSource: null,
        updateCineClubProposalButtons: vi.fn(),
        showNotification: vi.fn(),
        movieDetail: { updateCineClubProposalState: vi.fn() }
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
    it('discards a delayed proposal-list response after switching from club A to B', async () => {
        const delayedA = deferred();
        const sourceA = makeDataSource({ getMyProposals: vi.fn(() => delayedA.promise) });
        const sourceB = makeDataSource();
        const feature = makeFeature();
        selectClub('club-a', sourceA);
        const listA = feature.loadMyProposals();

        const clubBSet = new Set([900]);
        selectClub('club-b', sourceB);
        window.cineclubMembership.proposedTmdbIds = clubBSet;
        delayedA.resolve({ tmdbIds: [550] });
        await listA;

        expect(window.cineclubMembership.proposedTmdbIds).toBe(clubBSet);
        expect([...clubBSet]).toEqual([900]);
        expect(feature.cineClubProposalsLoaded).toBe(false);
    });

    it('reuses loaded proposals for the same repository and reloads when returning with a new instance', async () => {
        const sourceA1 = makeDataSource({ getMyProposals: vi.fn().mockResolvedValue({ tmdbIds: [550] }) });
        const sourceB = makeDataSource({ getMyProposals: vi.fn().mockResolvedValue({ tmdbIds: [680] }) });
        const sourceA2 = makeDataSource({ getMyProposals: vi.fn().mockResolvedValue({ tmdbIds: [551] }) });
        const feature = makeFeature();

        selectClub('club-a', sourceA1);
        await feature.loadMyProposals();
        await feature.loadMyProposals();
        expect(sourceA1.getMyProposals).toHaveBeenCalledOnce();

        selectClub('club-b', sourceB);
        await feature.loadMyProposals();
        selectClub('club-a', sourceA2);
        await feature.loadMyProposals();

        expect(sourceB.getMyProposals).toHaveBeenCalledOnce();
        expect(sourceA2.getMyProposals).toHaveBeenCalledOnce();
        expect([...window.cineclubMembership.proposedTmdbIds]).toEqual([551]);
        expect(feature.cineClubProposalsSource).toBe(sourceA2);
    });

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

    it('does not add a completed club A proposal to club B local state', async () => {
        const pendingProposal = deferred();
        const sourceA = makeDataSource({ createProposal: vi.fn(() => pendingProposal.promise) });
        const sourceB = makeDataSource();
        const feature = makeFeature();
        const clubBSet = new Set([680]);
        selectClub('club-a', sourceA);
        window.cineclubMembership.proposedTmdbIds = new Set();
        window.cineclubMembership.clubs = [{ id: 'club-a' }, { id: 'club-b' }];
        window.cineclubMembership.hasClubs = true;
        window.cineclubMembership.chooseProposalClub.mockResolvedValue(actionContext('club-a', sourceA));

        const proposal = feature.handleProponiAlCineClub(550, null, {
            id: 550, title: 'Fight Club', posterPath: '/poster.jpg'
        });
        selectClub('club-b', sourceB);
        window.cineclubMembership.proposedTmdbIds = clubBSet;
        pendingProposal.resolve({ status: 201, data: {} });
        await expect(proposal).resolves.toBe(true);

        expect(sourceA.createProposal).toHaveBeenCalledOnce();
        expect(sourceB.createProposal).not.toHaveBeenCalled();
        expect(window.cineclubMembership.proposedTmdbIds).toBe(clubBSet);
        expect([...clubBSet]).toEqual([680]);
        expect(feature.updateCineClubProposalButtons).not.toHaveBeenCalled();
        expect(feature.movieDetail.updateCineClubProposalState).not.toHaveBeenCalled();
    });
});
