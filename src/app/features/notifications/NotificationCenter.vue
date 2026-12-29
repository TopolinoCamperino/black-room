<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useSessionStore } from '../../stores/session';
import {
    NOTIFICATION_FEED_CHANGED_EVENT, NOTIFICATIONS_DATA_SOURCE, SOCIAL_DATA_CHANGED_EVENT,
    type AppNotification, type NotificationKind
} from './notifications.contract';

const props = withDefaults(defineProps<{ onOpen?: (notification: AppNotification) => void | Promise<void> }>(), {
    onOpen: () => undefined
});
const source = inject(NOTIFICATIONS_DATA_SOURCE, null);
const session = useSessionStore();
const isOpen = ref(false);
const filter = ref<'all' | 'unread'>('all');
const rows = ref<AppNotification[]>([]);
const unreadCount = ref(0);
const nextBeforeId = ref<number | null>(null);
const loading = ref(false);
const loadingMore = ref(false);
const markingAll = ref(false);
const error = ref(false);
const actionPending = ref(new Set<number>());
const actionErrors = ref(new Set<number>());
const language = ref('it');
const root = ref<HTMLElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const visible = ref(typeof document === 'undefined' || document.visibilityState !== 'hidden');
const online = ref(typeof navigator === 'undefined' || navigator.onLine !== false);
let generation = 0;
let loadToken = 0;
let pollTimer: ReturnType<typeof setInterval> | undefined;
let activeLoad: Promise<void> | null = null;
let disposed = false;

const authenticated = computed(() => !!source && session.authenticated && !!session.userId);
const unreadLabel = computed(() => unreadCount.value > 99 ? '99+' : String(unreadCount.value));

function t(key: string, fallback: string, params: Record<string, unknown> = {}): string {
    void language.value;
    const translator = window.i18n as { t?: (key: string, params?: Record<string, unknown>) => string } | undefined;
    const value = translator?.t?.(key, params);
    return value && value !== key ? value : fallback.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
        params[name] === undefined ? match : String(params[name]));
}

function refreshLanguage(): void {
    const i18n = window.i18n as { getCurrentLanguage?: () => string } | undefined;
    language.value = i18n?.getCurrentLanguage?.() || 'it';
}

function dispatchFeedChanged(): void {
    window.dispatchEvent(new CustomEvent(NOTIFICATION_FEED_CHANGED_EVENT));
}

function identitySignature(items: AppNotification[], unread: number): string {
    return `${unread}|${items.map(item => `${item.id}:${item.readAt ? 1 : 0}`).join(',')}`;
}

function replacePage(items: AppNotification[], unread: number, cursor: number | null): void {
    const before = identitySignature(rows.value, unreadCount.value);
    const unique = new Map<number, AppNotification>();
    items.forEach(item => unique.set(item.id, item));
    rows.value = [...unique.values()];
    unreadCount.value = unread;
    nextBeforeId.value = cursor;
    if (before !== identitySignature(rows.value, unreadCount.value)) dispatchFeedChanged();
}

function resetForSession(): void {
    generation++;
    loadToken++;
    activeLoad = null;
    rows.value = [];
    unreadCount.value = 0;
    nextBeforeId.value = null;
    loading.value = false;
    loadingMore.value = false;
    markingAll.value = false;
    actionPending.value = new Set();
    actionErrors.value = new Set();
    error.value = false;
    filter.value = 'all';
    closePanel(false);
}

