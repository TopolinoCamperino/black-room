import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CineClubProposals from '../src/app/features/cineclub/CineClubProposals.vue';
import CineClubDashboard from '../src/app/features/cineclub/CineClubDashboard.vue';
import CineClubFeature from '../src/app/features/cineclub/CineClubFeature.vue';
import CineClubScheduleButton from '../src/app/features/cineclub/CineClubScheduleButton.vue';
import { CINECLUB_DATA_SOURCE, type CineClubDataSource, type CineClubDirectoryDataSource } from '../src/app/features/cineclub/cineclub.contract';
import { CINECLUB_CALENDAR_CHANGED_EVENT, type CineClubScreening } from '../src/app/data/repositories/cineclub-calendar-types';
import type { CineClubProposal } from '../src/app/data/repositories/cineclub-repository';
import { useSessionStore } from '../src/app/stores/session';
import { calendarSource, screening } from './cineclub-calendar-fixtures';

const film: CineClubProposal = { id: 'proposal-101', tmdbId: 101, title: 'Arrival', posterPath: null,
    proposedBy: 'me', proposedAt: null, votes: { like: 0, neutral: 0, dislike: 0 }, voters: { like: [], neutral: [], dislike: [] }, myVote: null };
function source(events: CineClubScreening[] = []) {
    const calendar = calendarSource(events[0] ?? screening());
    vi.mocked(calendar.getUpcomingScreenings).mockResolvedValue(events);
    const dataSource = { calendar, getProposals: vi.fn().mockResolvedValue([structuredClone(film)]),
        getDashboard: vi.fn().mockResolvedValue({ members: [], topFilms: [], daVedereCount: 1, vistiCount: 0 }),
        getWatchedFilms: vi.fn().mockResolvedValue([]), getUsers: vi.fn().mockResolvedValue([]) } as unknown as CineClubDataSource;
    return { dataSource, calendar };
}
let wrapper: VueWrapper | undefined;
beforeEach(() => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2030-06-01T10:00:00Z'));
    localStorage.clear(); vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
});
afterEach(() => { wrapper?.unmount(); wrapper = undefined; vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('Scheduled movie actions', () => {
    it('changes the label and icon, exposes the event date on hover and opens the event', async () => {
        wrapper = mount(CineClubScheduleButton, { props: { film, event: screening() } });
        expect(wrapper.get('button').text()).toBe('Calendarizzato');
        expect(wrapper.get('i').classes()).toContain('fa-calendar-check');
        expect(wrapper.get('button').attributes('title')).toContain('15 giugno 2030');
        expect(wrapper.get('button').attributes('title')).toContain('20:30');
        expect(wrapper.get('button').attributes('aria-label')).toContain('Arrival');
        await wrapper.get('button').trigger('click');
        expect(wrapper.emitted('openScreening')).toEqual([['screening-1']]);
        expect(wrapper.emitted('schedule')).toBeUndefined();
    });

    it('selects the nearest future active event in both inspector and grid and never opens movie details', async () => {
        const { dataSource } = source([
            screening({ id: 'later', startsAt: '2030-07-01T18:30:00Z' }),
            screening({ id: 'past', startsAt: '2030-05-01T18:30:00Z' }),
            screening({ id: 'cancelled', status: 'cancelled', startsAt: '2030-06-02T18:30:00Z' }),
            screening()
        ]);
        wrapper = mount(CineClubProposals, { props: { dataSource } }); await flushPromises();
        await wrapper.get('.is-scheduled').trigger('click');
        await wrapper.get('[data-view="grid"]').trigger('click');
        expect(wrapper.get('.is-scheduled').find('span').exists()).toBe(false);
        expect(wrapper.get('.is-scheduled').attributes('title')).toContain('15 giugno 2030');
        await wrapper.get('.is-scheduled').trigger('click');
        expect(wrapper.emitted('openScreening')).toEqual([['screening-1'], ['screening-1']]);
        expect(wrapper.emitted('scheduleMovie')).toBeUndefined();
        expect(wrapper.emitted('openMovie')).toBeUndefined();
    });

    it('updates after scheduling, rescheduling and cancellation without resetting selection', async () => {
        localStorage.setItem('cineclub-da-vedere-view', 'list');
        const { dataSource, calendar } = source();
        wrapper = mount(CineClubProposals, { props: { dataSource } }); await flushPromises();
        expect(wrapper.find('.is-scheduled').exists()).toBe(false);
        await wrapper.get('.collection-inspector-actions > .collection-inspector-action').trigger('click');
        expect(wrapper.emitted('scheduleMovie')).toHaveLength(1);
        vi.mocked(calendar.getUpcomingScreenings).mockResolvedValue([screening()]);
        window.dispatchEvent(new Event(CINECLUB_CALENDAR_CHANGED_EVENT)); await flushPromises();
        expect(wrapper.get('.is-scheduled').text()).toBe('Calendarizzato');
        vi.mocked(calendar.getUpcomingScreenings).mockResolvedValue([screening({ startsAt: '2030-07-01T18:30:00Z' })]);
        window.dispatchEvent(new Event(CINECLUB_CALENDAR_CHANGED_EVENT)); await flushPromises();
        expect(wrapper.get('.is-scheduled').attributes('title')).toContain('1 luglio 2030');
        vi.mocked(calendar.getUpcomingScreenings).mockResolvedValue([screening({ status: 'cancelled' })]);
        window.dispatchEvent(new Event(CINECLUB_CALENDAR_CHANGED_EVENT)); await flushPromises();
        expect(wrapper.find('.is-scheduled').exists()).toBe(false);
        expect(wrapper.get('.collection-inspector').attributes('data-inspector-movie-id')).toBe('101');
    });

    it('does not offer new scheduling while calendar status is unavailable', async () => {
        localStorage.setItem('cineclub-da-vedere-view', 'list');
        const { dataSource, calendar } = source();
        vi.mocked(calendar.getUpcomingScreenings).mockRejectedValueOnce(new Error('offline'));
        wrapper = mount(CineClubProposals, { props: { dataSource } }); await flushPromises();
        const button = wrapper.get('.collection-inspector-actions > .collection-inspector-action');
        expect(button.attributes('disabled')).toBeDefined();
        expect(button.attributes('title')).toContain('Impossibile caricare');
        await button.trigger('click');
        expect(wrapper.emitted('scheduleMovie')).toBeUndefined();
    });

    it('finds a film scheduled beyond the six Home events and forwards its own event ID', async () => {
        const others = Array.from({ length: 6 }, (_, index) => screening({ id: `other-${index}`, tmdbId: 200 + index }));
        const target = screening({ id: 'seventh', startsAt: '2030-07-01T18:30:00Z' });
        const { dataSource, calendar } = source(others);
        vi.mocked(calendar.getUpcomingScreenings).mockImplementation(async ids => ids ? [target] : others);
        wrapper = mount(CineClubDashboard, { props: { dataSource } }); await flushPromises();
        expect(calendar.getUpcomingScreenings).toHaveBeenCalledWith([101]);
        expect(wrapper.get('.club-home-schedule').attributes('data-scheduled-screening')).toBe('seventh');
        await wrapper.get('.club-home-schedule').trigger('click');
        expect(wrapper.emitted('openScreening')).toEqual([['seventh']]);
        expect(wrapper.emitted('scheduleMovie')).toBeUndefined();
    });

    it.each(['home', 'collection'])('opens the existing event dialog from %s instead of the scheduling form', async path => {
        const { dataSource, calendar } = source([screening()]);
        const club = { id: 'club-1', name: 'Club', inviteCode: 'CODE', createdBy: 'me', role: 'member' as const, joinedAt: '2030-01-01' };
        const directory = { listClubs: vi.fn().mockResolvedValue([club]), forClub: vi.fn().mockReturnValue(dataSource) } as unknown as CineClubDirectoryDataSource;
        const pinia = createPinia(); useSessionStore(pinia).setSession(true, 'me');
        wrapper = mount(CineClubFeature, { attachTo: document.body, global: { plugins: [pinia], stubs: { Teleport: true }, provide: { [CINECLUB_DATA_SOURCE as symbol]: directory } } });
        await (wrapper.vm as unknown as { open(): Promise<void> }).open(); await flushPromises();
        await wrapper.get('[data-club-id="club-1"]').trigger('click'); await flushPromises();
        if (path === 'collection') await wrapper.get('#cineclub-da-vedere-counter').trigger('click');
        await flushPromises();
        const selector = path === 'home' ? '.club-home-schedule' : '[data-testid="cineclub-proposals"] .is-scheduled';
        await wrapper.get(selector).trigger('click'); await flushPromises();
        expect(calendar.getScreening).toHaveBeenCalledWith('screening-1');
        expect(wrapper.find('#club-calendar-panel').exists()).toBe(true);
        expect(wrapper.find('.schedule-modal').exists()).toBe(false);
    });
});
