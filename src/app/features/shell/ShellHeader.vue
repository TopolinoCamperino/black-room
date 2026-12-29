<script setup lang="ts">
import { defineAsyncComponent, inject } from 'vue';
import brandLogoUrl from '../../../assets/brand/black-room-logo.png';
import GlobalSearch from './GlobalSearch.vue';
import { NOTIFICATIONS_DATA_SOURCE, type AppNotification } from '../notifications/notifications.contract';

const NotificationCenter = defineAsyncComponent(() => import('../notifications/NotificationCenter.vue'));
const notificationsSource = inject(NOTIFICATIONS_DATA_SOURCE, null);

defineProps<{
    onGoHome: () => void;
    onOpenMovie: (movieId: number) => void;
    onOpenPerson: (personId: number) => void;
    onOpenNotification?: (notification: AppNotification) => void | Promise<void>;
}>();

</script>

<template>
    <a class="shell-brand" href="#home-page" aria-label="Black Room · Home" @click.prevent="onGoHome">
        <img :src="brandLogoUrl" alt="Black Room">
    </a>
    <slot name="navigation"><div id="shell-nav-vue-root" class="shell-nav-root"></div></slot>
    <div class="header-actions">
        <GlobalSearch :on-open-movie="onOpenMovie" :on-open-person="onOpenPerson" />
        <NotificationCenter v-if="notificationsSource" :on-open="onOpenNotification" />
        <div class="user-menu"><slot name="profile"><div id="auth-menu-vue-root"></div></slot></div>
    </div>
</template>