async function load(reset = true, background = false): Promise<void> {
    if (!authenticated.value || !source || disposed) return;
    if (!visible.value || !online.value) return;
    if (!reset && nextBeforeId.value === null) return;
    if (background && activeLoad) return activeLoad;
    if (!background) activeLoad = null;
    const requestGeneration = generation;
    const requestToken = ++loadToken;
    const userId = session.userId;
    const selectedFilter = filter.value;
    const beforeId = reset ? undefined : nextBeforeId.value ?? undefined;
    const isMore = !reset;
    if (isMore) loadingMore.value = true;
    else loading.value = true;
    if (!background) error.value = false;
    const promise = (async () => {
        try {
            const page = await source.list({ beforeId, unreadOnly: selectedFilter === 'unread' });
            if (requestGeneration !== generation || requestToken !== loadToken || !session.authenticated || session.userId !== userId || filter.value !== selectedFilter) return;
            if (reset) replacePage(page.items, page.unreadCount, page.nextBeforeId);
            else {
                const merged = [...rows.value];
                const indexes = new Map(merged.map((item, index) => [item.id, index]));
                page.items.forEach(item => {
                    const existingIndex = indexes.get(item.id);
                    if (existingIndex === undefined) { indexes.set(item.id, merged.length); merged.push(item); }
                    else merged[existingIndex] = item;
                });
                replacePage(merged, page.unreadCount, page.nextBeforeId);
            }
        } catch {
            if (requestGeneration === generation && requestToken === loadToken && session.userId === userId && filter.value === selectedFilter) error.value = true;
        } finally {
            if (requestGeneration === generation && requestToken === loadToken) {
                if (isMore) loadingMore.value = false;
                else loading.value = false;
            }
            if (activeLoad === promise) activeLoad = null;
        }
    })();
    activeLoad = promise;
    return promise;
}

function invalidateFeedRead(): void {
    loadToken++;
    activeLoad = null;
    loading.value = false;
    loadingMore.value = false;
}

async function markRead(notification: AppNotification, reportFailure = false): Promise<boolean> {
    if (!source || !authenticated.value || notification.readAt || actionPending.value.has(notification.id)) return !!notification.readAt;
    const requestGeneration = generation;
    const userId = session.userId;
    actionPending.value = new Set([...actionPending.value, notification.id]);
    if (reportFailure) actionErrors.value = new Set([...actionErrors.value].filter(id => id !== notification.id));
    try {
        await source.markRead(notification.id);
        if (requestGeneration !== generation || !session.authenticated || session.userId !== userId) return false;
        invalidateFeedRead();
        const before = identitySignature(rows.value, unreadCount.value);
        const readAt = new Date().toISOString();
        rows.value = rows.value.map(item => item.id === notification.id ? { ...item, readAt } : item);
        unreadCount.value = Math.max(0, unreadCount.value - 1);
        if (filter.value === 'unread') rows.value = rows.value.filter(item => item.id !== notification.id);
        if (before !== identitySignature(rows.value, unreadCount.value)) dispatchFeedChanged();
        void load(true, true);
        return true;
    } catch {
        if (reportFailure && requestGeneration === generation && session.authenticated && session.userId === userId) {
            actionErrors.value = new Set([...actionErrors.value, notification.id]);
        }
        return false;
    } finally {
        if (requestGeneration === generation) {
            const pending = new Set(actionPending.value);
            pending.delete(notification.id);
            actionPending.value = pending;
        }
    }
}

async function openNotification(notification: AppNotification): Promise<void> {
    if (actionPending.value.has(notification.id)) return;
    const requestGeneration = generation;
    const userId = session.userId;
    await markRead(notification);
    if (requestGeneration !== generation || !authenticated.value || session.userId !== userId) return;
    if (notification.kind === 'club_screening_rating_request') closePanel();
    await props.onOpen(notification);
    if (requestGeneration !== generation || !authenticated.value || session.userId !== userId) return;
    closePanel();
}

async function markAllRead(): Promise<void> {
    if (!source || !authenticated.value || markingAll.value || unreadCount.value === 0) return;
    const requestGeneration = generation;
    const userId = session.userId;
    markingAll.value = true;
    try {
        await source.markAllRead();
        if (requestGeneration !== generation || !session.authenticated || session.userId !== userId) return;
        invalidateFeedRead();
        const before = identitySignature(rows.value, unreadCount.value);
        const readAt = new Date().toISOString();
        rows.value = filter.value === 'unread' ? [] : rows.value.map(item => ({ ...item, readAt: item.readAt ?? readAt }));
        if (filter.value === 'unread') nextBeforeId.value = null;
        unreadCount.value = 0;
        if (before !== identitySignature(rows.value, unreadCount.value)) dispatchFeedChanged();
        void load(true, true);
    } catch {
        if (requestGeneration === generation && session.userId === userId) error.value = true;
    } finally {
        if (requestGeneration === generation) markingAll.value = false;
    }
}

