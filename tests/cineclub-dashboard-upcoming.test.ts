import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CineClubDashboard from '../src/app/features/cineclub/CineClubDashboard.vue';
import { CINECLUB_CALENDAR_CHANGED_EVENT, type CineClubScreening } from '../src/app/data/repositories/cineclub-calendar-types';
import type { CineClubDataSource } from '../src/app/features/cineclub/cineclub.contract';
import { calendarSource, screening } from './cineclub-calendar-fixtures';

function source(events: CineClubScreening[] = []) {
    const calendar = calendarSource();
    vi.mocked(calendar.getUpcomingScreenings).mockResolvedValue(events);
    const dataSource: CineClubDataSource = {
        calendar,
        getDashboard: vi.fn().mockResolvedValue({ members: [], topFilms: [], daVedereCount: 1, vistiCount: 0 }),
        getProposals: vi.fn().mockResolvedValue([{ id: 'proposal-1', tmdbId: 42, title: 'Da proporre', posterPath: null,
            proposedBy: 'me', proposedAt: null, votes: { like: 0, neutral: 0, dislike: 0 }, voters: { like: [], neutral: [], dislike: [] }, myVote: null }]),
        getWatchedFilms: vi.fn().mockResolvedValue([]), getUsers: vi.fn(), vote: vi.fn(), removeVote: vi.fn(),
        getWatchedFilmRatings: vi.fn(), createProposal: vi.fn(), deleteProposal: vi.fn(), getMyProposals: vi.fn(),
        markWatched: vi.fn(), updateWatchedDate: vi.fn(), removeWatchedFilm: vi.fn(), getMyFilmRating: vi.fn(), rateFilm: vi.fn(), removeUserFilm: vi.fn()
    };
    return { dataSource, calendar };
}
let wrapper: VueWrapper | undefined;
beforeEach(() => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2030-06-01T10:00:00Z'));
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
});
afterEach(() => { wrapper?.unmount(); wrapper = undefined; vi.restoreAllMocks(); vi.useRealTimers(); });
const tickets = () => wrapper!.findAll('[data-upcoming-screening]');
const proposals = () => wrapper!.findAll('[data-proposal-id]');
const openStatistics = async () => {
    await wrapper!.get('#club-stats-title + button').trigger('click');
    expect(wrapper!.emitted('navigate')).toContainEqual(['statistiche']);
    await wrapper!.setProps({ showStatistics: true });
};
const statistics = () => wrapper!.get<HTMLElement>('#cineclub-statistics-panel').element;

