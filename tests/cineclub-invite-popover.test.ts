import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CineClubInvitePopover from '../src/app/features/cineclub/CineClubInvitePopover.vue';
import itTranslations from '../src/js/translations/it.js';
import enTranslations from '../src/js/translations/en.js';

const club = { id: 'club-one', name: 'Cinema del venerdì', inviteCode: 'CLUB-1234' };
let wrapper: VueWrapper;
const writeText = vi.fn<(text: string) => Promise<void>>();
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

function create() {
    wrapper = mount(CineClubInvitePopover, { attachTo: document.body, props: { club: { ...club } } });
    return wrapper;
}

async function openPanel() {
    await wrapper.get('#cineclub-invite-button').trigger('click');
    await nextTick();
}

beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});

afterEach(() => {
    wrapper?.unmount();
    document.body.innerHTML = '';
    window.getSelection()?.removeAllRanges();
    window.i18n = undefined;
    if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
    else Reflect.deleteProperty(navigator, 'clipboard');
    vi.restoreAllMocks();
});

describe('CineClub invite popover', () => {
    it('opens a labelled non-modal dialog and focuses its close control', async () => {
        create();
        const trigger = wrapper.get('#cineclub-invite-button');
        expect(trigger.attributes('aria-expanded')).toBe('false');
        expect(wrapper.find('#cineclub-invite-code').exists()).toBe(false);
        await openPanel();
        const panel = wrapper.get('#cineclub-invite-panel');
        expect(trigger.attributes('aria-expanded')).toBe('true');
        expect(trigger.attributes('aria-controls')).toBe(panel.attributes('id'));
        expect(panel.attributes('role')).toBe('dialog');
        expect(panel.attributes('aria-modal')).toBeUndefined();
        expect(wrapper.get(`#${panel.attributes('aria-labelledby')}`).text()).toBe('Invita un amico');
        expect(wrapper.get('#cineclub-invite-code').text()).toBe(club.inviteCode);
        expect(document.activeElement).toBe(panel.get('button').element);
    });

    it.each(['close', 'Escape'])('dismisses with %s and restores trigger focus', async method => {
        create();
        await openPanel();
        if (method === 'close') await wrapper.get('.cineclub-invite-close').trigger('click');
        else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        await nextTick();
        expect(wrapper.find('#cineclub-invite-panel').exists()).toBe(false);
        expect(document.activeElement).toBe(wrapper.get('#cineclub-invite-button').element);
    });

    it('toggles closed from its trigger', async () => {
        create();
        await openPanel();
        await wrapper.get('#cineclub-invite-button').trigger('click');
        expect(wrapper.find('#cineclub-invite-panel').exists()).toBe(false);
    });

    it('ignores inside pointer events and closes outside without stealing focus', async () => {
        create();
        const outside = document.createElement('button');
        document.body.append(outside);
        await openPanel();
        wrapper.get('#cineclub-invite-code').element.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        await nextTick();
        expect(wrapper.find('#cineclub-invite-panel').exists()).toBe(true);
        outside.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        outside.focus();
        await nextTick();
        expect(wrapper.find('#cineclub-invite-panel').exists()).toBe(false);
        expect(document.activeElement).toBe(outside);
    });

    it('allows focus within the panel, then closes when focus leaves', async () => {
        create();
        const outside = document.createElement('button');
        document.body.append(outside);
        await openPanel();
        (wrapper.get('#cineclub-copy-code').element as HTMLButtonElement).focus();
        await nextTick();
        expect(wrapper.find('#cineclub-invite-panel').exists()).toBe(true);
        outside.focus();
        await nextTick();
        expect(wrapper.find('#cineclub-invite-panel').exists()).toBe(false);
        expect(document.activeElement).toBe(outside);
    });

    it('copies the actual club code and announces success', async () => {
        create();
        await openPanel();
        await wrapper.get('#cineclub-copy-code').trigger('click');
        await flushPromises();
        expect(writeText).toHaveBeenCalledExactlyOnceWith(club.inviteCode);
        expect(wrapper.get('[role="status"]').text()).toBe('Codice copiato');
    });

    it.each(['rejected', 'unavailable'])('offers manual copying when clipboard is %s', async state => {
        if (state === 'rejected') writeText.mockRejectedValue(new Error('Permission denied'));
        else Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
        create();
        await openPanel();
        await wrapper.get('#cineclub-copy-code').trigger('click');
        await flushPromises();
        expect(wrapper.get('[role="status"]').text()).toBe('Seleziona il codice per copiarlo manualmente.');
        expect(window.getSelection()?.toString()).toBe(club.inviteCode);
    });

    it('closes when inactive or its club changes, including an updated code', async () => {
        create();
        await openPanel();
        await wrapper.setProps({ active: false });
        expect(wrapper.find('#cineclub-invite-panel').exists()).toBe(false);
        await wrapper.get('#cineclub-invite-button').trigger('click');
        expect(wrapper.find('#cineclub-invite-panel').exists()).toBe(false);
        await wrapper.setProps({ active: true });
        await openPanel();
        await wrapper.setProps({ club: { ...club, inviteCode: 'UPDATED' } });
        expect(wrapper.find('#cineclub-invite-panel').exists()).toBe(false);
        await openPanel();
        expect(wrapper.get('#cineclub-invite-code').text()).toBe('UPDATED');
        await wrapper.setProps({ club: { ...club, id: 'club-two' } });
        expect(wrapper.find('#cineclub-invite-panel').exists()).toBe(false);
    });

    it.each(['close', 'club change', 'unmount'])('discards pending copy feedback after %s', async reason => {
        let finish!: () => void;
        writeText.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
        create();
        await openPanel();
        await wrapper.get('#cineclub-copy-code').trigger('click');
        await wrapper.get('#cineclub-copy-code').trigger('click');
        expect(writeText).toHaveBeenCalledTimes(1);
        if (reason === 'unmount') wrapper.unmount();
        else {
            if (reason === 'close') await wrapper.get('.cineclub-invite-close').trigger('click');
            else await wrapper.setProps({ club: { ...club, id: 'club-two', inviteCode: 'NEW-CODE' } });
            await openPanel();
        }
        finish();
        await flushPromises();
        if (reason !== 'unmount') expect(wrapper.get('[role="status"]').text()).toBe('');
        else expect(document.querySelector('#cineclub-invite-panel')).toBeNull();
    });

    it('does not select stale code after a failed copy request', async () => {
        let fail!: (error: Error) => void;
        writeText.mockImplementation(() => new Promise<void>((_resolve, reject) => { fail = reject; }));
        create();
        await openPanel();
        await wrapper.get('#cineclub-copy-code').trigger('click');
        await wrapper.get('.cineclub-invite-close').trigger('click');
        await openPanel();
        fail(new Error('Permission denied'));
        await flushPromises();
        expect(wrapper.get('[role="status"]').text()).toBe('');
        expect(window.getSelection()?.toString()).toBe('');
    });

    it('removes document listeners on unmount', async () => {
        const remove = vi.spyOn(document, 'removeEventListener');
        create();
        await openPanel();
        wrapper.unmount();
        expect(remove).toHaveBeenCalledWith('pointerdown', expect.any(Function));
        expect(remove).toHaveBeenCalledWith('keydown', expect.any(Function));
    });

    it('provides matching Italian and English invitation strings', () => {
        expect(itTranslations.cineclub.inviteFriend).toBe('Invita un amico');
        expect(enTranslations.cineclub.inviteFriend).toBe('Invite a friend');
        expect(itTranslations.cineclub.inviteShareHint).toContain('{club}');
        expect(enTranslations.cineclub.inviteShareHint).toContain('{club}');
    });
});
