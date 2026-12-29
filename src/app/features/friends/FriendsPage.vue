<script setup lang="ts">
import { friendCover } from './friend-covers';
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useSessionStore } from '../../stores/session';
import { NOTIFICATION_FEED_CHANGED_EVENT } from '../notifications/notifications.contract';
import type { FriendDirectoryEntry, FriendRequestEntry, FriendshipOverview } from './friends.contract';
import { FRIENDS_DATA_SOURCE } from './friends.contract';
import { FriendRequestError } from '../../data/repositories/friendship-repository';

const props = defineProps<{ onOpenFriend?: (friend: FriendDirectoryEntry, button?: HTMLElement, tab?: 'watchlist' | 'watched') => void }>();
const dataSource = inject(FRIENDS_DATA_SOURCE);
if (!dataSource) throw new Error('FriendsDataSource non configurato');

const session = useSessionStore();
const emptyOverview = (): FriendshipOverview => ({ friends: [], received: [], sent: [] });
const overview = ref<FriendshipOverview>(emptyOverview());
const activeTab = ref<'friends' | 'requests'>('friends');
const query = ref('');
const inviteOpen = ref(false);
const inviteIdentifier = ref('');
const loading = ref(false);
const error = ref<string | null>(null);
const success = ref<string | null>(null);
const actionErrors = ref<Record<string, string>>({});
const pendingActions = ref(new Set<string>());
const menuFriend = ref<number | null>(null);
const removingFriend = ref<number | null>(null);
const language = ref('it');
const inviteInput = ref<HTMLInputElement | null>(null);
const inviteButton = ref<HTMLButtonElement | null>(null);
const searchInput = ref<HTMLInputElement | null>(null);
let generation = 0;
let loadPromise: Promise<void> | null = null;

const friends = computed(() => {
    const needle = query.value.trim().toLocaleLowerCase();
    if (!needle) return overview.value.friends;
    return overview.value.friends.filter(friend => `${friend.displayName} ${friend.email}`.toLocaleLowerCase().includes(needle));
});
const directory = computed(() => {
    const collator = new Intl.Collator(language.value, { sensitivity: 'base', numeric: true });
    const groups = new Map<string, FriendDirectoryEntry[]>();
    for (const friend of [...friends.value].sort((a, b) => collator.compare(a.displayName, b.displayName))) {
        const initial = friend.displayName.trim().normalize('NFD').replace(/\p{M}/gu, '').match(/^\p{L}/u)?.[0];
        const letter = initial?.toLocaleUpperCase(language.value) ?? '#';
        const group = groups.get(letter);
        if (group) group.push(friend);
        else groups.set(letter, [friend]);
    }
    return [...groups].sort(([a], [b]) => collator.compare(a, b))
        .flatMap(([letter, entries]) => entries.map((friend, index) => ({ friend, letter: index === 0 ? letter : null })));
});
const requestCount = computed(() => overview.value.received.length);

function translate(key: string, fallback: string, params: Record<string, unknown> = {}): string {
    void language.value;
    const translator = window.i18n as { t?: (key: string, params?: Record<string, unknown>) => string } | undefined;
    const translated = translator?.t?.(key, params);
    if (translated && translated !== key) return translated;
    return fallback.replace(/\{([^}]+)\}/g, (match, name: string) => String(params[name] ?? match));
}

function refreshLanguage(): void {
    const translator = window.i18n as { getCurrentLanguage?: () => string } | undefined;
    language.value = translator?.getCurrentLanguage?.() ?? 'it';
}

function clearMessages(): void {
    error.value = null;
    success.value = null;
    actionErrors.value = {};
}

async function load(): Promise<void> {
    if (loading.value && loadPromise) return loadPromise;
    const requestGeneration = ++generation;
    const userId = session.userId;
    clearMessages();
    if (!session.authenticated || !userId) {
        overview.value = emptyOverview();
        loading.value = false;
        return;
    }
    loading.value = true;
    const pending = (async () => {
        try {
            const result = await dataSource.getOverview();
            if (requestGeneration !== generation || !session.authenticated || session.userId !== userId) return;
            overview.value = result;
        } catch {
            if (requestGeneration === generation && session.userId === userId) {
                error.value = translate('friendsHub.loadError', 'Impossibile caricare amici e richieste. Riprova.');
            }
        } finally {
            if (requestGeneration === generation) loading.value = false;
        }
    })();
    loadPromise = pending;
    try {
        await pending;
    } finally {
        if (loadPromise === pending) loadPromise = null;
    }
}

function reset(): void {
    generation += 1;
    loadPromise = null;
    loading.value = false;
    overview.value = emptyOverview();
    query.value = '';
    inviteIdentifier.value = '';
    inviteOpen.value = false;
    menuFriend.value = null;
    removingFriend.value = null;
    pendingActions.value = new Set();
    clearMessages();
}

