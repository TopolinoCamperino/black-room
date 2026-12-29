import { createApp, type ComponentPublicInstance } from 'vue';
import { appDataLayer } from '../../data/app-data-layer';
import { useSessionStore } from '../../stores/session';
import { appPinia } from '../../vue-runtime';
import { getMovieTracker } from '../../legacy/movie-tracker-bridge';
import FriendsPage from './FriendsPage.vue';
import { FRIENDS_DATA_SOURCE, type FriendsDataSource } from './friends.contract';
import type { FriendDirectoryEntry } from './friends.contract';
import { SOCIAL_DATA_CHANGED_EVENT } from '../notifications/notifications.contract';

interface FriendsPageExposed extends ComponentPublicInstance {
    load(): Promise<void>;
    reset(): void;
    openRequests(): void;
    showInvite(): Promise<void>;
    openFriends(): void;
    refresh(): Promise<boolean>;
}

export interface FriendsFeatureController {
    load(): Promise<void>;
    reset(): void;
    openRequests(): void;
    showInvite(): Promise<void>;
    openFriends(): void;
    refresh(): Promise<boolean>;
}

export interface MountFriendsOptions {
    onOpenFriend?: (friend: FriendDirectoryEntry, button?: HTMLElement, tab?: 'watchlist' | 'watched') => void;
    onChanged?: () => void;
}

let controller: FriendsFeatureController | null = null;

function synchronizeSession(): void {
    const manager = window.authManager;
    const authenticated = manager?.isUserAuthenticated?.() ?? false;
    useSessionStore(appPinia).setSession(authenticated, authenticated ? manager?.user?.id ?? null : null);
}

export function mountFriendsFeature(options: MountFriendsOptions = {}): FriendsFeatureController | null {
    if (controller) return controller;
    const host = document.getElementById('friends-vue-root');
    if (!host) return null;

    synchronizeSession();
    const friendships = appDataLayer.friendships;
    const changed = async <T>(operation: () => Promise<T>): Promise<T> => {
        const result = await operation();
        window.dispatchEvent(new CustomEvent(SOCIAL_DATA_CHANGED_EVENT));
        try {
            options.onChanged?.();
        } catch (error) {
            console.warn('Friends change callback failed:', error);
        }
        return result;
    };
    const dataSource: FriendsDataSource = {
        getOverview: () => friendships.getOverview({ force: true }),
        send: identifier => changed(() => friendships.send(identifier)),
        respond: (id, action) => changed(() => friendships.respond(id, action)),
        cancel: id => changed(() => friendships.cancelRequest(id)),
        remove: id => changed(() => friendships.remove(id))
    };

    const onOpenFriend = options.onOpenFriend ?? ((friend: FriendDirectoryEntry, button?: HTMLElement, tab?: 'watchlist' | 'watched') => {
        void getMovieTracker().then(tracker => tracker.openFriendFromVue?.(friend, button, tab));
    });
    const app = createApp(FriendsPage, { onOpenFriend });
    app.use(appPinia);
    app.provide(FRIENDS_DATA_SOURCE, dataSource);
    const page = app.mount(host) as FriendsPageExposed;
    controller = {
        async load() {
            synchronizeSession();
            await page.refresh();
        },
        reset: () => {
            useSessionStore(appPinia).setSession(false, null);
            page.reset();
        },
        openRequests: () => page.openRequests(),
        showInvite: () => page.showInvite(),
        openFriends: () => page.openFriends(),
        refresh: () => page.refresh()
    };
    window.friendsFeature = controller;
    return controller;
}
