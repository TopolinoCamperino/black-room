<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useSessionStore } from '../../stores/session';
import { NOTIFICATION_FEED_CHANGED_EVENT } from '../notifications/notifications.contract';
import type { FriendDirectoryEntry, FriendRequestEntry, FriendshipOverview } from './friends.contract';
import { FRIENDS_DATA_SOURCE } from './friends.contract';
import { FriendRequestError } from '../../data/repositories/friendship-repository';

const props = defineProps<{ onOpenFriend?: (friend: FriendDirectoryEntry, button?: HTMLElement) => void }>();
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
const removingFriend = ref<string | null>(null);
const language = ref('it');
const inviteInput = ref<HTMLInputElement | null>(null);
let generation = 0;
let loadPromise: Promise<void> | null = null;

const friends = computed(() => {
    const needle = query.value.trim().toLocaleLowerCase();
    if (!needle) return overview.value.friends;
    return overview.value.friends.filter(friend => `${friend.displayName} ${friend.email}`.toLocaleLowerCase().includes(needle));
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
    await Promise.resolve();
    inviteInput.value?.focus();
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
        inviteOpen.value = false;
    }
}

function requestActionKey(request: FriendRequestEntry): string { return `${request.direction}:${request.friendshipId}`; }
function friendActionKey(friend: FriendDirectoryEntry): string { return `remove:${friend.friendshipId}`; }
function avatarInitial(name: string): string { return name.trim().charAt(0).toLocaleUpperCase() || '?'; }
function browse(friend: FriendDirectoryEntry, event: MouseEvent): void {
    props.onOpenFriend?.(friend, event.currentTarget as HTMLElement);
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
            <div>
                <p class="friends-hub__eyebrow">{{ translate('friendsHub.eyebrow', 'La tua rete') }}</p>
                <h2 id="friends-hub-title">{{ translate('friendsHub.title', 'Amici') }}</h2>
            </div>
            <button v-if="session.authenticated" id="open-friendship-management" class="friends-hub__invite-toggle" type="button" @click="showInvite">
                <i class="fas fa-plus" aria-hidden="true"></i>{{ translate('friendsHub.invite', 'Invita un amico') }}
            </button>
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
                    {{ translate('friendsHub.requestsTab', 'Richieste') }} <span id="pending-request-count" class="friends-hub__count" :class="{ 'is-unread': requestCount > 0 }">{{ requestCount }}</span>
                </button>
            </div>

            <p v-if="error" class="friends-hub__message friends-hub__message--error" role="alert">{{ error }}</p>
            <p v-if="success" class="friends-hub__message friends-hub__message--success" role="status">{{ success }}</p>

            <form v-if="inviteOpen && activeTab === 'friends'" class="friends-hub__invite" @submit.prevent="sendRequest">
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
                <button class="friends-hub__text-button" type="button" @click="inviteOpen = false">{{ translate('friendsHub.closeInvite', 'Chiudi') }}</button>
            </form>

            <div v-if="loading" class="friends-hub__empty" role="status">{{ translate('friendsHub.loading', 'Caricamento…') }}</div>
            <template v-else-if="activeTab === 'friends'">
                <label class="friends-hub__search-wrap" for="friends-search">
                    <i class="fas fa-search" aria-hidden="true"></i>
                    <input id="friends-search" v-model="query" type="search" :aria-label="translate('friendsHub.search', 'Cerca tra i tuoi amici')" :placeholder="translate('friendsHub.search', 'Cerca tra i tuoi amici')" />
                </label>
                <div v-if="friends.length" id="friends-list" class="friends-hub__list">
                    <article v-for="friend in friends" :key="friend.friendshipId" class="friends-hub__friend">
                        <div class="friends-hub__avatar" aria-hidden="true">
                            <img v-if="friend.avatarData" :src="friend.avatarData" alt="" />
                            <span v-else>{{ avatarInitial(friend.displayName) }}</span>
                        </div>
                        <div class="friends-hub__friend-copy">
                            <strong>{{ friend.displayName }}</strong>
                            <span>{{ friend.email }}</span>
                            <small v-if="friend.publicLists">{{ translate('friendsHub.friendStats', '{watchlist} da vedere · {watched} visti', { watchlist: friend.watchlistCount, watched: friend.watchedCount }) }}</small>
                            <small v-else>{{ translate('friendsHub.privateLists', 'Liste private') }}</small>
                        </div>
                        <div v-if="removingFriend === String(friend.friendshipId)" class="friends-hub__confirm" :aria-label="translate('friendsHub.removeConfirm', 'Conferma rimozione')">
                            <span>{{ translate('friendsHub.removeQuestion', 'Rimuovere {name}?', { name: friend.displayName }) }}</span>
                            <button class="friends-hub__button friends-hub__button--danger" type="button" :disabled="pendingActions.size > 0" @click="runAction(friendActionKey(friend), () => dataSource.remove(friend.friendshipId), translate('friendsHub.friendRemoved', 'Amicizia rimossa.'))">{{ translate('friendsHub.remove', 'Rimuovi') }}</button>
                            <button class="friends-hub__text-button" type="button" @click="removingFriend = null">{{ translate('friendsHub.cancel', 'Annulla') }}</button>
                        </div>
                        <template v-else>
                            <button v-if="friend.publicLists" class="friends-hub__button friends-hub__button--secondary" type="button" @click="browse(friend, $event)">{{ translate('friendsHub.viewLists', 'Vedi le liste') }}</button>
                            <span v-else class="friends-hub__private-caption">{{ translate('friendsHub.privateDescription', 'Questo amico ha scelto di non condividere le proprie liste.') }}</span>
                            <button class="friends-hub__remove-trigger" type="button" :disabled="pendingActions.size > 0" :aria-label="translate('friendsHub.removeFriendNamed', 'Rimuovi {name}', { name: friend.displayName })" @click="removingFriend = String(friend.friendshipId)">{{ translate('friendsHub.remove', 'Rimuovi') }}</button>
                        </template>
                        <p v-if="actionErrors[friendActionKey(friend)]" class="friends-hub__inline-error friends-hub__friend-error" role="alert">{{ actionErrors[friendActionKey(friend)] }}</p>
                    </article>
                </div>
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
.friends-hub { color: var(--text-1, #f3fdff); font-family: var(--font-body, 'Nunito', sans-serif); }
.friends-hub__header { display:flex; align-items:center; justify-content:space-between; gap:16px; margin-bottom:20px; }
.friends-hub__eyebrow { margin:0 0 3px; color:var(--text-3,#829ea4); font-size:.78rem; letter-spacing:.08em; text-transform:uppercase; }
.friends-hub h2 { margin:0; font-size:clamp(1.5rem,3vw,2rem); }
.friends-hub__invite-toggle,.friends-hub__button { min-height:44px; border:1px solid var(--border-2,rgba(228,212,188,.17)); border-radius:8px; padding:9px 14px; color:var(--text-1,#f3fdff); background:var(--bg-3,#0c2228); font:600 .9rem var(--font-body,'Nunito',sans-serif); cursor:pointer; transition:background-color .16s ease,border-color .16s ease,transform .16s ease; }
.friends-hub__invite-toggle { color:var(--text-on-accent,#241d13); background:var(--sand,#c5ae89); border-color:var(--sand,#c5ae89); }
.friends-hub__invite-toggle span { margin-right:7px; font-size:1.2em; }
.friends-hub__button:hover,.friends-hub__invite-toggle:hover { transform:translateY(-1px); }
.friends-hub__tabs { display:flex; gap:6px; border-bottom:1px solid var(--border-1,rgba(228,212,188,.09)); margin-bottom:18px; }
.friends-hub__tabs button { min-height:46px; display:flex; align-items:center; gap:9px; border:0; border-bottom:2px solid transparent; padding:0 14px; color:var(--text-2,#bcd0d4); background:transparent; font:600 .94rem var(--font-body,'Nunito',sans-serif); cursor:pointer; }
.friends-hub__tabs button.is-active { color:var(--sand-soft,#e4d4bc); border-bottom-color:var(--sand,#c5ae89); }
.friends-hub__count { min-width:23px; height:23px; display:grid; place-items:center; border-radius:99px; color:var(--text-2,#bcd0d4); background:var(--bg-3,#0c2228); font-size:.76rem; }
.friends-hub__count.is-unread { color:#241d13; background:var(--sand,#c5ae89); }
.friends-hub__message { margin:0 0 14px; padding:10px 12px; border-radius:8px; }
.friends-hub__message--error,.friends-hub__inline-error { color:#f1bfc4; background:var(--action-remove-bg,#362125); }
.friends-hub__message--success { color:#cce8d5; background:var(--status-watched-bg,#1b3329); }
.friends-hub__invite { display:grid; grid-template-columns:minmax(180px,.75fr) minmax(280px,1.25fr) auto; align-items:center; gap:12px; margin-bottom:18px; padding:14px; border:1px solid var(--border-2,rgba(228,212,188,.17)); border-radius:8px; background:var(--bg-2,#07161b); }
.friends-hub__invite-copy { display:grid; gap:4px; }
.friends-hub__invite-copy span,.friends-hub__friend-copy span,.friends-hub__friend-copy small { color:var(--text-3,#829ea4); font-size:.84rem; }
.friends-hub__invite-fields { display:flex; gap:8px; }
.friends-hub input { min-width:0; min-height:44px; border:1px solid var(--border-2,rgba(228,212,188,.17)); border-radius:8px; padding:0 12px; color:var(--text-1,#f3fdff); background:var(--bg-1,#020a0d); font:inherit; }
.friends-hub input:focus-visible,.friends-hub button:focus-visible { outline:2px solid var(--sand,#c5ae89); outline-offset:2px; }
.friends-hub__button--primary { color:var(--text-on-accent,#241d13); background:var(--sand,#c5ae89); border-color:var(--sand,#c5ae89); }
.friends-hub__text-button,.friends-hub__remove-trigger { min-height:44px; border:0; padding:8px; color:var(--text-2,#bcd0d4); background:transparent; font:600 .84rem var(--font-body,'Nunito',sans-serif); cursor:pointer; }
.friends-hub__remove-trigger { color:#e6bbc1; }
.friends-hub__search-wrap { display:flex; align-items:center; gap:9px; max-width:440px; min-height:46px; margin-bottom:12px; padding:0 12px; border:1px solid var(--border-1,rgba(228,212,188,.09)); border-radius:8px; color:var(--text-3,#829ea4); background:var(--bg-2,#07161b); }
.friends-hub__search-wrap input { width:100%; border:0; background:transparent; outline:0; }
.friends-hub__list { display:grid; gap:8px; }
.friends-hub__friend,.friends-hub__request { position:relative; display:flex; align-items:center; gap:12px; min-height:78px; padding:12px; border:1px solid var(--border-1,rgba(228,212,188,.09)); border-radius:8px; background:var(--bg-2,#07161b); }
.friends-hub__avatar { flex:0 0 46px; width:46px; height:46px; display:grid; place-items:center; overflow:hidden; border:1px solid var(--border-2,rgba(228,212,188,.17)); border-radius:50%; color:var(--sand-soft,#e4d4bc); background:var(--bg-4,#12343b); font-weight:700; }
.friends-hub__avatar img { width:100%; height:100%; object-fit:cover; }
.friends-hub__friend-copy { min-width:0; flex:1; display:grid; gap:2px; }
.friends-hub__friend-copy strong,.friends-hub__friend-copy span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.friends-hub__friend-copy small { font-size:.77rem; }
.friends-hub__private-caption { color:var(--text-3,#829ea4); font-size:.82rem; }
.friends-hub__button--secondary { background:var(--action-neutral-bg,#152c34); border-color:var(--action-neutral-border,#365660); }
.friends-hub__confirm { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:6px; }
.friends-hub__confirm span { flex-basis:100%; color:var(--text-2,#bcd0d4); text-align:right; font-size:.82rem; }
.friends-hub__button--danger,.friends-hub__button--quiet-danger { color:#e6bbc1; background:var(--action-remove-bg,#362125); border-color:var(--action-remove-border,#86545b); }
.friends-hub__inline-error { display:inline-block; padding:5px 8px; border-radius:6px; font-size:.8rem; }
.friends-hub__friend-error { position:absolute; top:calc(100% - 1px); right:10px; z-index:1; }
.friends-hub__requests { display:grid; gap:22px; }
.friends-hub__group-heading { display:flex; align-items:center; gap:8px; margin:0 0 9px; }
.friends-hub__group-heading h3 { margin:0; font-size:1rem; }
.friends-hub__group-heading span { color:var(--text-3,#829ea4); font-size:.84rem; }
.friends-hub__request-actions { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:7px; }
.friends-hub__button--accept { color:#cce8d5; background:var(--status-watched-bg,#1b3329); border-color:var(--status-watched-border,#527d65); }
.friends-hub__subtle-empty { margin:0; padding:12px 0; color:var(--text-3,#829ea4); }
.friends-hub__empty,.friends-hub__notice { padding:32px 16px; text-align:center; color:var(--text-2,#bcd0d4); }
.friends-hub__empty h3,.friends-hub__notice h3 { margin:0 0 7px; color:var(--text-1,#f3fdff); }
.friends-hub__empty p,.friends-hub__notice p { margin:0 0 14px; }
.sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
@media (max-width:700px) {
    .friends-hub__header { align-items:flex-start; }
    .friends-hub__invite { grid-template-columns:1fr; }
    .friends-hub__invite-fields { flex-direction:column; }
    .friends-hub__friend,.friends-hub__request { align-items:flex-start; flex-wrap:wrap; }
    .friends-hub__friend-copy { flex-basis:calc(100% - 60px); }
    .friends-hub__friend > .friends-hub__button--secondary { margin-left:58px; }
    .friends-hub__request-actions { width:100%; padding-left:58px; justify-content:flex-start; }
    .friends-hub__confirm { width:100%; justify-content:flex-start; padding-left:58px; }
    .friends-hub__confirm span { text-align:left; }
}
@media (prefers-reduced-motion:reduce) { .friends-hub__button,.friends-hub__invite-toggle { transition:none; } }
</style>
