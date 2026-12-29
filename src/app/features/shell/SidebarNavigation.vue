<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { legacyI18n, translate } from '../movies/movie-format';
import type { AppPage } from './shell.contract';

const props = defineProps<{
    onNavigate: (page: AppPage) => void;
    onOpenCineClub: () => void;
}>();

const activePage = ref<AppPage>('home');
const languageVersion = ref(0);
const items: Array<{ page: AppPage; icon: string; key: string; fallback: string }> = [
    { page: 'home', icon: 'fa-clapperboard', key: 'navigation.home', fallback: 'Film' },
    { page: 'watchlist', icon: 'fa-bookmark', key: 'navigation.watchlist', fallback: 'Da Vedere' },
    { page: 'watched', icon: 'fa-eye', key: 'navigation.watched', fallback: 'Visti' },
    { page: 'stats', icon: 'fa-chart-line', key: 'navigation.stats', fallback: 'Statistiche' },
    { page: 'friendlist', icon: 'fa-user-group', key: 'navigation.friends', fallback: 'Amici' }
];

function t(key: string, fallback: string): string {
    void languageVersion.value;
    return translate(key, fallback);
}

function navigate(page: AppPage): void {
    props.onNavigate(page);
}

function setActive(page: AppPage): void {
    activePage.value = page;
}

function onLanguageChange(): void {
    languageVersion.value += 1;
}

onMounted(() => legacyI18n()?.addListener?.(onLanguageChange));
onBeforeUnmount(() => legacyI18n()?.removeListener?.(onLanguageChange));
defineExpose({ setActive });
</script>

<template>
    <nav class="nav-menu" :aria-label="t('navigation.label', 'Navigazione film')">
        <a
            v-for="item in items"
            :key="item.page"
            href="#"
            class="nav-item user-menu-item"
            role="menuitem"
            :class="{ active: activePage === item.page }"
            :data-page="item.page"
            :aria-label="t(item.key, item.fallback)"
            :title="t(item.key, item.fallback)"
            :aria-current="activePage === item.page ? 'page' : undefined"
            @click.prevent="navigate(item.page)"
        >
            <i class="fas" :class="item.icon" aria-hidden="true"></i>
            <span>{{ t(item.key, item.fallback) }}</span>
        </a>
        <button class="cineclub-btn nav-item user-menu-item" type="button" role="menuitem" :aria-label="t('navigation.cineClub', 'CineClub')" @click="onOpenCineClub">
            <i class="fas fa-film" aria-hidden="true"></i><span>CineClub</span>
        </button>
    </nav>
</template>
