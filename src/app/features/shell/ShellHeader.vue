<script setup lang="ts">
import { defineAsyncComponent, inject, onBeforeUnmount, onMounted, ref } from 'vue';
import brandLogoUrl from '../../../assets/brand/black-room-logo.png';
import italyFlagUrl from '../../../assets/icons/italy.png';
import ukFlagUrl from '../../../assets/icons/united-kingdom.png';
import { legacyI18n } from '../movies/movie-format';
import GlobalSearch from './GlobalSearch.vue';
import { NOTIFICATIONS_DATA_SOURCE, type AppNotification } from '../notifications/notifications.contract';

const NotificationCenter = defineAsyncComponent(() => import('../notifications/NotificationCenter.vue'));
const notificationsSource = inject(NOTIFICATIONS_DATA_SOURCE, null);

defineProps<{
    onGoHome: () => void;
    onOpenMovie: (movieId: number) => void;
    onOpenPerson: (personId: number) => void;
    onLanguageChanged: () => void;
    onOpenNotification?: (notification: AppNotification) => void | Promise<void>;
}>();

const currentLanguage = ref('it');

function synchronizeLanguage(language?: string): void {
    currentLanguage.value = language || legacyI18n()?.getCurrentLanguage?.() || 'it';
}

function setLanguage(language: 'it' | 'en'): void {
    legacyI18n()?.setLanguage?.(language);
    synchronizeLanguage(language);
}

onMounted(() => {
    synchronizeLanguage();
    legacyI18n()?.addListener?.(synchronizeLanguage);
});
onBeforeUnmount(() => legacyI18n()?.removeListener?.(synchronizeLanguage));
</script>

<template>
    <a class="shell-brand" href="#home-page" aria-label="Black Room · Home" @click.prevent="onGoHome">
        <img :src="brandLogoUrl" alt="Black Room">
    </a>
    <div class="header-actions">
        <GlobalSearch :on-open-movie="onOpenMovie" :on-open-person="onOpenPerson" />
        <div class="language-switcher">
            <button class="language-btn" type="button" :class="{ active: currentLanguage === 'it' }" data-lang="it" title="Italiano" aria-label="Italiano" @click="setLanguage('it'); onLanguageChanged()"><img :src="italyFlagUrl" alt="" class="flag-icon"></button>
            <button class="language-btn" type="button" :class="{ active: currentLanguage === 'en' }" data-lang="en" title="English" aria-label="English" @click="setLanguage('en'); onLanguageChanged()"><img :src="ukFlagUrl" alt="" class="flag-icon"></button>
        </div>
        <NotificationCenter v-if="notificationsSource" :on-open="onOpenNotification" />
        <div class="user-menu"><slot name="profile"><div id="auth-menu-vue-root"></div></slot></div>
    </div>
</template>
