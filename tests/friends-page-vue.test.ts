// @vitest-environment jsdom

import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FriendsPage from '../src/app/features/friends/FriendsPage.vue';
import { defaultFriendCover, friendCover } from '../src/app/features/friends/friend-covers';
import { FRIENDS_DATA_SOURCE, type FriendsDataSource, type FriendshipOverview } from '../src/app/features/friends/friends.contract';
import { useSessionStore } from '../src/app/stores/session';
import { NOTIFICATION_FEED_CHANGED_EVENT } from '../src/app/features/notifications/notifications.contract';
import { FriendRequestError } from '../src/app/data/repositories/friendship-repository';
import { friendsFeatureMethods } from '../src/js/features/friends.js';
import { peopleFeatureMethods } from '../src/js/features/people.js';

const friend = {
    friendshipId: 1, userId: 'friend-1', displayName: 'Ada Lovelace', email: 'ada@example.com', avatarData: null,
    publicLists: true, watchlistCount: 3, watchedCount: 8, since: '2026-01-01'
};
const incoming = {
    friendshipId: 2, userId: 'friend-2', displayName: 'Grace Hopper', email: 'grace@example.com', avatarData: null,
    direction: 'received' as const, createdAt: '2026-10-01'
};
const outgoing = {
    friendshipId: 3, userId: 'friend-3', displayName: 'Linus Torvalds', email: 'linus@example.com', avatarData: null,
    direction: 'sent' as const, createdAt: '2026-10-02'
};
const overview: FriendshipOverview = { friends: [friend], received: [incoming], sent: [outgoing] };

function mountPage(options: { authenticated?: boolean; data?: FriendshipOverview; dataSource?: Partial<FriendsDataSource>; onOpenFriend?: ReturnType<typeof vi.fn> } = {}) {
    const pinia = createPinia();
    useSessionStore(pinia).setSession(options.authenticated ?? true, 'user-1');
    const source: FriendsDataSource = {
        getOverview: vi.fn(async () => options.data ?? overview),
        send: vi.fn(async () => undefined),
        respond: vi.fn(async () => undefined),
        cancel: vi.fn(async () => undefined),
        remove: vi.fn(async () => undefined),
        ...options.dataSource
    };
    const wrapper = mount(FriendsPage, {
        props: { onOpenFriend: options.onOpenFriend },
        global: { plugins: [pinia], provide: { [FRIENDS_DATA_SOURCE as symbol]: source } }
    });
    return { wrapper, source, pinia };
}

beforeEach(() => { window.i18n = undefined; });
afterEach(() => {
    vi.useRealTimers();
    delete (window as unknown as { movieTracker?: unknown }).movieTracker;
});

