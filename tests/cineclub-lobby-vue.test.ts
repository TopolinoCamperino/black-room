// @vitest-environment jsdom

import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import CineClubLobby from '../src/app/features/cineclub/CineClubLobby.vue';
import type { CineClubSummary } from '../src/app/data/repositories/cineclub-repository';

const club: CineClubSummary = {
    id: 'club-lobby', name: 'Il cinema del venerdì', inviteCode: 'VENERDI', createdBy: 'user-1',
    role: 'admin', joinedAt: '2026-10-23T10:00:00Z'
};
const wrappers: Array<{ unmount(): void }> = [];
const entryFlows = [
    { action: 'create', form: '#cineclub-create-form', input: '#cineclub-name-input',
        otherForm: '#cineclub-invite-form', value: '  Cinema insieme  ', payload: 'Cinema insieme',
        errorProp: 'createError', errorId: 'cineclub-create-error' },
    { action: 'join', form: '#cineclub-invite-form', input: '#cineclub-invite-input',
        otherForm: '#cineclub-create-form', value: '  INVITO-2026  ', payload: 'INVITO-2026',
        errorProp: 'joinError', errorId: 'cineclub-invite-error' }
] as const;

function mountLobby() {
    const wrapper = mount(CineClubLobby, {
        attachTo: document.body,
        props: { clubs: [club], loading: false, error: null, busy: null, createError: null, joinError: null }
    });
    wrappers.push(wrapper);
    return wrapper;
}

async function chooseEntry(wrapper: ReturnType<typeof mountLobby>, action: 'create' | 'join') {
    await wrapper.get('#cineclub-add-button').trigger('click');
    await wrapper.get(`[data-entry-action="${action}"]`).trigger('click');
    await flushPromises();
}

async function pressEscape() {
    (document.activeElement ?? document).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flushPromises();
}

async function clickOutside() {
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await flushPromises();
}

beforeEach(() => {
    window.i18n = undefined;
});

afterEach(() => {
    wrappers.splice(0).forEach(wrapper => wrapper.unmount());
    document.body.innerHTML = '';
    window.i18n = undefined;
});

describe('CineClub — ingresso ai club dal menu', () => {
    it('mostra i club e Aggiungi club senza montare i moduli', async () => {
        const wrapper = mountLobby();
        const launcher = wrapper.get('#cineclub-add-button');
        expect(launcher.element.tagName).toBe('BUTTON');
        expect(launcher.text()).toContain('Aggiungi club');
        expect(launcher.attributes('aria-expanded')).toBe('false');
        expect(launcher.attributes('aria-controls')).toBe('cineclub-add-menu');
        expect(wrapper.find('#cineclub-add-menu').exists()).toBe(false);
        expect(wrapper.find('#cineclub-create-form').exists()).toBe(false);
        expect(wrapper.find('#cineclub-invite-form').exists()).toBe(false);
        expect(wrapper.get('.club-list').text()).toContain(club.name);

        await wrapper.get(`[data-club-id="${club.id}"]`).trigger('click');
        expect(wrapper.emitted('select')).toEqual([[club]]);
    });

    it.each(entryFlows)('apre soltanto il modulo $action, focalizza il campo e invia il valore senza spazi esterni', async flow => {
        const wrapper = mountLobby();
        await wrapper.get('#cineclub-add-button').trigger('click');
        expect(wrapper.get('#cineclub-add-button').attributes('aria-expanded')).toBe('true');
        expect(wrapper.get('#cineclub-add-menu').attributes('role')).toBe('group');
        expect(wrapper.get('[data-entry-action="create"]').element.tagName).toBe('BUTTON');
        expect(wrapper.get('[data-entry-action="join"]').element.tagName).toBe('BUTTON');
        await wrapper.get(`[data-entry-action="${flow.action}"]`).trigger('click');
        await flushPromises();

        expect(wrapper.find('#cineclub-add-menu').exists()).toBe(false);
        expect(wrapper.find(flow.form).exists()).toBe(true);
        expect(wrapper.find(flow.otherForm).exists()).toBe(false);
        expect(document.activeElement).toBe(wrapper.get(flow.input).element);
        await wrapper.get(flow.input).setValue(flow.value);
        await wrapper.get(flow.form).trigger('submit');
        expect(wrapper.emitted(flow.action)).toEqual([[flow.payload]]);
    });

    it('chiude il menu con toggle, Escape o puntatore esterno e restituisce il focus alla chiusura del modulo', async () => {
        const wrapper = mountLobby();
        const launcher = wrapper.get('#cineclub-add-button');
        await launcher.trigger('click');
        await launcher.trigger('click');
        expect(wrapper.find('#cineclub-add-menu').exists()).toBe(false);

        await launcher.trigger('click');
        await pressEscape();
        expect(wrapper.find('#cineclub-add-menu').exists()).toBe(false);
        expect(document.activeElement).toBe(launcher.element);

        await launcher.trigger('click');
        await clickOutside();
        expect(wrapper.find('#cineclub-add-menu').exists()).toBe(false);
        expect(launcher.attributes('aria-expanded')).toBe('false');

        await chooseEntry(wrapper, 'create');
        await clickOutside();
        expect(wrapper.find('#cineclub-create-form').exists()).toBe(true);
        await wrapper.get('.club-entry-cancel').trigger('click');
        await flushPromises();
        expect(wrapper.find('#cineclub-create-form').exists()).toBe(false);
        expect(document.activeElement).toBe(launcher.element);

        await chooseEntry(wrapper, 'join');
        await pressEscape();
        expect(wrapper.find('#cineclub-invite-form').exists()).toBe(false);
        expect(document.activeElement).toBe(launcher.element);
    });

    it.each(entryFlows)('mantiene il modulo $action durante la richiesta e conserva il valore dopo un errore', async flow => {
        const wrapper = mountLobby();
        await chooseEntry(wrapper, flow.action);
        await wrapper.get(flow.input).setValue(flow.payload);
        await wrapper.get(flow.form).trigger('submit');
        await wrapper.setProps({ busy: flow.action });

        expect(wrapper.get('#cineclub-add-button').attributes('disabled')).toBeDefined();
        expect(wrapper.get('.club-entry-cancel').attributes('disabled')).toBeDefined();
        expect(wrapper.get(flow.input).attributes('disabled')).toBeDefined();
        expect(wrapper.get(flow.form).attributes('aria-busy')).toBe('true');
        await pressEscape();
        expect(wrapper.find(flow.form).exists()).toBe(true);

        await wrapper.setProps({ busy: null, [flow.errorProp]: 'Operazione non riuscita' });
        expect(wrapper.find(flow.form).exists()).toBe(true);
        expect((wrapper.get(flow.input).element as HTMLInputElement).value).toBe(flow.payload);
        expect(wrapper.get(flow.input).attributes('aria-invalid')).toBe('true');
        expect(wrapper.get(flow.input).attributes('aria-describedby')).toBe(flow.errorId);
        expect(wrapper.get(`#${flow.errorId}`).attributes('role')).toBe('alert');
        expect(wrapper.get(`#${flow.errorId}`).text()).toBe('Operazione non riuscita');
        expect(wrapper.get('.club-entry-cancel').attributes('disabled')).toBeUndefined();
        expect(wrapper.emitted(flow.action)).toEqual([[flow.payload]]);
    });
});
