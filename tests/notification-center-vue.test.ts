// @vitest-environment jsdom

import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NotificationCenter from '../src/app/features/notifications/NotificationCenter.vue';
import { NOTIFICATION_FEED_CHANGED_EVENT, NOTIFICATIONS_DATA_SOURCE, SOCIAL_DATA_CHANGED_EVENT, type AppNotification, type NotificationPage, type NotificationsDataSource } from '../src/app/features/notifications/notifications.contract';
import { useSessionStore } from '../src/app/stores/session';

const note = (id: number, readAt: string | null = null): AppNotification => ({
    id, kind: 'friend_request', actorId: `actor-${id}`, actorName: `Person ${id}`, clubId: null,
    clubName: null, movieId: null, movieTitle: null, friendshipId: id,
    createdAt: '2026-10-25T10:00:00.000Z', readAt
});
const page = (items: AppNotification[], unreadCount = items.filter(item => !item.readAt).length, nextBeforeId: number | null = null): NotificationPage => ({ items, unreadCount, nextBeforeId });

function mountCenter(options: {
    source?: Partial<NotificationsDataSource>;
    authenticated?: boolean;
    userId?: string | null;
    onOpen?: (notification: AppNotification) => void;
} = {}) {
    const pinia = createPinia();
    const session = useSessionStore(pinia);
    session.setSession(options.authenticated ?? true, options.userId === undefined ? 'user-1' : options.userId);
    const list = vi.fn<NotificationsDataSource['list']>().mockResolvedValue(page([note(1)]));
    const markRead = vi.fn<NotificationsDataSource['markRead']>().mockResolvedValue(undefined);
    const markAllRead = vi.fn<NotificationsDataSource['markAllRead']>().mockResolvedValue(undefined);
    const source = { list, markRead, markAllRead, ...options.source };
    const wrapper = mount(NotificationCenter, {
        props: { onOpen: options.onOpen },
        attachTo: document.body,
        global: { plugins: [pinia], provide: { [NOTIFICATIONS_DATA_SOURCE as symbol]: source } }
    });
    return { wrapper, source, session };
}

beforeEach(() => {
    vi.useRealTimers();
    window.i18n = undefined;
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
});
afterEach(() => { vi.useRealTimers(); });

