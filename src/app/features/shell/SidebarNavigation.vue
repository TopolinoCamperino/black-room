<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import brandLogoUrl from '../../../assets/brand/black-room-logo.png';
import FilmReelIcon from '../../components/FilmReelIcon.vue';
import { legacyI18n, translate } from '../movies/movie-format';
import type { AppPage } from './shell.contract';

const props = defineProps<{
    onNavigate: (page: AppPage) => void;
    onOpenCineClub: () => void;
    onReportIssue: () => void;
}>();

const activePage = ref<AppPage>('home');
const watchlistCount = ref(0);
const watchedCount = ref(0);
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

function countFor(page: AppPage): number {
    if (page === 'watchlist') return watchlistCount.value;
    if (page === 'watched') return watchedCount.value;
    return 0;
}

function navigate(page: AppPage): void {
    props.onNavigate(page);
}

function setActive(page: AppPage): void {
    activePage.value = page;
}

function setCounts(counts: { watchlist: number; watched: number }): void {
    watchlistCount.value = counts.watchlist;
    watchedCount.value = counts.watched;
}

function onLanguageChange(): void {
    languageVersion.value += 1;
}

onMounted(() => legacyI18n()?.addListener?.(onLanguageChange));
onBeforeUnmount(() => legacyI18n()?.removeListener?.(onLanguageChange));
defineExpose({ setActive, setCounts });
</script>

<template>
    <div class="logo brand-lockup brand-door-lockup editorial-brand">
        <img class="brand-logo brand-logo--door" :src="brandLogoUrl" alt="Black Room">
    </div>
    <nav class="nav-menu" :aria-label="t('navigation.label', 'Navigazione film')">
        <a
            v-for="item in items"
            :key="item.page"
            href="#"
            class="nav-item"
            :class="{ active: activePage === item.page }"
            :data-page="item.page"
            :aria-label="t(item.key, item.fallback)"
            :title="t(item.key, item.fallback)"
            :aria-current="activePage === item.page ? 'page' : undefined"
            @click.prevent="navigate(item.page)"
        >
            <i class="fas" :class="item.icon" aria-hidden="true"></i>
            <span>{{ t(item.key, item.fallback) }}</span>
            <span v-if="countFor(item.page) > 0" class="count-badge">{{ countFor(item.page) }}</span>
        </a>
    </nav>
    <div class="sidebar-bug-container">
        <button id="bug-report-btn" class="bug-report-mini-btn" type="button"
            :title="t('buttons.reportIssue', 'Segnala bug o feedback')"
            :aria-label="t('buttons.reportIssue', 'Segnala bug o feedback')" @click="onReportIssue">
            <i class="fas fa-envelope" aria-hidden="true"></i>
        </button>
    </div>
    <div class="sidebar-footer">
        <button class="cineclub-btn" type="button" :aria-label="t('navigation.cineClub', 'CineClub')" @click="onOpenCineClub">
            <FilmReelIcon /><span>CineClub</span>
        </button>
    </div>
</template>
