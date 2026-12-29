import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CineClubProposals from '../src/app/features/cineclub/CineClubProposals.vue';
import CineClubWatched from '../src/app/features/cineclub/CineClubWatched.vue';
import CineClubDashboard from '../src/app/features/cineclub/CineClubDashboard.vue';
import { CINECLUB_MOVIE_LOADER, type CineClubDataSource } from '../src/app/features/cineclub/cineclub.contract';
import type { CineClubProposal } from '../src/app/data/repositories/cineclub-repository';
import { calendarSource } from './cineclub-calendar-fixtures';
import * as cineClubFormat from '../src/app/features/cineclub/cineclub-format';

const proposal = (id: number): CineClubProposal => ({ id: `proposal-${id}`, tmdbId: id, title: `Film ${id}`, posterPath: null,
    proposedBy: 'me', proposedAt: null, votes: { like: 0, neutral: 0, dislike: 0 }, voters: { like: [], neutral: [], dislike: [] }, myVote: null });
function source(): CineClubDataSource {
    return { getProposals: vi.fn().mockResolvedValue([proposal(1), proposal(2)]), vote: vi.fn(), removeVote: vi.fn(),
        getWatchedFilms: vi.fn().mockResolvedValue([{ id: 'watched-1', tmdbId: 1, title: 'Voto zero', posterPath: null, watchDate: '2026-11-01', avgRating: 0, ratingCount: 1 }]),
        getDashboard: vi.fn().mockResolvedValue({ members: [], topFilms: [], daVedereCount: 2, vistiCount: 1 }), calendar: calendarSource() } as unknown as CineClubDataSource;
}
let wrapper: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false }))); });
afterEach(() => { wrapper?.unmount(); wrapper = undefined; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('CineClub collections share the personal collection UI', () => {
    it('removes a film from Da Vedere after the last like is removed', async () => {
        const dataSource = source();
        vi.mocked(dataSource.getProposals).mockResolvedValue([
            { ...proposal(1), myVote: 'like', votes: { like: 1, neutral: 0, dislike: 0 } },
            { ...proposal(2), votes: { like: 1, neutral: 0, dislike: 0 } }
        ]);
        wrapper = mount(CineClubProposals, { props: { dataSource } }); await flushPromises();
        expect(wrapper.get('.vote-btn').attributes('aria-pressed')).toBe('true');
        await wrapper.get('.vote-btn').trigger('click'); await flushPromises();
        expect(dataSource.removeVote).toHaveBeenCalledWith('proposal-1');
        expect(wrapper.find('[data-movie-id="1"]').exists()).toBe(false);
        expect(wrapper.find('[data-movie-id="2"]').exists()).toBe(true);
    });

    it('sorts ascending by likes and exports only the preference count', async () => {
        localStorage.setItem('cineclub-da-vedere-view', 'list');
        const dataSource = source();
        vi.mocked(dataSource.getProposals).mockResolvedValue([
            { ...proposal(1), votes: { like: 1, neutral: 10, dislike: 0 } },
            { ...proposal(2), votes: { like: 4, neutral: 0, dislike: 99 } }
        ]);
        const download = vi.spyOn(cineClubFormat, 'downloadCineClubFile').mockImplementation(() => {});
        wrapper = mount(CineClubProposals, { props: { dataSource } }); await flushPromises();
        expect(wrapper.get('.collection-row').attributes('data-movie-id')).toBe('2');
        await wrapper.get('#cineclub-da-vedere-sort').trigger('click');
        await wrapper.get('#cineclub-da-vedere-sort-options [data-value="fewest-votes"]').trigger('click');
        expect(wrapper.get('.collection-row').attributes('data-movie-id')).toBe('1');
        await wrapper.findAll('.cineclub-export-btn')[0]!.trigger('click');
        expect(download.mock.calls[0]?.[0]).toBe('\uFEFFTitolo,Preferenze\n"Film 1",1\n"Film 2",4');
        await wrapper.findAll('.cineclub-export-btn')[1]!.trigger('click');
        expect(JSON.parse(String(download.mock.calls[1]?.[0]))).toEqual([{ titolo: 'Film 1', preferenze: 1 }, { titolo: 'Film 2', preferenze: 4 }]);
    });

    it('uses the same list table and inspector, preserves selection and opens details explicitly', async () => {
        localStorage.setItem('cineclub-da-vedere-view', 'list');
        wrapper = mount(CineClubProposals, { props: { dataSource: source() }, global: { provide: {
            [CINECLUB_MOVIE_LOADER as symbol]: vi.fn(async id => ({ id, title: `Film ${id}`, director: 'Regista', year: 2001, runtime: 120, overview: `Trama ${id}` }))
        } } });
        await flushPromises();
        expect(wrapper.get('[data-view="list"]').attributes('aria-pressed')).toBe('true');
        expect(wrapper.findAll('th').map(cell => cell.text())).toEqual(['Film', 'Anno', 'Durata']);
        expect(wrapper.get('.collection-row').text()).toContain('120 min');
        await wrapper.get('[data-movie-id="2"] .movie-list-title-button').trigger('click');
        expect(wrapper.get('.collection-inspector').attributes('data-inspector-movie-id')).toBe('2');
        expect(wrapper.get('.collection-inspector-overview').text()).toBe('Trama 2');
        expect(wrapper.emitted('openMovie')).toBeUndefined();
        await wrapper.get('.collection-inspector-quiet-actions button').trigger('click');
        expect(wrapper.emitted('openMovie')).toEqual([[2]]);
    });

    it('opens a row directly on narrow windows where the inspector is hidden', async () => {
        localStorage.setItem('cineclub-da-vedere-view', 'list');
        vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
        wrapper = mount(CineClubProposals, { props: { dataSource: source() } }); await flushPromises();
        await wrapper.get('[data-movie-id="2"] .movie-list-title-button').trigger('click');
        expect(wrapper.emitted('openMovie')).toEqual([[2]]);
    });

    it('shows zero as a club rating on the shared grid without exposing personal mutations', async () => {
        wrapper = mount(CineClubWatched, { props: { dataSource: source() } }); await flushPromises();
        expect(wrapper.get('.movie-card .movie-rating-value').text()).toBe('0.0');
        expect(wrapper.get('.movie-rating-caption').text()).toContain('Voto medio');
        expect(wrapper.text()).not.toContain('Il tuo voto');
        expect(wrapper.find('[data-action="remove"], [data-action="watched"], [data-action="watchlist"], [data-action="proponi-club"]').exists()).toBe(false);
        expect(wrapper.find('.movie-rating-button').exists()).toBe(false);
        await wrapper.get('.club-participants-button').trigger('click');
        expect(wrapper.emitted('openRatings')).toEqual([[1]]);
        expect(wrapper.emitted('openMovie')).toBeUndefined();
        await wrapper.get('.movie-title-button').trigger('click');
        expect(wrapper.emitted('openMovie')).toEqual([[1]]);
    });

    it('retains preferences, scheduling and the full random pool without optimistic votes', async () => {
        localStorage.setItem('cineclub-da-vedere-view', 'list');
        const dataSource = source(); let resolveVote!: () => void;
        vi.mocked(dataSource.vote).mockReturnValue(new Promise<void>(resolve => { resolveVote = resolve; }));
        wrapper = mount(CineClubProposals, { props: { dataSource } }); await flushPromises();
        await wrapper.get('[data-vote-type="like"]').trigger('click');
        expect(wrapper.get('[data-vote-type="like"]').attributes('aria-pressed')).toBe('false');
        expect(wrapper.findAll('.vote-btn').every(button => button.attributes('disabled') !== undefined)).toBe(true);
        resolveVote(); await flushPromises();
        expect(wrapper.get('[data-vote-type="like"]').attributes('aria-pressed')).toBe('true');
        await wrapper.get('.collection-inspector-actions > .collection-inspector-action').trigger('click');
        expect(wrapper.emitted('scheduleMovie')?.[0]?.[0]).toEqual(expect.objectContaining({ tmdbId: 1 }));
        await wrapper.get('#cineclub-proposals-search').setValue('Film 1');
        vi.spyOn(Math, 'random').mockReturnValue(.99);
        await wrapper.get('#cineclub-da-vedere-random').trigger('click');
        expect(wrapper.emitted('randomMovie')).toEqual([[2]]);
    });

    it('defaults to grid first and persists the club view separately from personal lists', async () => {
        localStorage.setItem('movietracker_watchlist_view', 'grid');
        wrapper = mount(CineClubProposals, { props: { dataSource: source() } }); await flushPromises();
        expect(wrapper.findAll('.view-toggle button').map(button => button.attributes('data-view'))).toEqual(['grid', 'list']);
        expect(wrapper.get('[data-view="grid"]').attributes('aria-pressed')).toBe('true');
        expect(wrapper.findAll('.movie-card')).toHaveLength(2);
        await wrapper.get('[data-view="list"]').trigger('click');
        expect(localStorage.getItem('cineclub-da-vedere-view')).toBe('list');
        expect(localStorage.getItem('movietracker_watchlist_view')).toBe('grid');
    });

    it('offers access to the full collection without mounting it inside the dashboard', async () => {
        wrapper = mount(CineClubDashboard, { props: { dataSource: source() } }); await flushPromises();
        await wrapper.get('#cineclub-da-vedere-counter').trigger('click');
        expect(wrapper.emitted('navigate')).toEqual([['da-vedere']]);
        expect(wrapper.findComponent(CineClubProposals).exists()).toBe(false);
        expect(wrapper.find('[role="tablist"]').exists()).toBe(false);
    });
});
