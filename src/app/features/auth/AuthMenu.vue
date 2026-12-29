<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import defaultAvatarUrl from '../../../assets/icons/user.png';
import { useSessionStore } from '../../stores/session';
import { legacyI18n, translate } from '../movies/movie-format';
import LanguageSwitcher from '../shell/LanguageSwitcher.vue';
import {
    AUTH_FEATURE_SERVICE,
    AUTH_NOTIFICATION,
    AUTH_PROFILE_DATA_SOURCE
} from './auth.contract';

const props = defineProps<{
    onOpenProfile: () => void;
    onReportIssue: () => void;
    onShowLogin: () => void;
    onLanguageChanged?: () => void;
}>();

const auth = inject(AUTH_FEATURE_SERVICE);
const profiles = inject(AUTH_PROFILE_DATA_SOURCE);
const notify = inject(AUTH_NOTIFICATION, (message: string) => console.log(message));
if (!auth || !profiles) throw new Error('Auth menu dependencies not provided');

const session = useSessionStore();
const open = ref(false);
const loading = ref(false);
const displayName = ref('Utente');
const avatar = ref(defaultAvatarUrl);
const languageVersion = ref(0);
let request = 0;

function t(key: string, fallback: string): string {
    void languageVersion.value;
    return translate(key, fallback);
}

async function synchronize(): Promise<void> {
    const currentRequest = ++request;
    const user = auth.getCurrentUser();
    if (!user || !session.authenticated) {
        reset();
        return;
    }
    displayName.value = String(user.user_metadata?.display_name ?? user.email?.split('@')[0] ?? 'Utente');
    avatar.value = defaultAvatarUrl;
    try {
        const profile = await profiles.get();
        if (currentRequest !== request) return;
        displayName.value = profile.display_name || displayName.value;
        avatar.value = profile.avatar_data || profile.avatar_url || defaultAvatarUrl;
    } catch (error) {
        if (currentRequest === request) console.error('Profile menu load failed:', error);
    }
}

function reset(): void {
    request += 1;
    open.value = false;
    displayName.value = 'Utente';
    avatar.value = defaultAvatarUrl;
}

function toggle(event: MouseEvent): void {
    event.stopPropagation();
    open.value = !open.value;
}

function close(): void {
    open.value = false;
}

function closeOnNavigation(event: MouseEvent): void {
    if (event.target instanceof Element && event.target.closest('#shell-sidebar-vue-root a, #shell-sidebar-vue-root button')) close();
}

function dismiss(event: KeyboardEvent): void {
    if (!open.value) return;
    event.stopPropagation();
    close();
    const triggers = [
        (event.currentTarget as HTMLElement).querySelector('button'),
        document.querySelector<HTMLElement>('[data-user-menu-trigger]')
    ];
    // Su telefono il menu si apre da "Altro": il fuoco torna al comando visibile.
    (triggers.find(trigger => trigger?.offsetParent) ?? triggers[0])?.focus();
}

function openProfile(): void {
    close();
    props.onOpenProfile();
}

function reportIssue(): void {
    close();
    props.onReportIssue();
}

async function logout(): Promise<void> {
    close();
    loading.value = true;
    try {
        await auth.logout();
    } catch (error) {
        console.error('Logout failed:', error);
        notify(t('auth.errors.logoutFailed', 'Errore durante la disconnessione'), 'error');
    } finally {
        loading.value = false;
    }
}

function onLanguageChange(): void {
    languageVersion.value += 1;
}

watch(open, value => document.dispatchEvent(new CustomEvent('userMenuToggle', { detail: value })));

onMounted(() => {
    document.addEventListener('click', close);
    legacyI18n()?.addListener?.(onLanguageChange);
});
onBeforeUnmount(() => {
    document.removeEventListener('click', close);
    legacyI18n()?.removeListener?.(onLanguageChange);
});

defineExpose({ synchronize, reset });
</script>

<template>
    <div v-show="session.authenticated" id="user-dropdown" class="user-dropdown" @keydown.esc="dismiss">
        <button
            id="user-menu-btn"
            class="user-menu-btn"
            type="button"
            aria-haspopup="menu"
            :aria-expanded="String(open)"
            aria-controls="user-menu-content"
            @click="toggle"
        >
            <img id="header-user-avatar" :src="avatar" alt="Avatar" class="header-avatar">
            <span id="user-name" class="user-name">{{ displayName }}</span>
            <i class="fas fa-chevron-down"></i>
        </button>
        <div id="user-menu-content" class="user-menu-content" :class="{ active: open }" role="menu" @click.stop="closeOnNavigation">
            <slot name="navigation"><div id="shell-sidebar-vue-root"></div></slot>
            <a id="user-profile" href="#" class="user-menu-item" role="menuitem" @click.prevent="openProfile">
                <i class="fas fa-user" aria-hidden="true"></i><span>{{ t('auth.profile', 'Profilo') }}</span>
            </a>
            <div class="user-menu-divider"></div>
            <button id="bug-report-btn" class="user-menu-item" type="button" role="menuitem" @click="reportIssue">
                <i class="fas fa-bug" aria-hidden="true"></i><span>{{ t('buttons.reportIssue', 'Segnala bug o feedback') }}</span>
            </button>
            <div class="user-menu-divider"></div>
            <LanguageSwitcher :on-language-changed="onLanguageChanged" />
            <div class="user-menu-divider"></div>
            <a id="user-logout" href="#" class="user-menu-item" role="menuitem" @click.prevent="logout">
                <i :class="loading ? 'fas fa-spinner fa-spin' : 'fas fa-sign-out-alt'"></i>
                <span>{{ t('auth.signOut', 'Esci') }}</span>
            </a>
        </div>
    </div>
    <button v-if="!session.authenticated" id="login-btn" class="login-btn" type="button" @click="onShowLogin">
        <i class="fas fa-user"></i><span>{{ t('auth.login', 'Accedi') }}</span>
    </button>
</template>