function openRequests(): void { activeTab.value = 'requests'; }
function openFriends(): void { activeTab.value = 'friends'; }

async function refresh(): Promise<boolean> {
    if (pendingActions.value.size > 0) return false;
    await load();
    return true;
}

async function showInvite(): Promise<void> {
    activeTab.value = 'friends';
    inviteOpen.value = true;
    await nextTick();
    inviteInput.value?.focus();
}

function closeInvite(): void {
    inviteOpen.value = false;
    inviteButton.value?.focus();
}

async function runAction(key: string, action: () => Promise<unknown>, message?: string): Promise<boolean> {
    if (pendingActions.value.size > 0) return false;
    const requestGeneration = generation;
    const userId = session.userId;
    let confirmed = false;
    pendingActions.value = new Set([...pendingActions.value, key]);
    actionErrors.value = { ...actionErrors.value, [key]: '' };
    error.value = null;
    success.value = null;
    try {
        await action();
        if (requestGeneration !== generation || !session.authenticated || session.userId !== userId) return false;
        confirmed = true;
        if (message) success.value = message;
        try {
            const updated = await dataSource.getOverview();
            if (requestGeneration !== generation || !session.authenticated || session.userId !== userId) return false;
            overview.value = updated;
        } catch {
            if (requestGeneration === generation && session.userId === userId) {
                error.value = translate('friendsHub.loadError', 'Impossibile caricare amici e richieste. Riprova.');
            }
        }
    } catch (cause) {
        if (requestGeneration === generation && session.userId === userId) {
            const inviteErrors = {
                ambiguous: ['friendsHub.ambiguousNickname', 'Più utenti hanno questo nickname. Usa l’email.'],
                notFound: ['friendsHub.userNotFound', 'Nessun utente trovato. Controlla nickname o email.'],
                existing: ['friendsHub.existingRequest', 'Siete già amici o c’è già una richiesta in attesa.']
            } as const;
            const copy = key === 'invite' && cause instanceof FriendRequestError ? inviteErrors[cause.reason] : null;
            actionErrors.value = { ...actionErrors.value, [key]: copy ? translate(copy[0], copy[1])
                : translate('friendsHub.actionError', 'Operazione non riuscita. Riprova.') };
        }
    } finally {
        if (requestGeneration === generation) {
            const next = new Set(pendingActions.value);
            next.delete(key);
            pendingActions.value = next;
        }
    }
    return confirmed;
}

async function sendRequest(): Promise<void> {
    const identifier = inviteIdentifier.value.trim();
    if (!identifier) {
        actionErrors.value = { ...actionErrors.value, invite: translate('friendsHub.invalidIdentifier', 'Inserisci un nickname o un indirizzo email.') };
        return;
    }
    const requestGeneration = generation;
    const userId = session.userId;
    const confirmed = await runAction('invite', () => dataSource.send(identifier), translate('friendsHub.requestSent', 'Richiesta inviata.'));
    if (confirmed && requestGeneration === generation && session.authenticated && session.userId === userId) {
        inviteIdentifier.value = '';
        if (activeTab.value === 'friends') closeInvite();
        else inviteOpen.value = false;
    }
}