async function setFilter(value: 'all' | 'unread'): Promise<void> {
    if (filter.value === value) return;
    filter.value = value;
    loadToken++;
    activeLoad = null;
    rows.value = [];
    nextBeforeId.value = null;
    loading.value = false;
    loadingMore.value = false;
    error.value = false;
    actionErrors.value = new Set();
    await load();
}

function closePanel(returnFocus = true): void {
    if (!isOpen.value) return;
    isOpen.value = false;
    if (returnFocus) trigger.value?.focus({ preventScroll: true });
}

async function togglePanel(): Promise<void> {
    if (!authenticated.value) return;
    if (isOpen.value) { closePanel(); return; }
    isOpen.value = true;
    await nextTick();
    panel.value?.focus({ preventScroll: true });
    if (!rows.value.length && !loading.value) await load();
}

function onOutside(event: PointerEvent): void {
    if (isOpen.value && !root.value?.contains(event.target as Node)) closePanel(false);
}
function onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !isOpen.value) return;
    event.preventDefault();
    event.stopPropagation();
    closePanel();
}
function disableLeavingPanel(element: Element): void {
    (element as HTMLElement).inert = true;
    element.setAttribute('aria-hidden', 'true');
}
function updateVisibility(): void { visible.value = document.visibilityState !== 'hidden'; if (visible.value) void load(true, true); }
function updateOnline(): void { online.value = navigator.onLine !== false; if (online.value) void load(true, true); }
function onFocus(): void { if (visible.value && online.value) void load(true, true); }
function onSocialChanged(): void { void load(true, true); }

watch(() => [session.authenticated, session.userId] as const, ([isAuthenticated, userId], [wasAuthenticated, oldUserId]) => {
    if (isAuthenticated !== wasAuthenticated || userId !== oldUserId) {
        resetForSession();
        if (isAuthenticated && userId) void load(true, true);
    }
}, { flush: 'sync' });

onMounted(() => {
    refreshLanguage();
    window.i18n?.addListener?.(refreshLanguage);
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('visibilitychange', updateVisibility);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    window.addEventListener('focus', onFocus);
    window.addEventListener(SOCIAL_DATA_CHANGED_EVENT, onSocialChanged);
    if (authenticated.value) void load(true, true);
    pollTimer = setInterval(() => { if (authenticated.value && visible.value && online.value) void load(true, true); }, 25_000);
});
onBeforeUnmount(() => {
    disposed = true;
    generation++;
    if (pollTimer) clearInterval(pollTimer);
    document.removeEventListener('pointerdown', onOutside);
    document.removeEventListener('keydown', onKeydown);
    document.removeEventListener('visibilitychange', updateVisibility);
    window.removeEventListener('online', updateOnline);
    window.removeEventListener('offline', updateOnline);
    window.removeEventListener('focus', onFocus);
    window.removeEventListener(SOCIAL_DATA_CHANGED_EVENT, onSocialChanged);
    window.i18n?.removeListener?.(refreshLanguage);
});