describe('friends hub Vue', () => {
    it('shows incoming and outgoing requests separately with the incoming badge', async () => {
        const { wrapper } = mountPage();
        await flushPromises();
        expect(wrapper.get('#friends-count').text()).toBe('1');
        expect(wrapper.get('#pending-request-count').text()).toBe('1');
        await wrapper.get('#pending-requests').trigger('click');
        expect(wrapper.get('.friends-hub__requests').text()).toContain('Grace Hopper');
        expect(wrapper.get('.friends-hub__requests').text()).toContain('Linus Torvalds');
        expect(wrapper.get('.friends-hub__request-group').text()).toContain('In arrivo');
        expect(wrapper.get('.friends-hub__request-group:nth-child(2)').text()).toContain('Inviate');
        wrapper.unmount();
    });

    it('groups contacts by letter and shows their selected profile cover', async () => {
        const { wrapper } = mountPage({
            data: { ...overview, friends: [
                { ...friend, friendshipId: 3, displayName: 'Zoe', coverId: 'removed-cover' },
                { ...friend, friendshipId: 2, displayName: 'Àlex' },
                { ...friend, displayName: 'Ada Lovelace', coverId: 'poster-16' }
            ] }
        });
        await flushPromises();
        expect(wrapper.findAll('.friend-directory__letter').map(letter => letter.text())).toEqual(['A', 'Z']);
        expect(wrapper.findAll('.friend-entry__name').map(name => name.text())).toEqual(['Ada Lovelace', 'Àlex', 'Zoe']);
        expect(wrapper.findAll('.friend-entry__cover').map(cover => cover.attributes('src')))
            .toEqual([friendCover('poster-16').url, defaultFriendCover.url, defaultFriendCover.url]);
        wrapper.unmount();
    });

    it('filters friends by name and email', async () => {
        const { wrapper } = mountPage();
        await flushPromises();
        await wrapper.get('#friends-search').setValue('example.com');
        expect(wrapper.findAll('.friends-hub__friend')).toHaveLength(1);
        await wrapper.get('#friends-search').setValue('nobody');
        expect(wrapper.text()).toContain('Nessun amico trovato');
        wrapper.unmount();
    });

    it('requires an identifier and reports send failures inline', async () => {
        const send = vi.fn().mockRejectedValue(new Error('offline'));
        const { wrapper, source } = mountPage({ dataSource: { send } });
        await flushPromises();
        await wrapper.get('#open-friendship-management').trigger('click');
        await wrapper.get('#friend-username').setValue('   ');
        await wrapper.get('.friends-hub__invite').trigger('submit');
        expect(wrapper.get('#friend-invite-error').text()).toContain('nickname o un indirizzo email');
        expect(source.send).not.toHaveBeenCalled();
        await wrapper.get('#friend-username').setValue('ok@example.com');
        await wrapper.get('.friends-hub__invite').trigger('submit');
        await flushPromises();
        expect(send).toHaveBeenCalledWith('ok@example.com');
        expect(wrapper.get('#friend-invite-error').text()).toContain('Operazione non riuscita');
        wrapper.unmount();
    });

    it.each([' cinefilo_92 ', 'Ada Lovelace', 'Cinéfilo', 'nickname@cinema'])('sends a nickname without email validation: %s', async identifier => {
        const { wrapper, source } = mountPage();
        await flushPromises();
        await wrapper.get('#open-friendship-management').trigger('click');
        expect(wrapper.get('label[for="friend-username"]').text()).toContain('Nickname o email');
        await wrapper.get('#friend-username').setValue(identifier);
        await wrapper.get('.friends-hub__invite').trigger('submit');
        await flushPromises();
        expect(source.send).toHaveBeenCalledWith(identifier.trim());
        expect(wrapper.find('.friends-hub__invite').exists()).toBe(false);
        expect(wrapper.get('[role="status"]').text()).toContain('Richiesta inviata');
        wrapper.unmount();
    });

    it.each([
        ['ambiguous', 'Usa l’email'], ['notFound', 'Nessun utente trovato'], ['existing', 'già amici']
    ] as const)('shows a useful invite error for %s without closing the form', async (reason, expected) => {
        const { wrapper } = mountPage({ dataSource: { send: vi.fn().mockRejectedValue(new FriendRequestError(reason, 'server error')) } });
        await flushPromises();
        await wrapper.get('#open-friendship-management').trigger('click');
        await wrapper.get('#friend-username').setValue('Cinema');
        await wrapper.get('.friends-hub__invite').trigger('submit');
        await flushPromises();
        expect(wrapper.get('#friend-invite-error').text()).toContain(expected);
        expect(wrapper.get('#friend-username').element.value).toBe('Cinema');
        expect(wrapper.get('#friend-username').attributes('aria-invalid')).toBe('true');
        wrapper.unmount();
    });

    it('keeps accept and decline pending until the server confirms', async () => {
        let resolveResponse!: () => void;
        const respond = vi.fn(() => new Promise<void>(resolve => { resolveResponse = resolve; }));
        const { wrapper, source } = mountPage({ dataSource: { respond } });
        await flushPromises();
        await wrapper.get('#pending-requests').trigger('click');
        const accept = wrapper.get('.friends-hub__button--accept');
        await accept.trigger('click');
        expect(accept.attributes('disabled')).toBeDefined();
        expect(respond).toHaveBeenCalledWith(2, 'accept');
        const cancel = wrapper.get('.friends-hub__button--secondary');
        expect(cancel.attributes('disabled')).toBeDefined();
        await cancel.trigger('click');
        expect(source.cancel).not.toHaveBeenCalled();
        expect(await (wrapper.vm as unknown as { refresh(): Promise<boolean> }).refresh()).toBe(false);
        expect(source.getOverview).toHaveBeenCalledTimes(1);
        (window as unknown as { movieTracker: { currentPage: string } }).movieTracker = { currentPage: 'friendlist' };
        window.dispatchEvent(new CustomEvent(NOTIFICATION_FEED_CHANGED_EVENT));
        await flushPromises();
        expect(source.getOverview).toHaveBeenCalledTimes(1);
        resolveResponse();
        await flushPromises();
        expect(wrapper.text()).toContain('Richiesta accettata.');
        expect(wrapper.get('#pending-request-count').text()).toBe('1');
        wrapper.unmount();
    });

    it('keeps the new account invite intact when an older account send resolves late', async () => {
        let resolveSend!: () => void;
        const send = vi.fn(() => new Promise<void>(resolve => { resolveSend = resolve; }));
        const { wrapper, pinia } = mountPage({ dataSource: { send } });
        await flushPromises();
        await wrapper.get('#open-friendship-management').trigger('click');
        await wrapper.get('#friend-username').setValue('old@example.com');
        await wrapper.get('.friends-hub__invite').trigger('submit');
        expect(send).toHaveBeenCalledWith('old@example.com');

        useSessionStore(pinia).setSession(true, 'user-2');
        await flushPromises();
        await (wrapper.vm as unknown as { showInvite(): Promise<void> }).showInvite();
        await wrapper.get('#friend-username').setValue('new@example.com');
        resolveSend();
        await flushPromises();

        expect(wrapper.get('#friend-username').element.value).toBe('new@example.com');
        expect(wrapper.find('.friends-hub__invite').exists()).toBe(true);
        wrapper.unmount();
    });

    it('refreshes for notification feed changes only while the friends page is active', async () => {
        const getOverview = vi.fn(async () => overview);
        const { wrapper } = mountPage({ dataSource: { getOverview } });
        await flushPromises();
        (window as unknown as { movieTracker: { currentPage: string } }).movieTracker = { currentPage: 'home' };
        window.dispatchEvent(new CustomEvent(NOTIFICATION_FEED_CHANGED_EVENT));
        await flushPromises();
        expect(getOverview).toHaveBeenCalledTimes(1);
        (window as unknown as { movieTracker: { currentPage: string } }).movieTracker.currentPage = 'friendlist';
        window.dispatchEvent(new CustomEvent(NOTIFICATION_FEED_CHANGED_EVENT));
        await flushPromises();
        expect(getOverview).toHaveBeenCalledTimes(2);
        wrapper.unmount();
        delete (window as unknown as { movieTracker?: unknown }).movieTracker;
    });

    it('cancels outgoing requests and supports rejection', async () => {
        const respond = vi.fn().mockResolvedValue(undefined);
        const cancel = vi.fn().mockResolvedValue(undefined);
        const { wrapper } = mountPage({ dataSource: { respond, cancel } });
        await flushPromises();
        await wrapper.get('#pending-requests').trigger('click');
        await wrapper.get('.friends-hub__button--quiet-danger').trigger('click');
        expect(respond).toHaveBeenCalledWith(2, 'reject');
        await flushPromises();
        await wrapper.get('.friends-hub__button--secondary').trigger('click');
        expect(cancel).toHaveBeenCalledWith(3);
        await flushPromises();
        expect(wrapper.text()).toContain('Richiesta annullata.');
        wrapper.unmount();
    });

    it('requires explicit removal confirmation and opens a friend’s lists through the callback', async () => {
        const onOpenFriend = vi.fn();
        const remove = vi.fn().mockResolvedValue(undefined);
        const { wrapper } = mountPage({ onOpenFriend, dataSource: { remove } });
        await flushPromises();
        await wrapper.get('.friend-entry').trigger('click');
        expect(onOpenFriend).toHaveBeenCalledWith(friend, expect.any(HTMLElement), 'watchlist');
        await wrapper.get('.friend-entry').trigger('contextmenu');
        await wrapper.get('.friends-hub__remove-trigger').trigger('click');
        expect(wrapper.text()).toContain('Rimuovere Ada Lovelace?');
        expect(remove).not.toHaveBeenCalled();
        await wrapper.get('.friends-hub__button--danger').trigger('click');
        expect(remove).toHaveBeenCalledWith(1);
        await flushPromises();
        expect(wrapper.text()).toContain('Amicizia rimossa.');
        wrapper.unmount();
    });

    it('keeps removal usable from the visible actions button and shows list privacy', async () => {
        const remove = vi.fn();
        const { wrapper } = mountPage({
            data: { ...overview, friends: [{ ...friend, publicLists: false }] },
            dataSource: { remove }
        });
        const host = document.createElement('div');
        document.body.append(host);
        host.append(wrapper.element);
        try {
            await flushPromises();
            expect(wrapper.get('.friend-entry').text()).toContain('Liste private');
            expect(wrapper.get('#friends-search').element.closest('.friends-hub__toolbar'))
                .toBe(wrapper.get('#open-friendship-management').element.parentElement);

            const actions = wrapper.get('.friend-actions__trigger');
            expect(actions.attributes('aria-label')).toBe('Azioni per Ada Lovelace');
            await actions.trigger('click');
            const removeItem = wrapper.get('.friends-hub__remove-trigger');
            expect(actions.attributes('aria-expanded')).toBe('true');
            expect(document.activeElement).toBe(removeItem.element);
            await removeItem.trigger('click');

            const cancel = wrapper.get('.friend-confirm .friends-hub__text-button');
            expect(document.activeElement).toBe(cancel.element);
            await cancel.trigger('keydown', { key: 'Escape' });
            expect(wrapper.find('.friend-confirm').exists()).toBe(false);
            expect(document.activeElement).toBe(actions.element);
            expect(remove).not.toHaveBeenCalled();
        } finally {
            wrapper.unmount();
            host.remove();
        }
    });

    it('does not read while unauthenticated and ignores a stale load after reset', async () => {
        const getOverview = vi.fn().mockResolvedValue(overview);
        const { wrapper } = mountPage({ authenticated: false, dataSource: { getOverview } });
        await flushPromises();
        expect(getOverview).not.toHaveBeenCalled();
        expect(wrapper.text()).toContain('Accedi per gestire i tuoi amici');
        wrapper.unmount();

        let resolveLoad!: (value: FriendshipOverview) => void;
        const delayedRead = vi.fn(() => new Promise<FriendshipOverview>(resolve => { resolveLoad = resolve; }));
        const next = mountPage({ dataSource: { getOverview: delayedRead } });
        await flushPromises();
        (next.wrapper.vm as unknown as { reset(): void }).reset();
        resolveLoad(overview);
        await flushPromises();
        expect(next.wrapper.get('#friends-count').text()).toBe('0');
        next.wrapper.unmount();
    });

    it('refreshes translated labels without replacing the Vue friends and requests tabs', async () => {
        let language = 'it';
        const listeners = new Set<(language: string) => void>();
        window.i18n = {
            getCurrentLanguage: () => language,
            t: (key: string) => {
                if (key === 'friendsHub.title') return language === 'en' ? 'Friends' : 'Amici';
                if (key === 'friendsHub.requestsTab') return language === 'en' ? 'Requests' : 'Richieste';
                return key;
            },
            addListener: (callback: (language: string) => void) => listeners.add(callback),
            removeListener: (callback: (language: string) => void) => listeners.delete(callback)
        } as never;
        const { wrapper, source } = mountPage({ data: { friends: [friend], received: [], sent: [] } });
        const host = document.createElement('div');
        host.id = 'friends-vue-root';
        host.setAttribute('data-v-app', '');
        document.body.append(host);
        host.append(wrapper.element);
        const tracker = {
            ...friendsFeatureMethods,
            currentPage: 'friendlist',
            i18n: window.i18n,
            showLoading: vi.fn(),
            loadFriendlistData: vi.fn()
        };
        try {
            await flushPromises();
            language = 'en';
            listeners.forEach(listener => listener(language));
            await peopleFeatureMethods.reloadMovieContent.call(tracker);
            expect(tracker.loadFriendlistData).not.toHaveBeenCalled();
            expect(source.getOverview).toHaveBeenCalledTimes(1);
            tracker.loadPendingRequests([]);
            tracker.loadFriendsList([]);
            expect(wrapper.get('#friends-hub-title').text()).toBe('Friends');
            expect(wrapper.get('#pending-requests').text()).toContain('Requests');
            expect(wrapper.get('#pending-request-count').text()).toBe('0');
            expect(wrapper.find('.friend-requests-empty').exists()).toBe(false);
            expect(wrapper.get('#friends-list').text()).toContain('Ada Lovelace');
            await wrapper.get('#pending-requests').trigger('click');
            expect(wrapper.get('#pending-requests').attributes('aria-selected')).toBe('true');
            expect(wrapper.find('.friends-hub__requests').exists()).toBe(true);
            expect(listeners.size).toBe(1);
        } finally {
            wrapper.unmount();
            host.remove();
        }
        expect(listeners.size).toBe(0);
    });
});