describe('NotificationCenter', () => {
    it('hides without a source or session and never reads while signed out', async () => {
        const noSource = mount(NotificationCenter, { global: { plugins: [createPinia()] } });
        expect(noSource.find('.notification-center').exists()).toBe(false);
        noSource.unmount();
        const { wrapper, source } = mountCenter({ authenticated: false });
        await flushPromises();
        expect(wrapper.find('.notification-center').exists()).toBe(false);
        expect(source.list).not.toHaveBeenCalled();
        wrapper.unmount();
    });

    it('loads current user and drops stale results immediately on account changes', async () => {
        let resolve!: (value: NotificationPage) => void;
        const list = vi.fn(() => new Promise<NotificationPage>(done => { resolve = done; }));
        const { wrapper, session } = mountCenter({ source: { list } });
        await flushPromises();
        expect(list).toHaveBeenCalledTimes(1);
        session.setSession(false);
        await wrapper.vm.$nextTick();
        expect(wrapper.find('.notification-center').exists()).toBe(false);
        resolve(page([note(99)]));
        await flushPromises();
        session.setSession(true, 'user-2');
        await wrapper.vm.$nextTick();
        await flushPromises();
        expect(list).toHaveBeenCalledTimes(2);
        expect(wrapper.text()).not.toContain('Person 99');
        wrapper.unmount();
    });

    it('marks a notification only after confirmation and opens even when marking fails', async () => {
        let confirm!: () => void;
        let item = note(1);
        const list = vi.fn<NotificationsDataSource['list']>().mockImplementation(async () => page([item], item.readAt ? 0 : 1));
        const markRead = vi.fn(() => new Promise<void>(resolve => { confirm = () => { item = { ...item, readAt: new Date().toISOString() }; resolve(); }; }));
        const onOpen = vi.fn();
        const { wrapper } = mountCenter({ source: { list, markRead }, onOpen });
        await flushPromises();
        await wrapper.get('.notification-center__trigger').trigger('click');
        await flushPromises();
        expect(wrapper.get('.notification-center__badge').text()).toBe('1');
        const open = wrapper.get('.notification-center__item-open');
        await open.trigger('click');
        expect(markRead).toHaveBeenCalledWith(1);
        expect(onOpen).not.toHaveBeenCalled();
        expect(wrapper.get('.notification-center__badge').text()).toBe('1');
        confirm();
        await flushPromises();
        expect(onOpen).toHaveBeenCalledWith(note(1));
        expect(wrapper.find('.notification-center__badge').exists()).toBe(false);
        wrapper.unmount();

        const failedOpen = vi.fn();
        const failed = mountCenter({ source: { markRead: vi.fn().mockRejectedValue(new Error('offline')) }, onOpen: failedOpen });
        await flushPromises();
        await failed.wrapper.get('.notification-center__trigger').trigger('click');
        await flushPromises();
        await failed.wrapper.get('.notification-center__item-open').trigger('click');
        await flushPromises();
        expect(failedOpen).toHaveBeenCalledWith(note(1));
        expect(failed.wrapper.get('.notification-center__badge').text()).toBe('1');
        failed.wrapper.unmount();
    });

    it('marks all only after server confirmation and emits feed changes', async () => {
        const changed = vi.fn();
        window.addEventListener(NOTIFICATION_FEED_CHANGED_EVENT, changed);
        let item = note(1);
        const list = vi.fn<NotificationsDataSource['list']>().mockImplementation(async () => page([item], item.readAt ? 0 : 1));
        const markAllRead = vi.fn(async () => { item = { ...item, readAt: new Date().toISOString() }; });
        const { wrapper, source } = mountCenter({ source: { list, markAllRead } });
        await flushPromises();
        await wrapper.get('.notification-center__trigger').trigger('click');
        await flushPromises();
        await wrapper.get('.notification-center__mark-all').trigger('click');
        await flushPromises();
        expect(source.markAllRead).toHaveBeenCalledTimes(1);
        expect(wrapper.find('.notification-center__badge').exists()).toBe(false);
        expect(changed).toHaveBeenCalled();
        window.removeEventListener(NOTIFICATION_FEED_CHANGED_EVENT, changed);
        wrapper.unmount();
    });

    it('switches filters, merges pages without duplicate rows and refreshes on social changes', async () => {
        const list = vi.fn<NotificationsDataSource['list']>()
            .mockResolvedValueOnce(page([note(3), note(2)], 2, 2))
            .mockResolvedValueOnce(page([note(2), note(1)], 1, null))
            .mockResolvedValueOnce(page([note(4, '2026-10-25')], 1, null));
        const { wrapper } = mountCenter({ source: { list } });
        await flushPromises();
        await wrapper.get('.notification-center__trigger').trigger('click');
        await flushPromises();
        expect(wrapper.findAll('.notification-center__item')).toHaveLength(2);
        await wrapper.get('.notification-center__load-more').trigger('click');
        await flushPromises();
        expect(wrapper.findAll('.notification-center__item')).toHaveLength(3);
        expect(new Set(wrapper.findAll('.notification-center__item-open').map(item => item.text())).size).toBe(3);
        await wrapper.get('[role="tab"][aria-selected="false"]').trigger('click');
        await flushPromises();
        expect(list).toHaveBeenLastCalledWith({ unreadOnly: true });
        expect(wrapper.findAll('.notification-center__item')).toHaveLength(1);
        window.dispatchEvent(new Event(SOCIAL_DATA_CHANGED_EVENT));
        await flushPromises();
        expect(list).toHaveBeenCalledTimes(4);
        wrapper.unmount();
    });

    it('finishes a pending read after switching filters without leaving its action disabled', async () => {
        let item = note(1);
        let confirm!: () => void;
        const list = vi.fn<NotificationsDataSource['list']>().mockImplementation(async options =>
            page(options?.unreadOnly && item.readAt ? [] : [item], item.readAt ? 0 : 1));
        const markRead = vi.fn(() => new Promise<void>(resolve => { confirm = () => {
            item = { ...item, readAt: new Date().toISOString() };
            resolve();
        }; }));
        const { wrapper } = mountCenter({ source: { list, markRead } });
        await flushPromises();
        await wrapper.get('.notification-center__trigger').trigger('click');
        await wrapper.get('.notification-center__mark-read').trigger('click');
        await wrapper.get('[role="tab"][aria-selected="false"]').trigger('click');
        await flushPromises();
        confirm();
        await flushPromises();
        expect(wrapper.findAll('.notification-center__item')).toHaveLength(0);
        expect(wrapper.find('.notification-center__badge').exists()).toBe(false);
        await wrapper.get('[role="tab"][aria-selected="false"]').trigger('click');
        await flushPromises();
        expect(wrapper.findAll('.notification-center__item')).toHaveLength(1);
        expect(wrapper.find('.notification-center__mark-read').exists()).toBe(false);
        wrapper.unmount();
    });

    it('closes with Escape/outside click, returns focus and removes listeners and polling', async () => {
        vi.useFakeTimers();
        const { wrapper, source } = mountCenter();
        await flushPromises();
        const trigger = wrapper.get('.notification-center__trigger').element;
        await wrapper.get('.notification-center__trigger').trigger('click');
        await flushPromises();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await wrapper.vm.$nextTick();
        expect(wrapper.find('.notification-center__panel').exists()).toBe(false);
        expect(document.activeElement).toBe(trigger);
        await wrapper.get('.notification-center__trigger').trigger('click');
        await flushPromises();
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        await wrapper.vm.$nextTick();
        expect(wrapper.find('.notification-center__panel').exists()).toBe(false);
        const calls = source.list.mock.calls.length;
        await vi.advanceTimersByTimeAsync(25_000);
        expect(source.list.mock.calls.length).toBeGreaterThan(calls);
        wrapper.unmount();
        const finalCalls = source.list.mock.calls.length;
        await vi.advanceTimersByTimeAsync(50_000);
        expect(source.list.mock.calls.length).toBe(finalCalls);
    });

    it('keeps only the newest overlapping feed result', async () => {
        const resolves: Array<(value: NotificationPage) => void> = [];
        const list = vi.fn(() => new Promise<NotificationPage>(resolve => resolves.push(resolve)));
        const { wrapper } = mountCenter({ source: { list } });
        expect(list).toHaveBeenCalledTimes(1);
        await wrapper.get('.notification-center__trigger').trigger('click');
        await flushPromises();
        await wrapper.get('.notification-center__refresh').trigger('click');
        expect(list).toHaveBeenCalledTimes(2);
        resolves[1]!(page([note(2)]));
        await flushPromises();
        resolves[0]!(page([note(1)]));
        await flushPromises();
        expect(wrapper.text()).toContain('Person 2');
        expect(wrapper.text()).not.toContain('Person 1');
        wrapper.unmount();
    });

    it('reloads after a confirmed read and ignores a stale unread feed response', async () => {
        let item = note(1);
        let resolveStale!: (value: NotificationPage) => void;
        let call = 0;
        const list = vi.fn<NotificationsDataSource['list']>(() => {
            call++;
            if (call === 2) return new Promise(resolve => { resolveStale = resolve; });
            return Promise.resolve(page([item], item.readAt ? 0 : 1));
        });
        const markRead = vi.fn(async () => { item = { ...item, readAt: new Date().toISOString() }; });
        const { wrapper } = mountCenter({ source: { list, markRead } });
        await flushPromises();
        await wrapper.get('.notification-center__trigger').trigger('click');
        await flushPromises();
        await wrapper.get('.notification-center__refresh').trigger('click');
        await wrapper.get('.notification-center__mark-read').trigger('click');
        await flushPromises();
        resolveStale(page([note(1)], 1));
        await flushPromises();
        expect(wrapper.find('.notification-center__badge').exists()).toBe(false);
        expect(wrapper.find('.notification-center__mark-read').exists()).toBe(false);
        wrapper.unmount();
    });

    it('does not navigate after logout while marking the notification read', async () => {
        let confirm!: () => void;
        const markRead = vi.fn(() => new Promise<void>(resolve => { confirm = resolve; }));
        const onOpen = vi.fn();
        const { wrapper, session } = mountCenter({ source: { markRead }, onOpen });
        await flushPromises();
        await wrapper.get('.notification-center__trigger').trigger('click');
        await flushPromises();
        await wrapper.get('.notification-center__item-open').trigger('click');
        session.setSession(false);
        session.setSession(true, 'user-2');
        confirm();
        await flushPromises();
        expect(onOpen).not.toHaveBeenCalled();
        wrapper.unmount();
    });

    it('shows a retryable error when the single mark-read action fails', async () => {
        const markRead = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(undefined);
        const { wrapper } = mountCenter({ source: { markRead } });
        await flushPromises();
        await wrapper.get('.notification-center__trigger').trigger('click');
        await flushPromises();
        await wrapper.get('.notification-center__mark-read').trigger('click');
        await flushPromises();
        expect(wrapper.get('.notification-center__action-error').text()).toContain('Impossibile segnare come letta');
        await wrapper.get('.notification-center__action-error button').trigger('click');
        await flushPromises();
        expect(markRead).toHaveBeenCalledTimes(2);
        wrapper.unmount();
    });

    it('pauses polling while hidden or offline and refreshes when visibility or network returns', async () => {
        vi.useFakeTimers();
        const { wrapper, source } = mountCenter();
        await flushPromises();
        const calls = source.list.mock.calls.length;
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
        document.dispatchEvent(new Event('visibilitychange'));
        await vi.advanceTimersByTimeAsync(50_000);
        expect(source.list).toHaveBeenCalledTimes(calls);
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
        document.dispatchEvent(new Event('visibilitychange'));
        await flushPromises();
        expect(source.list).toHaveBeenCalledTimes(calls + 1);
        Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
        window.dispatchEvent(new Event('offline'));
        const onlineCalls = source.list.mock.calls.length;
        await vi.advanceTimersByTimeAsync(50_000);
        expect(source.list).toHaveBeenCalledTimes(onlineCalls);
        wrapper.unmount();
    });
});