function eventTitle(kind: NotificationKind): string {
    const titles: Record<NotificationKind, [string, string]> = {
        friend_request: ['notifications.friendRequest', '{{actor}} ti ha inviato una richiesta di amicizia'],
        friend_accepted: ['notifications.friendAccepted', '{{actor}} ha accettato la tua richiesta'],
        club_member_joined: ['notifications.clubMemberJoined', '{{actor}} si è unito a {{club}}'],
        club_proposal: ['notifications.clubProposal', '{{actor}} ha proposto {{movie}} in {{club}}'],
        club_watched: ['notifications.clubWatched', '{{actor}} ha segnato {{movie}} come visto in {{club}}'],
        club_review: ['notifications.clubReview', '{{actor}} ha lasciato una recensione per {{movie}} in {{club}}'],
        club_screening_invite: ['notifications.clubScreeningInvite', '{{actor}} ti ha invitato a vedere {{movie}} con {{club}}'],
        club_screening_updated: ['notifications.clubScreeningUpdated', '{{actor}} ha aggiornato la visione di {{movie}} in {{club}}'],
        club_screening_cancelled: ['notifications.clubScreeningCancelled', '{{actor}} ha annullato la visione di {{movie}} in {{club}}'],
        club_screening_rating_request: ['notifications.clubScreeningRatingRequest', 'Hai visto {{movie}} con {{club}}. Vuoi lasciare un voto?'],
        club_screening_response: ['notifications.clubScreeningResponse', '{{actor}} per {{movie}} in {{club}}: {{response}}']
    };
    return t(titles[kind][0], titles[kind][1]);
}
function eventDescription(item: AppNotification): string {
    const actor = item.actorName || t('notifications.someone', 'Qualcuno');
    const club = item.clubName || t('notifications.club', 'il club');
    const movie = item.movieTitle || t('notifications.movie', 'un film');
    const response = item.screeningResponse === 'accepted' ? t('notifications.screeningAccepted', 'Partecipa')
        : item.screeningResponse === 'declined' ? t('notifications.screeningDeclined', 'Non partecipa') : t('notifications.screeningNeutral', 'Neutro');
    const fallback = eventTitle(item.kind).replace(/\{\{actor\}\}/g, actor).replace(/\{\{club\}\}/g, club).replace(/\{\{movie\}\}/g, movie).replace(/\{\{response\}\}/g, response);
    const key = eventTitleKeys[item.kind];
    return t(key, fallback, { actor, club, movie, response });
}
const eventTitleKeys: Record<NotificationKind, string> = {
    friend_request: 'notifications.friendRequest', friend_accepted: 'notifications.friendAccepted',
    club_member_joined: 'notifications.clubMemberJoined', club_proposal: 'notifications.clubProposal',
    club_watched: 'notifications.clubWatched', club_review: 'notifications.clubReview',
    club_screening_invite: 'notifications.clubScreeningInvite', club_screening_updated: 'notifications.clubScreeningUpdated',
    club_screening_rating_request: 'notifications.clubScreeningRatingRequest',
    club_screening_cancelled: 'notifications.clubScreeningCancelled', club_screening_response: 'notifications.clubScreeningResponse'
};
function relativeDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    const seconds = Math.round((date.getTime() - Date.now()) / 1000);
    const units: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31_536_000], ['month', 2_592_000], ['week', 604_800], ['day', 86_400], ['hour', 3_600], ['minute', 60], ['second', 1]];
    const [unit, size] = units.find(([, unitSize]) => Math.abs(seconds) >= unitSize) ?? units[units.length - 1]!;
    try { return new Intl.RelativeTimeFormat(language.value === 'en' ? 'en' : 'it', { numeric: 'auto' }).format(Math.round(seconds / size), unit); }
    catch { return date.toLocaleDateString(language.value === 'en' ? 'en-GB' : 'it-IT'); }
}
function kindIcon(kind: NotificationKind): string {
    if (kind === 'club_screening_rating_request') return 'fa-star';
    return kind.startsWith('club_screening_') ? 'fa-calendar-alt' : kind.startsWith('club_') ? 'fa-users' : 'fa-user-group';
}
function kindLabel(kind: NotificationKind): string { return kind.startsWith('club_') ? t('notifications.clubCategory', 'Club') : t('notifications.friendsCategory', 'Amicizie'); }
</script>