function requestActionKey(request: FriendRequestEntry): string { return `${request.direction}:${request.friendshipId}`; }
function friendActionKey(friend: FriendDirectoryEntry): string { return `remove:${friend.friendshipId}`; }
function avatarInitial(name: string): string { return name.trim().charAt(0).toLocaleUpperCase() || '?'; }
let holdTimer: ReturnType<typeof setTimeout> | undefined;
let suppressClick = false;
function stopHold() { clearTimeout(holdTimer); }
async function openMenu(id: number) {
    removingFriend.value = null;
    menuFriend.value = id;
    await nextTick();
    if (menuFriend.value === id) document.getElementById(`friend-menu-${id}`)?.querySelector('button')?.focus();
}
function closeMenu(id: number) {
    menuFriend.value = null;
    document.getElementById(`friend-actions-${id}`)?.focus();
}
function leaveMenu(event: FocusEvent, id: number) {
    if (menuFriend.value === id && !(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) {
        menuFriend.value = null;
    }
}
async function askToRemove(id: number) {
    menuFriend.value = null;
    removingFriend.value = id;
    await nextTick();
    document.getElementById(`friend-cancel-removal-${id}`)?.focus();
}
function cancelRemoval(id: number) {
    removingFriend.value = null;
    document.getElementById(`friend-actions-${id}`)?.focus();
}
async function confirmRemoval(friend: FriendDirectoryEntry) {
    const id = friend.friendshipId;
    const panel = document.getElementById(`friend-confirm-removal-${id}`);
    const confirmed = await runAction(friendActionKey(friend), () => dataSource.remove(id), translate('friendsHub.friendRemoved', 'Amicizia rimossa.'));
    if (removingFriend.value !== id) return;
    const restoreFocus = document.activeElement === document.body || panel?.contains(document.activeElement);
    if (confirmed) {
        removingFriend.value = null;
        if (restoreFocus) searchInput.value?.focus();
    } else if (restoreFocus) {
        document.getElementById(`friend-cancel-removal-${id}`)?.focus();
    }
}
function startHold(event: PointerEvent, id: number) {
    stopHold();
    suppressClick = false;
    if (event.pointerType === 'touch') holdTimer = setTimeout(() => {
        suppressClick = true;
        openMenu(id);
    }, 550);
}
function closeOutside(event: PointerEvent) {
    if (menuFriend.value !== null && !(event.target as Element).closest('.friend-actions')) menuFriend.value = null;
}
onMounted(() => document.addEventListener('pointerdown', closeOutside));
onBeforeUnmount(() => {
    stopHold();
    document.removeEventListener('pointerdown', closeOutside);
});
function browse(friend: FriendDirectoryEntry, event: MouseEvent, tab: 'watchlist' | 'watched' = 'watchlist'): void {
    props.onOpenFriend?.(friend, event.currentTarget as HTMLElement, tab);
}

function handleLanguageChange(): void { refreshLanguage(); }
const languageBridge = window.i18n as { addListener?: (callback: (language: string) => void) => void; removeListener?: (callback: (language: string) => void) => void } | undefined;
function handleNotificationFeedChange(): void {
    if (window.movieTracker?.currentPage !== 'friendlist' || pendingActions.value.size > 0) return;
    void refresh();
}

watch(() => [session.authenticated, session.userId] as const, () => {
    reset();
    if (session.authenticated && session.userId) void load();
});
watch([activeTab, query], () => {
    menuFriend.value = null;
    removingFriend.value = null;
});

onMounted(() => {
    refreshLanguage();
    languageBridge?.addListener?.(handleLanguageChange);
    window.addEventListener(NOTIFICATION_FEED_CHANGED_EVENT, handleNotificationFeedChange);
    if (session.authenticated && session.userId) void load();
});
onBeforeUnmount(() => {
    generation += 1;
    languageBridge?.removeListener?.(handleLanguageChange);
    window.removeEventListener(NOTIFICATION_FEED_CHANGED_EVENT, handleNotificationFeedChange);
});

defineExpose({ load, reset, openRequests, openFriends, showInvite, refresh });
</script>

<template>
    <section class="friends-hub" aria-labelledby="friends-hub-title">
        <header class="friends-hub__header">
            <h2 id="friends-hub-title">{{ translate('friendsHub.title', 'Amici') }}</h2>
        </header>

        <div v-if="!session.authenticated" class="friends-hub__notice">
            <h3>{{ translate('friendsHub.authTitle', 'Accedi per gestire i tuoi amici') }}</h3>
            <p>{{ translate('friendsHub.authText', 'Le richieste e le liste condivise appariranno qui.') }}</p>
        </div>
        <template v-else>
            <div class="friends-hub__tabs" role="tablist" :aria-label="translate('friendsHub.navigation', 'Sezioni amici')">
                <button id="friends-tab" type="button" role="tab" :aria-selected="activeTab === 'friends'" :class="{ 'is-active': activeTab === 'friends' }" @click="activeTab = 'friends'">
                    {{ translate('friendsHub.friendsTab', 'Amici') }} <span id="friends-count" class="friends-hub__count">{{ overview.friends.length }}</span>
                </button>
                <button id="pending-requests" type="button" role="tab" :aria-selected="activeTab === 'requests'" :class="{ 'is-active': activeTab === 'requests' }" @click="activeTab = 'requests'">
                    {{ translate('friendsHub.requestsTab', 'Richieste') }} <span v-show="requestCount > 0" id="pending-request-count" class="friends-hub__count" :class="{ 'is-unread': requestCount > 0 }">{{ requestCount }}</span>
                </button>
            </div>

            <p v-if="error" class="friends-hub__message friends-hub__message--error" role="alert">{{ error }}</p>
            <p v-if="success" class="friends-hub__message friends-hub__message--success" role="status">{{ success }}</p>

            <div v-if="activeTab === 'friends'" class="friends-hub__toolbar">
                <label class="friends-hub__search-wrap" for="friends-search">
                    <i class="fas fa-search" aria-hidden="true"></i>
                    <input id="friends-search" ref="searchInput" v-model="query" type="search" :aria-label="translate('friendsHub.search', 'Cerca tra i tuoi amici')" :placeholder="translate('friendsHub.searchPlaceholder', 'Cerca amici')" />
                </label>
                <button id="open-friendship-management" ref="inviteButton" class="friends-hub__invite-toggle" type="button"
                    :aria-expanded="inviteOpen" :aria-controls="inviteOpen ? 'friend-invite-form' : undefined"
                    @click="inviteOpen ? closeInvite() : showInvite()">
                    <i class="fas fa-plus" aria-hidden="true"></i>{{ translate('friendsHub.invite', 'Invita un amico') }}
                </button>
            </div>
            <form v-if="inviteOpen && activeTab === 'friends'" id="friend-invite-form" class="friends-hub__invite"
                @submit.prevent="sendRequest" @keydown.esc.stop="closeInvite">
                <div class="friends-hub__invite-copy">
                    <strong>{{ translate('friendsHub.inviteTitle', 'Invia una richiesta') }}</strong>
                    <span>{{ translate('friendsHub.inviteDescription', 'Inserisci il nickname o l’email con cui il tuo amico usa Black Room.') }}</span>
                </div>
                <label class="sr-only" for="friend-username">{{ translate('friendsHub.identifierLabel', 'Nickname o email del tuo amico') }}</label>
                <div class="friends-hub__invite-fields">
                    <input id="friend-username" ref="inviteInput" v-model="inviteIdentifier" type="text" autocomplete="off" autocapitalize="off" :spellcheck="false" :placeholder="translate('friendsHub.identifierPlaceholder', 'Nickname o email')" :aria-invalid="Boolean(actionErrors.invite)" :aria-describedby="actionErrors.invite ? 'friend-invite-error' : undefined" />
                    <button id="send-friend-request" class="friends-hub__button friends-hub__button--primary" type="submit" :disabled="pendingActions.size > 0">
                        {{ pendingActions.has('invite') ? translate('friendsHub.sending', 'Invio…') : translate('friendsHub.send', 'Invia') }}
                    </button>
                </div>
                <span v-if="actionErrors.invite" id="friend-invite-error" class="friends-hub__inline-error" role="alert">{{ actionErrors.invite }}</span>
                <button class="friends-hub__text-button" type="button" @click="closeInvite">{{ translate('friendsHub.closeInvite', 'Chiudi') }}</button>
            </form>

            <div v-if="loading" class="friends-hub__empty" role="status">{{ translate('friendsHub.loading', 'Caricamento…') }}</div>
            <template v-else-if="activeTab === 'friends'">
                <ul v-if="directory.length" id="friends-list" class="friend-directory" role="list">
                    <li v-for="{ friend, letter } in directory" :key="friend.friendshipId" class="friend-directory__item">
                        <h3 v-if="letter" class="friend-directory__letter">{{ letter }}</h3>
                        <article class="friends-hub__friend">
                            <button class="friend-entry" type="button"
                                @click="(!suppressClick || $event.detail === 0) && browse(friend, $event)"
                                @contextmenu.prevent="openMenu(friend.friendshipId)"
                                @keydown.shift.f10.prevent="openMenu(friend.friendshipId)"
                                @keydown.context-menu.prevent="openMenu(friend.friendshipId)"
                                @pointerdown="startHold($event, friend.friendshipId)" @pointerup="stopHold" @pointercancel="stopHold" @pointerleave="stopHold">
                                <img class="friend-entry__cover" :src="friendCover(friend.coverId).url" alt="" width="2160" height="660" loading="lazy" draggable="false" />
                                <span class="friends-hub__avatar" aria-hidden="true">
                                    <img v-if="friend.avatarData" :src="friend.avatarData" alt="" draggable="false" />
                                    <span v-else>{{ avatarInitial(friend.displayName) }}</span>
                                </span>
                                <span class="friend-entry__name">
                                    <strong>{{ friend.displayName }}</strong>
                                    <span v-if="!friend.publicLists" class="friend-entry__private">
                                        <i class="fas fa-lock" aria-hidden="true"></i>{{ translate('friendsHub.privateLists', 'Liste private') }}
                                    </span>
                                </span>
                            </button>
                            <div class="friend-actions" @focusout="leaveMenu($event, friend.friendshipId)"
                                @keydown.esc.stop="menuFriend === friend.friendshipId && closeMenu(friend.friendshipId)">
                                <button :id="'friend-actions-' + friend.friendshipId" class="friend-actions__trigger" type="button"
                                    :aria-label="translate('friendsHub.friendActions', 'Azioni per {name}', { name: friend.displayName })"
                                    :aria-expanded="menuFriend === friend.friendshipId"
                                    :aria-controls="menuFriend === friend.friendshipId ? 'friend-menu-' + friend.friendshipId : undefined"
                                    @click="menuFriend === friend.friendshipId ? closeMenu(friend.friendshipId) : openMenu(friend.friendshipId)">
                                    <i class="fas fa-ellipsis" aria-hidden="true"></i>
                                </button>
                                <div v-if="menuFriend === friend.friendshipId" :id="'friend-menu-' + friend.friendshipId" class="friend-menu">
                                    <button class="friends-hub__remove-trigger" type="button" :aria-disabled="pendingActions.size > 0"
                                        @click="pendingActions.size === 0 && askToRemove(friend.friendshipId)">{{ translate('friendsHub.remove', 'Rimuovi') }}</button>
                                </div>
                            </div>
                            <div v-if="removingFriend === friend.friendshipId" :id="'friend-confirm-removal-' + friend.friendshipId"
                                class="friends-hub__confirm friend-confirm" role="group" :aria-labelledby="'friend-remove-question-' + friend.friendshipId"
                                @keydown.esc.stop="cancelRemoval(friend.friendshipId)">
                                <span :id="'friend-remove-question-' + friend.friendshipId">{{ translate('friendsHub.removeQuestion', 'Rimuovere {name}?', { name: friend.displayName }) }}</span>
                                <button :id="'friend-cancel-removal-' + friend.friendshipId" class="friends-hub__text-button" type="button"
                                    @click="cancelRemoval(friend.friendshipId)">{{ translate('friendsHub.cancel', 'Annulla') }}</button>
                                <button class="friends-hub__button friends-hub__button--danger" type="button" :disabled="pendingActions.size > 0"
                                    @click="confirmRemoval(friend)">{{ translate('friendsHub.remove', 'Rimuovi') }}</button>
                                <p v-if="actionErrors[friendActionKey(friend)]" class="friends-hub__inline-error" role="alert">{{ actionErrors[friendActionKey(friend)] }}</p>
                            </div>
                        </article>
                    </li>
                </ul>
                <div v-else class="friends-hub__empty">
                    <h3>{{ query ? translate('friendsHub.noSearchResults', 'Nessun amico trovato') : translate('friendsHub.noFriends', 'La tua lista è ancora vuota') }}</h3>
                    <p>{{ query ? translate('friendsHub.tryAnotherSearch', 'Prova con un altro nome o indirizzo email.') : translate('friendsHub.noFriendsText', 'Invita qualcuno per scoprire cosa sta guardando e condividere le liste.') }}</p>
                    <button v-if="!query" class="friends-hub__text-button" type="button" @click="showInvite">{{ translate('friendsHub.inviteFirst', 'Invita il primo amico') }}</button>
                </div>
            </template>
            <section v-else class="friends-hub__requests" :aria-label="translate('friendsHub.requestsTab', 'Richieste')">
                <div class="friends-hub__request-group">
                    <div class="friends-hub__group-heading"><h3>{{ translate('friendsHub.received', 'In arrivo') }}</h3><span>{{ overview.received.length }}</span></div>
                    <div v-if="overview.received.length" class="friends-hub__list">
                        <article v-for="request in overview.received" :key="request.friendshipId" class="friends-hub__request">
                            <div class="friends-hub__avatar" aria-hidden="true"><img v-if="request.avatarData" :src="request.avatarData" alt="" /><span v-else>{{ avatarInitial(request.displayName) }}</span></div>
                            <div class="friends-hub__friend-copy"><strong>{{ request.displayName }}</strong><span>{{ request.email }}</span><small>{{ translate('friendsHub.requestedAt', 'Richiesta ricevuta') }}</small></div>
                            <div class="friends-hub__request-actions">
                                <button class="friends-hub__button friends-hub__button--accept" type="button" :disabled="pendingActions.size > 0" @click="runAction(requestActionKey(request), () => dataSource.respond(request.friendshipId, 'accept'), translate('friendsHub.requestAccepted', 'Richiesta accettata.'))">{{ pendingActions.has(requestActionKey(request)) ? translate('friendsHub.working', 'Attendi…') : translate('friendsHub.accept', 'Accetta') }}</button>
                                <button class="friends-hub__button friends-hub__button--quiet-danger" type="button" :disabled="pendingActions.size > 0" @click="runAction(requestActionKey(request), () => dataSource.respond(request.friendshipId, 'reject'))">{{ translate('friendsHub.decline', 'Rifiuta') }}</button>
                                <p v-if="actionErrors[requestActionKey(request)]" class="friends-hub__inline-error" role="alert">{{ actionErrors[requestActionKey(request)] }}</p>
                            </div>
                        </article>
                    </div>
                    <p v-else class="friends-hub__subtle-empty">{{ translate('friendsHub.noReceived', 'Non hai richieste in arrivo.') }}</p>
                </div>
                <div class="friends-hub__request-group">
                    <div class="friends-hub__group-heading"><h3>{{ translate('friendsHub.sent', 'Inviate') }}</h3><span>{{ overview.sent.length }}</span></div>
                    <div v-if="overview.sent.length" class="friends-hub__list">
                        <article v-for="request in overview.sent" :key="request.friendshipId" class="friends-hub__request">
                            <div class="friends-hub__avatar" aria-hidden="true"><img v-if="request.avatarData" :src="request.avatarData" alt="" /><span v-else>{{ avatarInitial(request.displayName) }}</span></div>
                            <div class="friends-hub__friend-copy"><strong>{{ request.displayName }}</strong><span>{{ request.email }}</span><small>{{ translate('friendsHub.awaitingResponse', 'In attesa di risposta') }}</small></div>
                            <div class="friends-hub__request-actions">
                                <button class="friends-hub__button friends-hub__button--secondary" type="button" :disabled="pendingActions.size > 0" @click="runAction(requestActionKey(request), () => dataSource.cancel(request.friendshipId), translate('friendsHub.requestCancelled', 'Richiesta annullata.'))">{{ pendingActions.has(requestActionKey(request)) ? translate('friendsHub.working', 'Attendi…') : translate('friendsHub.cancelRequest', 'Annulla richiesta') }}</button>
                                <p v-if="actionErrors[requestActionKey(request)]" class="friends-hub__inline-error" role="alert">{{ actionErrors[requestActionKey(request)] }}</p>
                            </div>
                        </article>
                    </div>
                    <p v-else class="friends-hub__subtle-empty">{{ translate('friendsHub.noSent', 'Non hai richieste inviate in attesa.') }}</p>
                </div>
            </section>
        </template>
    </section>
</template>

<style scoped>
.friends-hub {
    container:friends / inline-size;
    color:var(--text-1, #f3fdff); font-family:var(--font-body, 'Nunito', sans-serif);
}
.friends-hub__header { margin-bottom:var(--sp-4h); }
.friends-hub h2 { margin:0; font:var(--title-page); color:var(--sand-ivory); }
.friends-hub__invite-toggle,.friends-hub__button { min-height:44px; border:1px solid var(--border-2,rgba(228,212,188,.17)); border-radius:var(--r-sm); padding:var(--sp-2) var(--sp-4); color:var(--text-1,#f3fdff); background:var(--bg-3,#0c2228); font:700 .9rem var(--font-body,'Nunito',sans-serif); cursor:pointer; transition:background-color .16s ease,border-color .16s ease,transform .16s ease; }
.friends-hub__invite-toggle { display:inline-flex; align-items:center; justify-content:center; flex:none; gap:var(--sp-2); color:var(--text-on-accent,#241d13); background:var(--sand,#c5ae89); border-color:var(--sand,#c5ae89); }
.friends-hub__button:hover,.friends-hub__invite-toggle:hover { transform:translateY(-1px); }
.friends-hub__tabs { display:flex; gap:var(--sp-2); border-bottom:1px solid var(--border-1,rgba(228,212,188,.09)); margin-bottom:var(--sp-4); }
.friends-hub__tabs button { min-height:46px; display:flex; align-items:center; gap:var(--sp-2); border:0; border-bottom:2px solid transparent; padding:0 var(--sp-4); color:var(--text-2,#bcd0d4); background:transparent; font:600 .94rem var(--font-body,'Nunito',sans-serif); cursor:pointer; }
.friends-hub__tabs button.is-active { color:var(--sand-soft,#e4d4bc); border-bottom-color:var(--sand,#c5ae89); }
.friends-hub__count { min-width:23px; height:23px; display:grid; place-items:center; border-radius:var(--r-pill); color:var(--text-2,#bcd0d4); background:var(--bg-3,#0c2228); font-size:var(--fs-xs); }
.friends-hub__count.is-unread { color:#241d13; background:var(--sand,#c5ae89); }
.friends-hub__message { margin:0 0 var(--sp-4); padding:var(--sp-2h) var(--sp-3); border-radius:var(--r-sm); }
.friends-hub__message--error,.friends-hub__inline-error { color:#f1bfc4; background:var(--action-remove-bg,#362125); }
.friends-hub__message--success { color:#cce8d5; background:var(--status-watched-bg,#1b3329); }
.friends-hub__invite { display:grid; grid-template-columns:minmax(180px,.75fr) minmax(280px,1.25fr) auto; align-items:center; gap:var(--sp-3); margin-bottom:var(--sp-4); padding:var(--sp-4); border:1px solid var(--border-2,rgba(228,212,188,.17)); border-radius:var(--r-sm); background:var(--bg-2,#07161b); }
.friends-hub__invite-copy { display:grid; gap:var(--sp-1); }
.friends-hub__invite-copy span,.friends-hub__friend-copy span,.friends-hub__friend-copy small { color:var(--text-3,#829ea4); font-size:var(--fs-sm); }
.friends-hub__invite-fields { display:flex; gap:var(--sp-2); }
.friends-hub input { min-width:0; min-height:44px; border:1px solid var(--border-2,rgba(228,212,188,.17)); border-radius:var(--r-sm); padding:0 var(--sp-3); color:var(--text-1,#f3fdff); background:var(--bg-1,#020a0d); font:inherit; }
.friends-hub input:focus-visible,.friends-hub button:focus-visible { outline:2px solid var(--sand,#c5ae89); outline-offset:2px; }
.friends-hub__button--primary { color:var(--text-on-accent,#241d13); background:var(--sand,#c5ae89); border-color:var(--sand,#c5ae89); }
.friends-hub__text-button,.friends-hub__remove-trigger { min-height:44px; border:0; padding:var(--sp-2); color:var(--text-2,#bcd0d4); background:transparent; font:600 .84rem var(--font-body,'Nunito',sans-serif); cursor:pointer; }
.friends-hub__remove-trigger { color:#e6bbc1; }
.friends-hub__toolbar { display:flex; align-items:stretch; gap:var(--sp-3); margin-bottom:var(--sp-3); }
.friends-hub__search-wrap { display:flex; align-items:center; flex:1; gap:var(--sp-2); min-width:0; max-width:440px; min-height:46px; padding-inline:var(--sp-3) var(--sp-2); border:1px solid var(--border-2); border-radius:var(--r-sm); color:var(--text-3); background:var(--bg-2); }
.friends-hub__search-wrap:focus-within { outline:2px solid var(--sand); outline-offset:2px; }
.friends-hub__search-wrap input { flex:1; width:100%; border:0; padding:0; background:transparent; }
.friends-hub__search-wrap input:focus-visible { outline:0; }
.friends-hub__search-wrap input::placeholder { color:var(--text-3); opacity:1; }
.friends-hub__list { display:grid; gap:var(--sp-2); }
.friends-hub__request { position:relative; display:flex; align-items:center; gap:var(--sp-3); min-height:78px; padding:var(--sp-3); border:1px solid var(--border-1,rgba(228,212,188,.09)); border-radius:var(--r-sm); background:var(--bg-2,#07161b); }
.friends-hub__avatar { flex:0 0 46px; width:46px; height:46px; display:grid; place-items:center; overflow:hidden; border:1px solid var(--border-2,rgba(228,212,188,.17)); border-radius:50%; color:var(--sand-soft,#e4d4bc); background:var(--bg-4,#12343b); font-weight:700; }
.friends-hub__avatar img { width:100%; height:100%; object-fit:cover; }
.friends-hub__friend-copy { min-width:0; flex:1; display:grid; gap:2px; }
.friends-hub__friend-copy strong,.friends-hub__friend-copy span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.friends-hub__friend-copy small { font-size:var(--fs-xs); }
.friends-hub__button--secondary { background:var(--action-neutral-bg,#152c34); border-color:var(--action-neutral-border,#365660); }
.friends-hub__confirm { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:var(--sp-2); }
.friends-hub__confirm span { flex-basis:100%; color:var(--text-2,#bcd0d4); text-align:right; font-size:var(--fs-sm); }
.friends-hub__button--danger,.friends-hub__button--quiet-danger { color:#e6bbc1; background:var(--action-remove-bg,#362125); border-color:var(--action-remove-border,#86545b); }
.friends-hub__inline-error { display:inline-block; padding:var(--sp-1) var(--sp-2); border-radius:var(--r-xs); font-size:var(--fs-sm); }
.friends-hub__requests { display:grid; gap:var(--sp-5); }
.friends-hub__group-heading { display:flex; align-items:center; gap:var(--sp-2); margin:0 0 var(--sp-2); }
.friends-hub__group-heading h3 { margin:0; font-size:var(--fs-md); }
.friends-hub__group-heading span { color:var(--text-3,#829ea4); font-size:var(--fs-sm); }
.friends-hub__request-actions { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:var(--sp-2); }
.friends-hub__button--accept { color:#cce8d5; background:var(--status-watched-bg,#1b3329); border-color:var(--status-watched-border,#527d65); }
.friends-hub__subtle-empty { margin:0; padding:var(--sp-3) 0; color:var(--text-3,#829ea4); }
.friends-hub__empty,.friends-hub__notice { padding:var(--sp-6) var(--sp-4); text-align:center; color:var(--text-2,#bcd0d4); }
.friends-hub__empty h3,.friends-hub__notice h3 { margin:0 0 var(--sp-2); color:var(--text-1,#f3fdff); }
.friends-hub__empty p,.friends-hub__notice p { margin:0 0 var(--sp-4); }
.sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
@media (max-width:760px) {
    .friends-hub__invite { grid-template-columns:1fr; }
    .friends-hub__invite-fields { flex-direction:column; }
    .friends-hub__request { align-items:flex-start; flex-wrap:wrap; }
    .friends-hub__friend-copy { flex-basis:calc(100% - 60px); }
    .friends-hub__request-actions { width:100%; padding-left:58px; justify-content:flex-start; }
    .friends-hub__confirm { width:100%; justify-content:flex-start; padding-left:58px; }
    .friends-hub__confirm span { text-align:left; }
}
@media (prefers-reduced-motion:reduce) { .friends-hub__button,.friends-hub__invite-toggle { transition:none; } }
.friend-directory {
    display:grid; grid-template-columns:repeat(2,minmax(0,1fr));
    gap:var(--sp-2) var(--sp-3); margin:var(--sp-4h) 0 0; padding:0; list-style:none;
}
@container friends (min-width:960px) {
    .friend-directory { grid-template-columns:repeat(3,minmax(0,1fr)); }
}
@container friends (min-width:1500px) {
    .friend-directory { grid-template-columns:repeat(4,minmax(0,1fr)); }
}
.friend-directory__item {
    display:grid; grid-row:span 2; grid-template-rows:subgrid; min-width:0;
}
.friend-directory__item > .friends-hub__friend { grid-row:2; align-self:start; }
.friend-directory__letter {
    display:flex; align-items:center; gap:var(--sp-3); margin:0;
    color:var(--sand-soft); font-size:var(--fs-sm); font-weight:800;
}
.friend-directory__letter::after { content:''; flex:1; height:1px; background:var(--border-1); }
@media (max-width:760px) {
    .friend-directory { grid-template-columns:minmax(0,1fr); gap:var(--sp-2); }
    .friend-directory__item { display:block; grid-row:auto; }
    .friend-directory__letter { margin:var(--sp-2) 0; }
}
.friends-hub__friend { position:relative; min-width:0; }
.friend-entry {
    position:relative; isolation:isolate; display:flex; align-items:center; gap:var(--sp-3);
    width:100%; min-height:72px; padding:var(--sp-2h) 56px var(--sp-2h) var(--sp-4);
    border:1px solid var(--border-1); border-radius:var(--r-md);
    background:var(--bg-2); color:var(--text-1); text-align:start; font:inherit;
    cursor:pointer; touch-action:manipulation; -webkit-touch-callout:none; user-select:none;
}
.friend-entry__cover {
    position:absolute; z-index:-1; inset:0 0 0 auto;
    width:74%; height:100%; object-fit:cover; object-position:75% center;
    border-radius:inherit; pointer-events:none;
    mask-image:linear-gradient(90deg, transparent, #000 46%, #000 75%, rgba(0,0,0,.38));
}
.friend-entry__name { display:grid; min-width:0; gap:var(--sp-1); }
.friend-entry__name strong {
    overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
    font-weight:800; text-shadow:0 1px 4px var(--bg-1);
}
.friend-entry__private {
    display:flex; align-items:center; gap:var(--sp-1);
    color:var(--text-2); font-size:var(--fs-xs); text-shadow:0 1px 4px var(--bg-1);
}
.friend-actions { position:absolute; inset-block-start:14px; inset-inline-end:6px; }
.friend-actions__trigger {
    display:grid; place-items:center; width:44px; height:44px; margin-inline-start:auto;
    border:0; border-radius:var(--r-sm); background:transparent; color:var(--text-1);
    font:inherit; cursor:pointer; touch-action:manipulation;
}
.friend-actions__trigger i { text-shadow:0 1px 2px var(--bg-1), 0 1px 4px var(--bg-1); }
.friend-actions__trigger[aria-expanded="true"] { color:var(--sand-soft); }
.friend-menu,.friend-confirm {
    padding:var(--sp-2);
    border:1px solid var(--border-2); border-radius:var(--r-sm); background:var(--bg-2);
}
.friend-menu { position:absolute; z-index:var(--z-base); inset-block-start:calc(100% + 4px); inset-inline-end:0; }
.friend-menu button { min-width:104px; width:100%; border-radius:var(--r-xs); }
.friend-menu button[aria-disabled="true"] { opacity:.55; cursor:default; }
.friends-hub__friend .friend-confirm { justify-content:flex-start; margin-top:var(--sp-2); padding:var(--sp-2) var(--sp-3); }
.friend-confirm span { text-align:start; overflow-wrap:anywhere; }
.friend-confirm p { margin:0; }
@media (max-width:420px) {
    .friends-hub__toolbar { gap:var(--sp-2); }
    .friends-hub__invite-toggle { padding-inline:var(--sp-2h); }
}
@media (max-width:360px) {
    .friends-hub__search-wrap { gap:var(--sp-2); padding-inline:var(--sp-2h) var(--sp-1); }
    .friends-hub__search-wrap input { font-size:var(--fs-base); }
}
@media (hover:hover) and (pointer:fine) {
    .friend-entry:hover { border-color:var(--sand); }
    .friend-actions__trigger:hover { color:var(--sand-soft); }
    .friend-menu button:hover:not([aria-disabled="true"]) { background:var(--bg-3); }
}
</style>
