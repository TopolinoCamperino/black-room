import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CineClubCalendarPopover from '../src/app/features/cineclub/CineClubCalendarPopover.vue';
import { calendarSource } from './cineclub-calendar-fixtures';

const CalendarStub = defineComponent({ props: ['display'], emits: ['openDay'], template: '<div class="month-stub"><button @click="$emit(\'openDay\', \'2030-06-15\')">15</button></div>' });
let wrapper: VueWrapper | undefined;
let anchor: HTMLButtonElement;
let anchorRect: DOMRect;
beforeEach(() => {
    anchor = document.createElement('button'); anchor.id = 'club-calendar-tab';
    document.body.append(anchor); anchor.focus();
    anchorRect = { top: 100, bottom: 144, left: 700, right: 744, width: 44, height: 44, x: 700, y: 100, toJSON: () => ({}) };
    vi.spyOn(anchor, 'getBoundingClientRect').mockImplementation(() => anchorRect);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(380);
    vi.stubGlobal('innerWidth', 1000); vi.stubGlobal('innerHeight', 800);
});
afterEach(() => { wrapper?.unmount(); wrapper = undefined; vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.innerHTML = ''; document.body.style.overflow = ''; });
async function create() {
    wrapper = mount(CineClubCalendarPopover, { attachTo: document.body, props: { source: calendarSource(), clubId: 'club-1' }, global: { stubs: { CineClubCalendar: CalendarStub, transition: false } } });
    await flushPromises();
}
const panel = () => document.querySelector<HTMLElement>('#club-calendar-popover')!;
const closeButton = () => panel().querySelector<HTMLButtonElement>('.calendar-popover-close')!;

describe('CineClub calendar month popover', () => {
    it('shows an anchored non-modal month picker without locking the page', async () => {
        document.body.style.overflow = 'scroll';
        await create();
        expect(panel().parentElement).toBe(document.body);
        expect(panel().getAttribute('role')).toBe('dialog');
        expect(panel().hasAttribute('aria-modal')).toBe(false);
        expect(panel().getAttribute('aria-labelledby')).toBe('club-calendar-popover-heading');
        expect(document.getElementById('club-calendar-popover-heading')?.textContent).toBe('Calendario');
        expect(document.activeElement).toBe(closeButton());
        expect(closeButton().getAttribute('aria-label')).toBe('Chiudi');
        expect(document.body.style.overflow).toBe('scroll');
        expect(anchor.inert).not.toBe(true);
        expect(wrapper!.findComponent(CalendarStub).props('display')).toBe('month');
        expect(panel().style.left).toBe('384px');
        expect(panel().style.top).toBe('152px');
    });
    it.each(['Escape', 'close button'])('dismisses with %s and restores the trigger', async method => {
        await create();
        if (method === 'Escape') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        else closeButton().click();
        closeButton().click();
        expect(wrapper!.emitted('close')).toHaveLength(1);
        wrapper!.unmount(); wrapper = undefined;
        expect(document.activeElement).toBe(anchor);
    });
    it('ignores trigger pointers and closes outside without stealing focus', async () => {
        await create();
        anchor.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        expect(wrapper!.emitted('close')).toBeUndefined();
        const outside = document.createElement('button'); document.body.append(outside);
        outside.dispatchEvent(new Event('pointerdown', { bubbles: true })); outside.focus();
        expect(wrapper!.emitted('close')).toHaveLength(1);
        wrapper!.unmount(); wrapper = undefined;
        expect(document.activeElement).toBe(outside);
    });
    it('closes when keyboard focus leaves without trapping or restoring it', async () => {
        await create();
        const outside = document.createElement('button'); document.body.append(outside); outside.focus();
        expect(wrapper!.emitted('close')).toHaveLength(1);
        wrapper!.unmount(); wrapper = undefined;
        expect(document.activeElement).toBe(outside);
    });
    it('forwards a selected event day once and restores the trigger for the next dialog', async () => {
        await create();
        panel().querySelector<HTMLButtonElement>('.month-stub button')!.click();
        closeButton().click();
        expect(wrapper!.emitted('openDay')).toEqual([['2030-06-15']]);
        expect(wrapper!.emitted('close')).toBeUndefined();
        wrapper!.unmount(); wrapper = undefined;
        expect(document.activeElement).toBe(anchor);
    });
    it('flips above, clamps to a narrow viewport, and closes if the anchor scrolls away', async () => {
        vi.stubGlobal('innerWidth', 320);
        anchorRect = { ...anchorRect, left: 260, right: 304, top: 700, bottom: 744 };
        await create();
        expect(panel().style.left).toBe('12px');
        expect(panel().style.top).toBe('312px');
        expect(panel().style.maxHeight).toBe('680px');
        anchorRect = { ...anchorRect, top: -60, bottom: -16 };
        window.dispatchEvent(new Event('scroll'));
        expect(wrapper!.emitted('close')).toHaveLength(1);
    });
    it('disconnects observers and event listeners when its context unmounts', async () => {
        const disconnect = vi.fn();
        const observe = vi.fn();
        vi.stubGlobal('ResizeObserver', class { observe = observe; disconnect = disconnect; });
        const removeDocument = vi.spyOn(document, 'removeEventListener');
        const removeWindow = vi.spyOn(window, 'removeEventListener');
        await create();
        expect(observe).toHaveBeenCalledTimes(2);
        const instance = wrapper!;
        instance.unmount(); wrapper = undefined;
        expect(disconnect).toHaveBeenCalledOnce();
        expect(removeDocument).toHaveBeenCalledWith('keydown', expect.any(Function));
        expect(removeDocument).toHaveBeenCalledWith('pointerdown', expect.any(Function));
        expect(removeDocument).toHaveBeenCalledWith('focusin', expect.any(Function));
        expect(removeWindow).toHaveBeenCalledWith('resize', expect.any(Function));
        expect(removeWindow).toHaveBeenCalledWith('scroll', expect.any(Function), true);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(instance.emitted('close')).toBeUndefined();
    });
});
