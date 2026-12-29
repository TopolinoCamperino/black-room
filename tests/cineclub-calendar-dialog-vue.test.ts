import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CineClubCalendarDialog from '../src/app/features/cineclub/CineClubCalendarDialog.vue';
import { activateModalAccessibility, deactivateModalAccessibility } from '../src/js/utils/modal-accessibility.js';
import { calendarSource, screening } from './cineclub-calendar-fixtures';

let wrapper: VueWrapper | undefined;
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2030-06-15T10:00:00Z')); });
afterEach(() => { wrapper?.unmount(); wrapper = undefined; vi.useRealTimers(); vi.restoreAllMocks(); document.body.innerHTML = ''; document.body.style.overflow = ''; });
async function create(initialScreeningId?: string) {
    const source = calendarSource();
    wrapper = mount(CineClubCalendarDialog, { attachTo: document.body, props: { source, clubId: 'club-1', initialScreeningId } });
    await flushPromises();
    return source;
}
const dialog = () => document.querySelector<HTMLElement>('#club-calendar-panel')!;
const closeButton = () => document.querySelector<HTMLButtonElement>('.calendar-popup-close')!;
const backdrop = () => document.querySelector<HTMLElement>('.cineclub-calendar-overlay')!;

describe('CineClub calendar popup', () => {
    it('teleports a labelled modal and starts focus on the accessible close control', async () => {
        await create();
        expect(dialog().parentElement).toBe(backdrop());
        expect(backdrop().parentElement).toBe(document.body);
        expect(dialog().getAttribute('role')).toBe('dialog');
        expect(dialog().getAttribute('aria-modal')).toBe('true');
        expect(dialog().getAttribute('aria-labelledby')).toBe('club-calendar-heading');
        expect(document.getElementById('club-calendar-heading')?.textContent).toBe('Visioni del CineClub');
        expect(dialog().querySelector('.calendar-grid')).toBeNull();
        expect(closeButton().getAttribute('aria-label')).toBe('Chiudi');
        expect(document.activeElement).toBe(closeButton());
        expect(document.body.style.overflow).toBe('hidden');
        closeButton().click();
        expect(wrapper!.emitted('close')).toHaveLength(1);
    });
    it('closes with Escape and ignores additional close attempts', async () => {
        await create();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        closeButton().click();
        expect(wrapper!.emitted('close')).toHaveLength(1);
    });
    it('closes only on direct backdrop clicks', async () => {
        await create();
        dialog().click();
        expect(wrapper!.emitted('close')).toBeUndefined();
        backdrop().click();
        expect(wrapper!.emitted('close')).toHaveLength(1);
    });
    it('leaves Escape and backdrop dismissal to a later modal', async () => {
        await create();
        const top = document.createElement('section');
        top.tabIndex = -1;
        document.body.append(top);
        activateModalAccessibility(top);
        try {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            backdrop().click();
            expect(wrapper!.emitted('close')).toBeUndefined();
        } finally { deactivateModalAccessibility(top); top.remove(); }
    });
    it('traps focus and restores the opener, body scrolling, and polling on unmount', async () => {
        const opener = document.createElement('button');
        document.body.append(opener); opener.focus();
        document.body.style.overflow = 'scroll';
        const source = await create();
        closeButton().focus();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
        expect(document.activeElement).not.toBe(closeButton());
        expect(dialog().contains(document.activeElement)).toBe(true);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
        expect(document.activeElement).toBe(closeButton());
        wrapper!.unmount(); wrapper = undefined;
        expect(document.activeElement).toBe(opener);
        expect(document.body.style.overflow).toBe('scroll');
        await vi.advanceTimersByTimeAsync(60000);
        expect(document.activeElement).toBe(opener);
        expect(source.getScreenings).toHaveBeenCalledTimes(1);
        expect(document.querySelector('#club-calendar-panel')).toBeNull();
    });
    it('opens the requested screening and forwards edits', async () => {
        const source = await create('screening-1');
        expect(source.getScreening).toHaveBeenCalledWith('screening-1');
        expect(dialog().querySelector('article')?.classList.contains('highlighted')).toBe(true);
        const edit = Array.from(dialog().querySelectorAll('button')).find(button => button.textContent === 'Modifica');
        expect(edit).toBeDefined();
        edit!.click();
        expect(wrapper!.emitted('edit')).toEqual([[screening()]]);
    });
});