<template>
    <div v-if="authenticated" ref="root" class="notification-center">
        <button ref="trigger" class="notification-center__trigger" type="button"
            :aria-label="t('notifications.open', 'Apri notifiche') + (unreadCount ? `, ${unreadLabel} ${t('notifications.unread', 'non lette')}` : '')"
            aria-haspopup="dialog" :aria-expanded="isOpen" @click="togglePanel">
            <i class="fa-solid fa-bell" aria-hidden="true"></i>
            <span v-if="unreadCount" class="notification-center__badge" aria-hidden="true">{{ unreadLabel }}</span>
        </button>
        <Transition name="anchored-popover" @before-leave="disableLeavingPanel">
            <section v-if="isOpen" ref="panel" class="notification-center__panel anchored-popover" role="dialog" tabindex="-1"
                :aria-label="t('notifications.title', 'Notifiche')" aria-modal="false">
                <header class="notification-center__header">
                    <div><h2>{{ t('notifications.title', 'Notifiche') }}</h2><p>{{ t('notifications.unreadCount', `${unreadCount} non lette`, { count: unreadCount }) }}</p></div>
                    <button class="notification-center__close" type="button" :aria-label="t('notifications.close', 'Chiudi notifiche')" @click="closePanel()"><i class="fa-solid fa-times" aria-hidden="true"></i></button>
                </header>
                <div class="notification-center__toolbar">
                    <div class="notification-center__filters" role="tablist" :aria-label="t('notifications.filter', 'Filtra notifiche')">
                        <button type="button" role="tab" :aria-selected="filter === 'all'" :class="{ active: filter === 'all' }" @click="setFilter('all')">{{ t('notifications.all', 'Tutte') }}</button>
                        <button type="button" role="tab" :aria-selected="filter === 'unread'" :class="{ active: filter === 'unread' }" @click="setFilter('unread')">{{ t('notifications.unreadOnly', 'Non lette') }}</button>
                    </div>
                    <div class="notification-center__toolbar-actions">
                        <button class="notification-center__refresh" type="button" :aria-label="t('notifications.refresh', 'Aggiorna')" :title="t('notifications.refresh', 'Aggiorna')" @click="load()"><i class="fa-solid fa-rotate" aria-hidden="true"></i></button>
                        <button class="notification-center__mark-all" type="button" :disabled="!unreadCount || markingAll" @click="markAllRead">{{ t('notifications.markAllRead', 'Segna tutte come lette') }}</button>
                    </div>
                </div>
                <div class="notification-center__feed anchored-popover__body" role="feed" :aria-busy="loading || loadingMore">
                    <div v-if="loading && !rows.length" class="notification-center__state" role="status">{{ t('notifications.loading', 'Caricamento notifiche…') }}</div>
                    <div v-else-if="error && !rows.length" class="notification-center__state notification-center__state--error" role="alert">
                        <span>{{ t('notifications.loadError', 'Impossibile caricare le notifiche.') }}</span>
                        <button type="button" @click="load()">{{ t('notifications.retry', 'Riprova') }}</button>
                    </div>
                    <div v-else-if="!rows.length" class="notification-center__state">{{ t('notifications.empty', 'Non ci sono notifiche da mostrare.') }}</div>
                    <article v-for="item in rows" :key="item.id" class="notification-center__item" :class="{ 'is-unread': !item.readAt, 'is-club': item.kind.startsWith('club_') }">
                        <button class="notification-center__item-open" type="button" @click="openNotification(item)">
                            <span class="notification-center__icon" aria-hidden="true"><i :class="['fa-solid', kindIcon(item.kind)]"></i></span>
                            <span class="notification-center__copy"><span class="notification-center__category">{{ kindLabel(item.kind) }}</span><span class="notification-center__message">{{ eventDescription(item) }}</span><time :datetime="item.createdAt">{{ relativeDate(item.createdAt) }}</time></span>
                            <span v-if="!item.readAt" class="notification-center__unread-dot" :aria-label="t('notifications.unread', 'Non letta')"></span>
                        </button>
                        <div v-if="actionErrors.has(item.id)" class="notification-center__action-error" role="alert">
                            {{ t('notifications.markReadError', 'Impossibile segnare come letta.') }}
                            <button type="button" :disabled="actionPending.has(item.id)" @click.stop="markRead(item, true)">{{ t('notifications.retry', 'Riprova') }}</button>
                        </div>
                        <button v-if="!item.readAt" class="notification-center__mark-read" type="button" :disabled="actionPending.has(item.id)" :aria-label="t(actionErrors.has(item.id) ? 'notifications.retryMarkRead' : 'notifications.markRead', actionErrors.has(item.id) ? 'Riprova a segnare come letta' : 'Segna come letta')" :title="t(actionErrors.has(item.id) ? 'notifications.retryMarkRead' : 'notifications.markRead', actionErrors.has(item.id) ? 'Riprova a segnare come letta' : 'Segna come letta')" @click.stop="markRead(item, true)"><i class="fa-solid fa-check" aria-hidden="true"></i></button>
                    </article>
                    <div v-if="error && rows.length" class="notification-center__inline-error" role="alert">{{ t('notifications.loadError', 'Impossibile caricare le notifiche.') }} <button type="button" @click="load()">{{ t('notifications.retry', 'Riprova') }}</button></div>
                    <button v-if="nextBeforeId !== null" class="notification-center__load-more" type="button" :disabled="loadingMore" @click="load(false)">{{ loadingMore ? t('notifications.loading', 'Caricamento notifiche…') : t('notifications.loadMore', 'Carica altre') }}</button>
                </div>
            </section>
        </Transition>
    </div>
