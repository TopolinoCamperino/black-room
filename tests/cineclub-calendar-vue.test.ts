import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CineClubCalendar from '../src/app/features/cineclub/CineClubCalendar.vue';
import { CINECLUB_CALENDAR_CHANGED_EVENT, type CineClubScreening } from '../src/app/data/repositories/cineclub-calendar-types';
import { calendarSource, screening } from './cineclub-calendar-fixtures';

let wrapper: VueWrapper;
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2030-06-15T10:00:00Z')); });
afterEach(() => { wrapper?.unmount(); vi.useRealTimers(); vi.restoreAllMocks(); document.body.innerHTML = ''; });
async function create(event = screening(), options: { display?: 'full' | 'month' | 'agenda'; initialDate?: string } = {}) {
    const source = calendarSource(event);
    wrapper = mount(CineClubCalendar, { attachTo: document.body, props: { source, clubId: 'club-1', ...options } });
    await flushPromises();
    return source;
}
describe('CineClub calendar', () => {
    it('shows only the compact month and opens only days with invited events', async () => {
        const event = screening();
        const source = await create(event, { display: 'month' });
        expect(wrapper.find('.calendar-agenda').exists()).toBe(false);
        expect(wrapper.find('article').exists()).toBe(false);
        expect(wrapper.find('[data-response]').exists()).toBe(false);
        expect(wrapper.get('[data-day="2030-06-15"]').attributes('aria-haspopup')).toBe('dialog');
        expect(wrapper.get('[data-day="2030-06-15"]').attributes('aria-label')).toContain('1 proiezione');
        expect(wrapper.get('[data-day="2030-06-15"] .calendar-ticket-mark').text()).toBe('');
        expect(wrapper.get('.calendar-legend').text()).toBe('Proiezioni in programma');
        expect(wrapper.get('[data-day="2030-06-16"]').find('.calendar-ticket-mark').exists()).toBe(false);
        vi.mocked(source.getScreenings).mockResolvedValue([event, screening({ id: 'screening-2' })]);
        window.dispatchEvent(new CustomEvent(CINECLUB_CALENDAR_CHANGED_EVENT, { detail: { clubId: 'club-1' } }));
        await flushPromises();
        expect(wrapper.get('[data-day="2030-06-15"] .calendar-ticket-mark').text()).toBe('2');
        expect(wrapper.get('[data-day="2030-06-15"]').attributes('aria-label')).toContain('2 proiezioni');
        await wrapper.get('[data-day="2030-06-16"]').trigger('click');
        expect(wrapper.emitted('openDay')).toBeUndefined();
        await wrapper.get('[data-day="2030-06-15"]').trigger('click');
        expect(wrapper.emitted('openDay')).toEqual([['2030-06-15']]);
    });
    it('opens only the selected day agenda with RSVP actions and no month grid', async () => {
        const source = await create(screening({ startsAt: '2030-08-20T18:30:00Z' }), { display: 'agenda', initialDate: '2030-08-20' });
        expect(source.getScreenings).toHaveBeenCalledWith({ from: '2030-07-31T00:00:00.000Z', to: '2030-09-02T00:00:00.000Z' });
        expect(wrapper.find('.calendar-header').exists()).toBe(false);
        expect(wrapper.find('.calendar-grid').exists()).toBe(false);
        expect(wrapper.get('h3').text()).toContain('20 agosto');
        expect(wrapper.get('article').text()).toContain('Arrival');
        await wrapper.get('[data-response="accepted"]').trigger('click');
        await flushPromises();
        expect(source.respondToScreening).toHaveBeenCalledWith('screening-1', 'accepted');
    });
    it('loads the displayed month and shows the selected-day agenda in event timezone', async () => {
        const source = await create();
        expect(source.getScreenings).toHaveBeenCalledExactlyOnceWith({ from: '2030-05-31T00:00:00.000Z', to: '2030-07-02T00:00:00.000Z' });
        expect(wrapper.get('h2').text()).toContain('giugno 2030');
        expect(wrapper.get('article').text()).toContain('Arrival');
        expect(wrapper.get('time').text()).toContain('20:30');
        expect(wrapper.get('.screening-response').text()).toContain('In attesa');
        expect(wrapper.get('[data-response="pending"]').attributes('aria-pressed')).toBe('false');
        await wrapper.get('[aria-label="Mese successivo"]').trigger('click');
        await flushPromises();
        expect(source.getScreenings).toHaveBeenLastCalledWith({ from: '2030-06-30T00:00:00.000Z', to: '2030-08-02T00:00:00.000Z' });
        expect(wrapper.find('article').exists()).toBe(false);
    });
    it('waits for the server before updating RSVP and refreshes the agenda without a loading banner', async () => {
        const source = await create();
        let finish!: () => void;
        vi.mocked(source.respondToScreening).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
        const changed = vi.fn();
        window.addEventListener(CINECLUB_CALENDAR_CHANGED_EVENT, changed);
        await wrapper.get('[data-response="pending"]').trigger('click');
        await wrapper.get('[data-response="accepted"]').trigger('click');
        expect(source.respondToScreening).toHaveBeenCalledExactlyOnceWith('screening-1', 'pending');
        expect(changed).not.toHaveBeenCalled();
        expect(wrapper.get('.screening-response').text()).toContain('In attesa');
        let finishRefresh!: (events: CineClubScreening[]) => void;
        vi.mocked(source.getScreenings).mockImplementationOnce(() => new Promise(resolve => { finishRefresh = resolve; }));
        finish(); await flushPromises();
        expect(wrapper.get('.calendar-agenda').attributes('aria-busy')).toBe('true');
        expect(wrapper.find('.calendar-agenda [role="status"]').exists()).toBe(false);
        expect(wrapper.get('.screening-response').text()).toContain('In attesa');
        finishRefresh([screening({ myRespondedAt: '2030-06-15T10:00:00Z' })]);
        await flushPromises();
        expect(changed).toHaveBeenCalledTimes(1);
        expect(changed.mock.calls[0][0].detail).toEqual({ clubId: 'club-1', screeningId: 'screening-1' });
        expect(wrapper.get('.screening-response').text()).toContain('Neutro');
        window.removeEventListener(CINECLUB_CALENDAR_CHANGED_EVENT, changed);
    });
    it.each([{ status: 'cancelled' as const }, { startsAt: '2030-06-15T09:00:00Z' }])('prevents responses and management for unavailable screenings %j', async change => {
        const source = await create(screening(change));
        for (const button of wrapper.findAll('[data-response]')) { expect(button.attributes('disabled')).toBeDefined(); await button.trigger('click'); }
        expect(source.respondToScreening).not.toHaveBeenCalled();
        expect(wrapper.text()).not.toContain('Annulla proiezione');
    });
    it('keeps the invitees visible, hides non-creator management, and surfaces mutation errors', async () => {
        const source = await create(screening({ canManage: false }));
        expect(wrapper.text()).not.toContain('Annulla proiezione');
        expect(wrapper.text()).not.toContain('Modifica');
        expect(wrapper.find('.screening [aria-expanded]').exists()).toBe(false);
        expect(wrapper.get('.participant-scroll').attributes('tabindex')).toBe('0');
        expect(wrapper.get('.participant-list').text()).toContain('Ada');
        expect(source.cancelScreening).not.toHaveBeenCalled();
        vi.mocked(source.respondToScreening).mockRejectedValue(new Error('Invitation removed'));
        await wrapper.get('[data-response="accepted"]').trigger('click'); await flushPromises();
        expect(wrapper.get('[role="alert"]').text()).toContain('Invitation removed');
    });
    it('requires inline confirmation before cancelling', async () => {
        const source = await create();
        await wrapper.findAll('button').find(button => button.text() === 'Annulla proiezione')!.trigger('click');
        expect(source.cancelScreening).not.toHaveBeenCalled();
        await wrapper.get('.cancel-confirm button:last-child').trigger('click'); await flushPromises();
        expect(source.cancelScreening).toHaveBeenCalledExactlyOnceWith('screening-1');
    });
    it('discards stale month loads and source loads', async () => {
        const source = await create();
        let finish!: (events: CineClubScreening[]) => void;
        vi.mocked(source.getScreenings).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
        await wrapper.get('[aria-label="Mese successivo"]').trigger('click');
        const replacement = calendarSource(screening({ title: 'New club', startsAt: '2030-07-01T20:00:00Z' }));
        await wrapper.setProps({ source: replacement, clubId: 'club-2' }); await flushPromises();
        finish([screening({ title: 'Stale club', startsAt: '2030-07-01T20:00:00Z' })]); await flushPromises();
        expect(wrapper.text()).toContain('New club'); expect(wrapper.text()).not.toContain('Stale club');
    });
    it('opens notification targets, navigates to the event date and reports permission failures', async () => {
        const source = await create();
        vi.mocked(source.getScreening).mockResolvedValue(screening({ startsAt: '2030-08-19T23:00:00Z' }));
        vi.mocked(source.getScreenings).mockResolvedValue([screening({ startsAt: '2030-08-19T23:00:00Z' })]);
        await (wrapper.vm as unknown as { openScreening(id: string): Promise<void> }).openScreening('screening-1'); await flushPromises();
        expect(wrapper.get('[data-day="2030-08-20"]').attributes('aria-pressed')).toBe('true');
        expect(wrapper.get('.participant-list').exists()).toBe(true);
        expect(wrapper.get('article').classes()).toContain('highlighted');
        vi.mocked(source.getScreening).mockRejectedValue(new Error('Not invited'));
        await (wrapper.vm as unknown as { openScreening(id: string): Promise<void> }).openScreening('private');
        expect(wrapper.get('[role="alert"]').text()).toContain('Not invited');
    });
    it('loads only the requested event, including after RSVP, when multiple screenings share a day', async () => {
        const source = await create();
        const target = screening();
        vi.mocked(source.getScreenings).mockResolvedValue([target, { ...target, id: 'same-day', title: 'Altra proiezione' }]);
        vi.mocked(source.getScreening).mockResolvedValue(target);
        await wrapper.setProps({ display: 'agenda', initialScreeningId: target.id }); await flushPromises();
        vi.mocked(source.getScreenings).mockClear();
        expect(wrapper.findAll('article[data-screening-id]').map(article => article.attributes('data-screening-id'))).toEqual([target.id]);
        await wrapper.get('[data-response="accepted"]').trigger('click'); await flushPromises();
        expect(source.getScreenings).not.toHaveBeenCalled();
        expect(wrapper.findAll('article[data-screening-id]')).toHaveLength(1);
    });
    it('polls only while active and stops after unmount', async () => {
        const source = await create();
        await vi.advanceTimersByTimeAsync(30000); expect(source.getScreenings).toHaveBeenCalledTimes(2);
        await wrapper.setProps({ active: false });
        await vi.advanceTimersByTimeAsync(60000); expect(source.getScreenings).toHaveBeenCalledTimes(2);
        await wrapper.setProps({ active: true }); await flushPromises();
        expect(source.getScreenings).toHaveBeenCalledTimes(3);
        wrapper.unmount(); await vi.advanceTimersByTimeAsync(60000); expect(source.getScreenings).toHaveBeenCalledTimes(3);
    });
});
