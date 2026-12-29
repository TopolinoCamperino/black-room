<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { legacyI18n, translate } from '../movies/movie-format';
import type { AppPage, NavigationTarget } from './shell.contract';

const props = withDefaults(defineProps<{
    onNavigate: (page: AppPage) => void;
    onOpenCineClub: () => void;
    onOpenMore?: () => void;
    /** `bar`: barra principale, in alto su PC e in basso su telefono. `menu`: voci nel menu del profilo. */
    variant?: 'bar' | 'menu';
}>(), { variant: 'menu', onOpenMore: undefined });

const activePage = ref<NavigationTarget>('home');
const languageVersion = ref(0);
const moreOpen = ref(false);
const items: Array<{ page: NavigationTarget; icon: string; key: string; fallback: string; secondary?: boolean }> = [
    { page: 'home', icon: 'fa-clapperboard', key: 'navigation.home', fallback: 'Film' },
    { page: 'watchlist', icon: 'fa-bookmark', key: 'navigation.watchlist', fallback: 'Da Vedere' },
    { page: 'watched', icon: 'fa-eye', key: 'navigation.watched', fallback: 'Visti' },
    { page: 'cineclub', icon: 'fa-film', key: 'navigation.cineClub', fallback: 'CineClub' },
    { page: 'stats', icon: 'fa-chart-column', key: 'navigation.stats', fallback: 'Statistiche', secondary: true },
    { page: 'friendlist', icon: 'fa-user-group', key: 'navigation.friends', fallback: 'Amici', secondary: true }
];

function t(key: string, fallback: string): string {
    void languageVersion.value;
    return translate(key, fallback);
}

function navigate(page: NavigationTarget): void {
    if (page === 'cineclub') props.onOpenCineClub();
    else props.onNavigate(page);
}

function setActive(page: NavigationTarget): void {
    activePage.value = page;
}

function onLanguageChange(): void {
    languageVersion.value += 1;
}

function onMenuToggle(event: Event): void {
    moreOpen.value = Boolean((event as CustomEvent<boolean>).detail);
}

onMounted(() => {
    legacyI18n()?.addListener?.(onLanguageChange);
    document.addEventListener('userMenuToggle', onMenuToggle);
});
onBeforeUnmount(() => {
    legacyI18n()?.removeListener?.(onLanguageChange);
    document.removeEventListener('userMenuToggle', onMenuToggle);
});
defineExpose({ setActive });
</script>

<template>
    <nav :class="variant === 'bar' ? 'shell-nav' : 'nav-menu'" :aria-label="t('navigation.label', 'Navigazione film')">
        <a
            v-for="item in items"
            :key="item.page"
            href="#"
            :class="[variant === 'bar' ? 'shell-nav-item' : 'nav-item user-menu-item', {
                active: activePage === item.page,
                'cineclub-btn': item.page === 'cineclub',
                'nav-secondary': item.secondary
            }]"
            :role="variant === 'menu' ? 'menuitem' : undefined"
            :data-page="item.page"
            :aria-current="activePage === item.page ? 'page' : undefined"
            @click.prevent="navigate(item.page)"
        >
            <i class="fas" :class="item.icon" aria-hidden="true"></i>
            <span>{{ t(item.key, item.fallback) }}</span>
        </a>
        <button v-if="variant === 'bar'" class="shell-nav-item shell-nav-more" type="button" data-user-menu-trigger
            :class="{ active: moreOpen || ['stats', 'friendlist', 'profile'].includes(activePage) }"
            aria-haspopup="menu" aria-controls="user-menu-content" :aria-expanded="moreOpen" @click.stop="onOpenMore?.()">
            <i class="fas fa-user" aria-hidden="true"></i><span>{{ t('navigation.more', 'Altro') }}</span>
        </button>
    </nav>
</template>