describe('CineClub home — scheduled events priority', () => {
    it('updates and reorders the proposal queue after voting while keeping event tickets', async () => {
        const { dataSource } = source([screening()]);
        const [first] = await dataSource.getProposals();
        const second = { ...first!, id: 'proposal-2', tmdbId: 43, title: 'Secondo film' };
        vi.mocked(dataSource.getProposals).mockResolvedValue([first!, second]);
        vi.mocked(dataSource.vote).mockImplementation(async () => {
            vi.mocked(dataSource.getProposals).mockResolvedValue([first!, { ...second, votes: { ...second.votes, like: 1 }, myVote: 'like' }]);
            return { status: 200, data: {} };
        });
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(proposals().map(row => row.attributes('data-proposal-id'))).toEqual(['proposal-1', 'proposal-2']);
        await wrapper.get('[data-proposal-id="proposal-2"] .club-home-vote').trigger('click'); await flushPromises();
        expect(dataSource.vote).toHaveBeenCalledWith({ proposal_id: 'proposal-2', vote_type: 'like' });
        expect(proposals().map(row => row.attributes('data-proposal-id'))).toEqual(['proposal-2', 'proposal-1']);
        expect(tickets()).toHaveLength(1);
        await wrapper.get('[data-proposal-id="proposal-1"] .club-queue-film').trigger('click');
        expect(wrapper.emitted('openMovie')).toEqual([[42]]);
    });

    it('prioritizes upcoming invitations chronologically and opens the selected event', async () => {
        const { dataSource } = source([
            screening({ id: 'later', startsAt: '2030-07-01T20:00:00Z', title: 'Più avanti' }),
            screening({ id: 'past', startsAt: '2029-06-01T10:00:00Z' }),
            screening({ id: 'cancelled', status: 'cancelled' }),
            screening({ id: 'next', title: 'Prima visione' })
        ]);
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(tickets().map(ticket => ticket.attributes('data-upcoming-screening'))).toEqual(['next', 'later']);
        expect(wrapper.get('[data-upcoming-screening="next"]').text()).toContain('Cinema');
        expect(wrapper.get('[data-upcoming-screening="next"]').text()).toContain('20:30');
        expect(wrapper.find('.cineclub-featured').exists()).toBe(false);
        await wrapper.get('[data-upcoming-screening="next"]').trigger('click');
        expect(wrapper.emitted('openScreening')).toEqual([['next']]);
    });

    it('shows films to watch when the user has no upcoming invitations', async () => {
        const { dataSource } = source();
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(tickets()).toHaveLength(0);
        expect(proposals()[0]?.text()).toContain('Da proporre');
    });

    it('opens both collections directly without a tab bar or search field', async () => {
        const { dataSource } = source([screening()]);
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(wrapper.find('input[type="search"], .collection-search-toggle').exists()).toBe(false);
        expect(wrapper.find('[role="tablist"]').exists()).toBe(false);
        await wrapper.get('#cineclub-da-vedere-counter').trigger('click');
        await wrapper.get('#cineclub-visti-counter').trigger('click');
        expect(wrapper.emitted('navigate')).toEqual([['da-vedere'], ['visti']]);
    });

    it('returns to films when the last invitation disappears and prioritizes the next new invitation', async () => {
        const { dataSource, calendar } = source([screening()]);
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        vi.mocked(calendar.getUpcomingScreenings).mockResolvedValue([]);
        window.dispatchEvent(new CustomEvent(CINECLUB_CALENDAR_CHANGED_EVENT)); await flushPromises();
        expect(tickets()).toHaveLength(0);
        expect(proposals()[0]?.text()).toContain('Da proporre');
        vi.mocked(calendar.getUpcomingScreenings).mockResolvedValue([screening()]);
        window.dispatchEvent(new CustomEvent(CINECLUB_CALENDAR_CHANGED_EVENT)); await flushPromises();
        expect(tickets()).toHaveLength(1);
    });

    it('drops an event from the home once its start time passes', async () => {
        const { dataSource } = source([screening({ startsAt: '2030-06-01T10:00:05Z' })]);
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        await vi.advanceTimersByTimeAsync(30_000); await flushPromises();
        expect(tickets()).toHaveLength(0);
    });

    it('keeps films available on a calendar failure and retries loading the invitations', async () => {
        const { dataSource, calendar } = source([screening()]);
        vi.mocked(calendar.getUpcomingScreenings).mockRejectedValueOnce(new Error('offline'));
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(proposals()[0]?.text()).toContain('Da proporre');
        await wrapper.get('[data-testid="cineclub-upcoming-error"] button').trigger('click'); await flushPromises();
        expect(wrapper.find('[data-testid="cineclub-upcoming-error"]').exists()).toBe(false);
        expect(tickets()).toHaveLength(1);
    });

    it('does not poll while inactive and reloads after returning to the home', async () => {
        const { dataSource, calendar } = source();
        wrapper = mount(CineClubDashboard, { props: { dataSource, active: false } }); await flushPromises();
        const initialRequests = vi.mocked(calendar.getUpcomingScreenings).mock.calls.length;
        await vi.advanceTimersByTimeAsync(30_000);
        window.dispatchEvent(new CustomEvent(CINECLUB_CALENDAR_CHANGED_EVENT)); await flushPromises();
        expect(calendar.getUpcomingScreenings).toHaveBeenCalledTimes(initialRequests);
        vi.mocked(calendar.getUpcomingScreenings).mockResolvedValue([screening()]);
        await wrapper.setProps({ active: true }); await flushPromises();
        expect(tickets()).toHaveLength(1);
    });

    it('ranks every rated film beyond the old top ten, includes zero, and opens its reviews', async () => {
        const { dataSource } = source();
        const films = Array.from({ length: 12 }, (_, index) => ({ id: String(index), tmdbId: index + 1,
            title: `Film ${index}`, posterPath: null, watchDate: '2030-05-01', avgRating: index / 2, ratingCount: 2 }));
        vi.mocked(dataSource.getWatchedFilms).mockResolvedValue([...films,
            { ...films[0]!, id: 'unrated', tmdbId: 99, title: 'Senza voto', avgRating: null, ratingCount: 0 }]);
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(document.querySelector('.cineclub-top-film-item')).toBeNull();
        await openStatistics();
        const rows = statistics().querySelectorAll<HTMLButtonElement>('.cineclub-top-film-item');
        expect(rows).toHaveLength(12);
        expect(rows[0]!.textContent).toContain('Film 11');
        expect(rows[11]!.textContent).toContain('Film 0');
        expect(statistics().textContent).not.toContain('Senza voto');
        rows[0]!.click(); await flushPromises();
        expect(wrapper.emitted('openRatings')).toEqual([[12]]);
    });

    it('shows a ranking error and retries without hiding events or proposals', async () => {
        const { dataSource } = source([screening()]);
        vi.mocked(dataSource.getWatchedFilms).mockRejectedValueOnce(new Error('offline'));
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(tickets()).toHaveLength(1);
        expect(proposals()).toHaveLength(1);
        await openStatistics();
        const retry = statistics().querySelector<HTMLButtonElement>('[role="alert"] button');
        expect(retry).not.toBeNull();
        retry!.click(); await flushPromises();
        expect(statistics().querySelector('[role="alert"]')).toBeNull();
        expect(statistics().textContent).toContain('I film valutati dal club compariranno qui.');
    });
});
