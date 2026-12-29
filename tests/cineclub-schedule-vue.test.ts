import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CineClubScheduleModal from '../src/app/features/cineclub/CineClubScheduleModal.vue';
import type { CineClubDataSource } from '../src/app/features/cineclub/cineclub.contract';
import type { CineClubScreening } from '../src/app/data/repositories/cineclub-calendar-types';
import { screeningInstant } from '../src/app/features/cineclub/cineclub-calendar-format';
import { itCalendar, enCalendar } from '../src/js/translations/cineclub-calendar.js';
import { calendarSource, screening } from './cineclub-calendar-fixtures';

let wrapper: VueWrapper;
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2030-06-10T10:00:00Z')); });
afterEach(() => { wrapper?.unmount(); vi.useRealTimers(); vi.restoreAllMocks(); document.body.innerHTML = ''; });
async function create(event?: CineClubScreening) {
    const source = calendarSource();
    const dataSource = { getUsers: vi.fn().mockResolvedValue([{ userId: 'me', displayName: 'Luca', films: [], role: 'member' }, { userId: 'friend', displayName: 'Ada', films: [], role: 'member' }]) } as unknown as CineClubDataSource;
    wrapper = mount(CineClubScheduleModal, { attachTo: document.body, global: { stubs: { teleport: true } }, props: { source, dataSource, clubId: 'club-1', film: { tmdbId: 101, title: 'Arrival', posterPath: null }, currentUserId: 'me', screening: event } });
    await flushPromises();
    return { source, dataSource };
}
async function fillDate(date = '2030-06-15', time = '20:30') { await wrapper.get('input[type="date"]').setValue(date); await wrapper.get('input[type="time"]').setValue(time); }
async function submit() { await wrapper.get('form').trigger('submit'); await flushPromises(); }
describe('CineClub schedule modal', () => {
    it('provides a labelled modal, focused date field and default all-member audience', async () => {
        await create();
        expect(wrapper.get('[role="dialog"]').attributes('aria-modal')).toBe('true');
        expect(document.activeElement).toBe(wrapper.get('input[type="date"]').element);
        expect((wrapper.get('input[type="radio"]').element as HTMLInputElement).checked).toBe(true);
        expect(wrapper.text()).toContain('Arrival');
        await wrapper.get('.schedule-close').trigger('click'); expect(wrapper.emitted('cancel')).toEqual([[]]);
    });
    it('validates required and future times and preserves the form on save errors', async () => {
        const { source } = await create();
        await submit(); expect(wrapper.get('[role="alert"]').text()).toContain('Scegli data e ora');
        await fillDate('2029-06-15'); await submit(); expect(wrapper.get('[role="alert"]').text()).toContain('future');
        await fillDate(); await wrapper.get('input[type="text"]').setValue('Sala 1');
        vi.mocked(source.saveScreening).mockRejectedValue(new Error('No permission'));
        await submit();
        expect(wrapper.get('[role="alert"]').text()).toContain('No permission');
        expect((wrapper.get('input[type="text"]').element as HTMLInputElement).value).toBe('Sala 1');
        expect(wrapper.emitted('saved')).toBeUndefined();
    });
    it('requires a selected invitee, excludes the organizer, and saves exact recipients', async () => {
        const { source } = await create(); await fillDate();
        await wrapper.findAll('input[type="radio"]')[1].setValue();
        expect(wrapper.findAll('input[type="checkbox"]')).toHaveLength(1);
        await submit(); expect(wrapper.get('[role="alert"]').text()).toContain('almeno una persona'); expect(source.saveScreening).not.toHaveBeenCalled();
        await wrapper.get('input[type="checkbox"]').setValue(true);
        await submit();
        expect(source.saveScreening).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ tmdbId: 101, location: null, inviteAll: false, participantIds: ['friend'] }));
        expect(wrapper.emitted('saved')).toEqual([['screening-1']]);
    });
    it('preserves the film, timezone, unchanged instant and recipients when editing', async () => {
        const event = screening({ startsAt: '2030-10-27T01:30:27.123Z', inviteAll: false, title: 'Original film', tmdbId: 202 });
        const { source } = await create(event);
        expect(wrapper.text()).toContain('Original film');
        expect((wrapper.get('input[type="date"]').element as HTMLInputElement).value).toBe('2030-10-27');
        expect((wrapper.get('input[type="time"]').element as HTMLInputElement).value).toBe('02:30');
        expect((wrapper.get('input[type="checkbox"]').element as HTMLInputElement).checked).toBe(true);
        await submit();
        expect(source.saveScreening).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: event.id, tmdbId: 202, startsAt: event.startsAt, timeZone: 'Europe/Rome', participantIds: ['friend'] }));
    });
    it.each([{ canManage: false }, { status: 'cancelled' as const }, { startsAt: '2030-06-01T10:00:00Z' }])('rejects edits when management is unavailable %j', async overrides => {
        const { source } = await create(screening(overrides));
        await submit(); expect(source.saveScreening).not.toHaveBeenCalled(); expect(wrapper.get('[role="alert"]').text()).toContain('non può essere modificata');
    });
    it('guards duplicate saves and dismissals while saving and ignores results after unmount', async () => {
        const { source } = await create(); await fillDate();
        let finish!: (id: string) => void;
        vi.mocked(source.saveScreening).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
        await wrapper.get('form').trigger('submit'); await wrapper.get('form').trigger('submit');
        await wrapper.get('.schedule-close').trigger('click');
        expect(source.saveScreening).toHaveBeenCalledTimes(1); expect(wrapper.emitted('cancel')).toBeUndefined();
        wrapper.unmount(); finish('late'); await flushPromises(); expect(wrapper.emitted('saved')).toBeUndefined();
    });
    it('discards late saves after a club/source change', async () => {
        const { source } = await create(); await fillDate();
        let finish!: (id: string) => void;
        vi.mocked(source.saveScreening).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
        await wrapper.get('form').trigger('submit');
        await wrapper.setProps({ source: calendarSource(), clubId: 'club-2' });
        finish('late'); await flushPromises(); expect(wrapper.emitted('saved')).toBeUndefined();
    });
    it('permits a solo event when no other club member exists', async () => {
        const { source, dataSource } = await create();
        const solo = { ...dataSource, getUsers: vi.fn().mockResolvedValue([{ userId: 'me', displayName: 'Luca', films: [], role: 'member' }]) };
        await wrapper.setProps({ dataSource: solo }); await flushPromises();
        await fillDate(); await wrapper.findAll('input[type="radio"]')[1].setValue(); await submit();
        expect(source.saveScreening).toHaveBeenCalledWith(expect.objectContaining({ inviteAll: false, participantIds: [] }));
    });
    it('surfaces member-load errors and allows retry before selecting recipients', async () => {
        const { dataSource, source } = await create();
        vi.mocked(dataSource.getUsers).mockRejectedValueOnce(new Error('Members offline'));
        await wrapper.setProps({ dataSource: { ...dataSource } }); await flushPromises();
        await wrapper.findAll('input[type="radio"]')[1].setValue();
        expect(wrapper.get('[role="alert"]').text()).toContain('Members offline');
        await fillDate(); await submit(); expect(source.saveScreening).not.toHaveBeenCalled();
    });
});
describe('screening timezone conversion', () => {
    it('rejects DST gaps and invalid civil dates', () => {
        expect(screeningInstant('2030-03-31', '02:30', 'Europe/Rome')).toBeNull();
        expect(screeningInstant('2030-02-30', '20:00', 'Europe/Rome')).toBeNull();
    });
    it('converts event-zone wall time regardless of local timezone and preserves DST overlaps', () => {
        expect(screeningInstant('2030-06-15', '20:30', 'Europe/Rome')).toBe('2030-06-15T18:30:00.000Z');
        expect(screeningInstant('2030-10-27', '02:30', 'Europe/Rome', '2030-10-27T01:30:27.123Z')).toBe('2030-10-27T01:30:27.123Z');
    });
    it('keeps Italian and English calendar dictionary keys in parity', () => { expect(Object.keys(itCalendar).sort()).toEqual(Object.keys(enCalendar).sort()); });
});
