import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CineClubDashboard from '../src/app/features/cineclub/CineClubDashboard.vue';
import CineClubHomeCarousel from '../src/app/features/cineclub/CineClubHomeCarousel.vue';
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
const selected = () => wrapper!.get('#club-program-panel').attributes('aria-labelledby');
const carousel = () => wrapper!.findAllComponents(CineClubHomeCarousel)[0]!;

describe('CineClub home — scheduled events priority', () => {
    it('separates manual events from animated proposals and preserves both selections after voting', async () => {
        const { dataSource } = source([screening()]);
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(carousel().props('events')).toHaveLength(1);
        expect(carousel().props('films')).toHaveLength(0);
        expect(carousel().props('autoplayEnabled')).toBe(false);
        expect(wrapper.findAllComponents(CineClubHomeCarousel)[1]!.props('events')).toEqual([]);
        await wrapper.get('[data-slide-target="film:proposal-1"]').trigger('click');
        await wrapper.get('.club-home-vote').trigger('click'); await flushPromises();
        expect(dataSource.vote).toHaveBeenCalledWith({ proposal_id: 'proposal-1', vote_type: 'like' });
        expect(wrapper.get('.club-overview-watchlist [data-slide-key]').attributes('data-slide-key')).toBe('film:proposal-1');
        expect(wrapper.get('.club-overview-events [data-slide-key]').attributes('data-slide-key')).toBe('event:screening-1');
        await wrapper.get('.club-home-details').trigger('click');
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
        expect(selected()).toBe('club-home-tab');
        expect(carousel().props('events').map((event: CineClubScreening) => event.id)).toEqual(['next', 'later']);
        expect(wrapper.get('[data-upcoming-screening="next"]').text()).toContain('Cinema');
        expect(wrapper.get('[data-upcoming-screening="next"] time').text()).toContain('20:30');
        expect(wrapper.text()).toContain('In attesa');
        expect(wrapper.find('.cineclub-featured').exists()).toBe(false);
        await wrapper.get('[data-upcoming-screening="next"] button').trigger('click');
        expect(wrapper.emitted('openScreening')).toEqual([['next']]);
    });

    it('shows films to watch when the user has no upcoming invitations', async () => {
        const { dataSource } = source();
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(selected()).toBe('club-home-tab');
        expect(wrapper.find('#club-upcoming-tab').exists()).toBe(false);
        expect(carousel().text()).toContain('Da proporre');
    });

    it('keeps an explicit film selection during refresh and never falls back because of a search', async () => {
        const { dataSource } = source([screening()]);
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        await wrapper.setProps({ searchQuery: 'nessuna corrispondenza' });
        expect(selected()).toBe('club-home-tab');
        expect(wrapper.text()).toContain('Nessun film corrisponde alla ricerca.');
        await wrapper.get('#club-watched-tab').trigger('click');
        await (wrapper.vm as unknown as { load(silent: boolean): Promise<void> }).load(true);
        expect(selected()).toBe('club-watched-tab');
    });

    it('returns to films when the last invitation disappears and prioritizes the next new invitation', async () => {
        const { dataSource, calendar } = source([screening()]);
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(selected()).toBe('club-home-tab');
        vi.mocked(calendar.getUpcomingScreenings).mockResolvedValue([]);
        window.dispatchEvent(new CustomEvent(CINECLUB_CALENDAR_CHANGED_EVENT)); await flushPromises();
        expect(selected()).toBe('club-home-tab');
        expect(carousel().props('events')).toEqual([]);
        expect(carousel().text()).toContain('Da proporre');
        vi.mocked(calendar.getUpcomingScreenings).mockResolvedValue([screening()]);
        window.dispatchEvent(new CustomEvent(CINECLUB_CALENDAR_CHANGED_EVENT)); await flushPromises();
        expect(selected()).toBe('club-home-tab');
        expect(carousel().props('events')).toHaveLength(1);
    });

    it('drops an event from the home once its start time passes', async () => {
        const { dataSource } = source([screening({ startsAt: '2030-06-01T10:00:05Z' })]);
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(selected()).toBe('club-home-tab');
        await vi.advanceTimersByTimeAsync(30_000); await flushPromises();
        expect(selected()).toBe('club-home-tab');
        expect(carousel().props('events')).toEqual([]);
    });

    it('keeps films available on a calendar failure and retries loading the invitations', async () => {
        const { dataSource, calendar } = source([screening()]);
        vi.mocked(calendar.getUpcomingScreenings).mockRejectedValueOnce(new Error('offline'));
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(carousel().text()).toContain('Da proporre');
        await wrapper.get('[data-testid="cineclub-upcoming-error"] button').trigger('click'); await flushPromises();
        expect(wrapper.find('[data-testid="cineclub-upcoming-error"]').exists()).toBe(false);
        expect(selected()).toBe('club-home-tab');
        expect(carousel().props('events')).toHaveLength(1);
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
        expect(selected()).toBe('club-home-tab');
        expect(carousel().props('events')).toHaveLength(1);
    });

    it('ranks every rated film beyond the old top ten, includes zero, and opens its reviews', async () => {
        const { dataSource } = source();
        const films = Array.from({ length: 12 }, (_, index) => ({ id: String(index), tmdbId: index + 1,
            title: `Film ${index}`, posterPath: null, watchDate: '2030-05-01', avgRating: index / 2, ratingCount: 2 }));
        vi.mocked(dataSource.getWatchedFilms).mockResolvedValue([...films,
            { ...films[0]!, id: 'unrated', tmdbId: 99, title: 'Senza voto', avgRating: null, ratingCount: 0 }]);
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        const rows = wrapper.findAll('.club-overview-ranking .cineclub-top-film-item');
        expect(rows).toHaveLength(12);
        expect(rows[0]!.text()).toContain('Film 11');
        expect(rows[11]!.text()).toContain('Film 0');
        expect(wrapper.get('.club-overview-ranking').text()).not.toContain('Senza voto');
        await rows[0]!.trigger('click');
        expect(wrapper.emitted('openRatings')).toEqual([[12]]);
        await wrapper.setProps({ searchQuery: 'nessuna corrispondenza' });
        expect(wrapper.findAll('.cineclub-top-film-item')).toHaveLength(12);
    });

    it('shows a ranking error and retries without hiding events or proposals', async () => {
        const { dataSource } = source([screening()]);
        vi.mocked(dataSource.getWatchedFilms).mockRejectedValueOnce(new Error('offline'));
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(wrapper.findAllComponents(CineClubHomeCarousel)).toHaveLength(2);
        expect(wrapper.find('.club-overview-ranking [role="alert"]').exists()).toBe(true);
        await wrapper.get('.club-overview-ranking [role="alert"] button').trigger('click'); await flushPromises();
        expect(wrapper.find('.club-overview-ranking [role="alert"]').exists()).toBe(false);
        expect(wrapper.get('.club-overview-ranking').text()).toContain('I film valutati dal club compariranno qui.');
    });
});