</template>

<style scoped>
.notification-center { position: relative; display: inline-flex; align-items: center; color: var(--text-1); }
.notification-center button { font-family: inherit; }
.notification-center__trigger, .notification-center__close, .notification-center__refresh, .notification-center__mark-read {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: var(--r-sm);
    color: var(--text-2);
    cursor: pointer;
}
.notification-center__trigger { position: relative; color: var(--sand-ivory); font-size: var(--fs-lg); }
.notification-center button:focus-visible { outline: 2px solid var(--sand); outline-offset: -2px; }
.notification-center__trigger:is(:hover, [aria-expanded="true"]),
.notification-center__close:hover, .notification-center__refresh:hover, .notification-center__mark-read:hover {
    background: var(--bg-3);
    color: var(--sand-ivory);
}
.notification-center__badge {
    position: absolute;
    inset: 2px 0 auto auto;
    display: grid;
    place-items: center;
    min-width: 20px;
    height: 20px;
    padding-inline: var(--sp-1);
    border: 2px solid var(--bg-1);
    border-radius: var(--r-pill);
    background: var(--sand);
    color: var(--text-on-accent);
    font: 900 11px/1 var(--font-body);
}
.notification-center__panel {
    position: absolute;
    z-index: var(--z-dropdown);
    inset: calc(100% + 10px) 0 auto auto;
    display: flex;
    flex-direction: column;
    width: min(420px, calc(100vw - 24px));
    max-height: min(640px, calc(100dvh - var(--header-h) - 26px));
    overflow: hidden;
    border: 1px solid var(--border-2);
    border-radius: var(--r-lg);
    background: var(--bg-glass-strong);
    backdrop-filter: blur(20px);
    color: var(--text-1);
    box-shadow: var(--shadow-3);
}
.notification-center__panel:focus { outline: none; }
.notification-center__header { display: flex; align-items: flex-start; justify-content: space-between; padding: var(--sp-4) var(--sp-4) var(--sp-2h) var(--sp-4h); }
.notification-center__header h2 { margin: 0; color: var(--sand-ivory); font: 800 21px/1.2 var(--font-body); }
.notification-center__header p { margin: var(--sp-1) 0 0; color: var(--text-2); font-size: var(--fs-sm); }
.notification-center__close { margin: -5px -4px 0 0; font-size: var(--fs-md); }
.notification-center__toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--sp-1) var(--sp-2); padding: 0 var(--sp-3) var(--sp-2h); }
.notification-center__filters {
    display: flex;
    gap: 2px;
    padding: 3px;
    border: 1px solid var(--border-2);
    border-radius: var(--r-pill);
    background: var(--bg-1);
}
.notification-center__filters button {
    min-height: 34px;
    padding-inline: var(--sp-2h);
    border-radius: var(--r-pill);
    color: var(--text-2);
    cursor: pointer;
    font-size: var(--fs-xs);
    font-weight: 800;
}
.notification-center__filters button.active { background: var(--sand); color: var(--text-on-accent); }
.notification-center__filters button:not(.active):hover { background: var(--bg-3); }
.notification-center__toolbar-actions { display: flex; align-items: center; gap: var(--sp-1); margin-inline-start: auto; }
.notification-center__mark-all { min-height: 44px; padding-inline: var(--sp-1); color: var(--sand-soft); cursor: pointer; font-size: var(--fs-xs); text-align: start; }
.notification-center__mark-all:disabled { opacity: .45; cursor: default; }
.notification-center__feed { min-height: 90px; overflow: auto; overscroll-behavior: contain; border-top: 1px solid var(--border-1); padding: var(--sp-2) var(--sp-2) var(--sp-2); }
.notification-center__state { display: grid; place-items: center; gap: var(--sp-2h); min-height: 110px; padding: var(--sp-5); color: var(--text-2); font-size: var(--fs-sm); text-align: center; }
.notification-center__state--error, .notification-center__inline-error, .notification-center__action-error { color: var(--danger-soft, var(--danger)); }
.notification-center__state button, .notification-center__inline-error button, .notification-center__action-error button { color: var(--sand-soft); cursor: pointer; text-decoration: underline; }
.notification-center__item { position: relative; margin-block: 2px; border-radius: var(--r-sm); }
.notification-center__item.is-unread { background: rgba(var(--sand-rgb), .07); }
.notification-center__item-open { display: flex; align-items: flex-start; gap: var(--sp-3); width: 100%; min-height: 76px; padding: var(--sp-3) 52px var(--sp-3) var(--sp-3); border-radius: inherit; text-align: start; cursor: pointer; }
.notification-center__item-open:hover { background: var(--bg-3); }
.notification-center__icon {
    display: grid;
    flex: 0 0 36px;
    height: 36px;
    place-items: center;
    border: 1px solid var(--border-2);
    border-radius: var(--r-sm);
    background: var(--bg-3);
    color: var(--sand-soft);
    font-size: var(--fs-base);
}
.notification-center__item.is-club .notification-center__icon { background: var(--action-club-bg); border-color: var(--action-club-border); color: var(--action-club-text); }
.notification-center__copy { display: grid; min-width: 0; gap: 3px; }
.notification-center__category { color: var(--sand-soft); font-size: var(--fs-xs); font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }
.notification-center__message { color: var(--text-1); font-size: var(--fs-sm); line-height: 1.4; overflow-wrap: anywhere; }
.notification-center__copy time { color: var(--text-3); font-size: var(--fs-xs); }
.notification-center__unread-dot { position: absolute; top: 11px; right: 11px; width: 6px; height: 6px; border-radius: 50%; background: var(--sand); }
.notification-center__mark-read { position: absolute; top: 50%; right: 3px; transform: translateY(-50%); }
.notification-center__mark-read:disabled { opacity: .5; }
.notification-center__load-more { display: block; width: 100%; min-height: 44px; color: var(--sand-soft); cursor: pointer; font-size: var(--fs-xs); }
.notification-center__load-more:disabled { opacity: .6; cursor: wait; }
.notification-center__inline-error { padding: var(--sp-3) var(--sp-4); font-size: var(--fs-xs); text-align: center; }
.notification-center__action-error { display: flex; align-items: center; gap: var(--sp-1); padding: 0 var(--sp-4) var(--sp-2) 60px; font-size: var(--fs-xs); }
@media (max-width: 760px) {
    .notification-center__panel { position: fixed; inset: calc(var(--header-h) + 6px) 12px auto; width: auto; max-height: calc(100dvh - var(--header-h) - 18px - env(safe-area-inset-bottom)); }
}
</style>
