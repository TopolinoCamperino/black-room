<script setup lang="ts">
import '../../../styles/redesign/expandable-search.css';
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { legacyI18n, thumbnailUrl, translate } from '../movies/movie-format';
import { SHELL_DATA_SOURCE, type ShellSearchResult } from './shell.contract';

const props = defineProps<{
    onOpenMovie: (movieId: number) => void;
    onOpenPerson: (personId: number) => void;
}>();
const source = inject(SHELL_DATA_SOURCE);
if (!source) throw new Error('Shell data source not provided');

const query = ref('');
const results = ref<ShellSearchResult[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);
const open = ref(false);
const opened = ref(false);
// Sui monitor larghi il campo resta sempre visibile.
const wideScreen = typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 1400px)') : null;
const pinned = ref(wideScreen?.matches ?? false);
const expanded = computed(() => pinned.value || opened.value);
const searchInput = ref<HTMLInputElement | null>(null);
const searchToggle = ref<HTMLButtonElement | null>(null);
const selectedIndex = ref(-1);
const languageVersion = ref(0);
const i18n = legacyI18n();
let debounceTimer: number | null = null;
let request = 0;
let searchController: AbortController | null = null;

function t(key: string, fallback: string): string {
    void languageVersion.value;
    return translate(key, fallback);
}

function onLanguageChange(): void {
    languageVersion.value += 1;
}

const searchLabel = computed(() => t('search.placeholder', 'Cerca film, attori, registi...'));

function resultId(result: ShellSearchResult, index: number): string {
    return `global-search-option-${result.type || 'movie'}-${result.personId || result.id || result.movieId}-${index}`;
}

const activeDescendant = computed(() => {
    const result = results.value[selectedIndex.value];
    return result ? resultId(result, selectedIndex.value) : undefined;
});

const status = computed(() => {
    if (loading.value) return t('search.searching', 'Ricerca in corso...');
    if (error.value) return t('search.error', 'Errore nella ricerca. Riprova.');
    if (query.value.trim().length === 1) return t('search.minQuery', 'Inserisci almeno 2 caratteri per cercare');
    if (query.value.trim().length >= 2 && results.value.length === 0) {
        return t('search.noResults', 'Nessun risultato trovato');
    }
    return null;
});

function scheduleSearch(): void {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    request += 1;
    searchController?.abort();
    searchController = null;
    loading.value = false;
    const value = query.value.trim();
    selectedIndex.value = -1;
    error.value = null;
    if (value.length === 0) {
        results.value = [];
        open.value = false;
        return;
    }
    open.value = true;
    if (value.length < 2) {
        results.value = [];
        return;
    }
    debounceTimer = window.setTimeout(() => void search(value), 300);
}

async function search(value: string): Promise<void> {
    const currentRequest = ++request;
    const controller = new AbortController();
    searchController = controller;
    loading.value = true;
    try {
        const nextResults = await source.search(value, controller.signal);
        if (currentRequest !== request || query.value.trim() !== value) return;
        results.value = nextResults;
    } catch (cause) {
        if (controller.signal.aborted || currentRequest !== request) return;
        console.error('Global search failed:', cause);
        error.value = 'search.error';
        results.value = [];
    } finally {
        if (currentRequest === request) loading.value = false;
        if (searchController === controller) searchController = null;
    }
}

function resultTitle(result: ShellSearchResult): string {
    return result.type === 'person' ? result.name || 'Persona sconosciuta' : result.title || 'Film sconosciuto';
}

function resultImage(result: ShellSearchResult): string {
    const path = result.type === 'person'
        ? result.profilePath || ''
        : result.posterPath || '';
    return thumbnailUrl(path);
}

function resultMeta(result: ShellSearchResult): string {
    if (result.type !== 'person') return String(result.year ?? t('common.notAvailable', 'N/D'));
    const knownFor = result.knownFor?.map(item => item.title).filter(Boolean).slice(0, 2).join(', ');
    return [result.department, knownFor].filter(Boolean).join(' · ') || t('common.notAvailable', 'N/D');
}

function select(result: ShellSearchResult): void {
    clear();
    closeSearch();
    if (result.type === 'person') {
        const personId = Number(result.personId ?? result.id);
        if (Number.isFinite(personId)) props.onOpenPerson(personId);
    } else {
        const movieId = Number(result.id ?? result.movieId);
        if (Number.isFinite(movieId)) props.onOpenMovie(movieId);
    }
}

function clear(): void {
    query.value = '';
    results.value = [];
    open.value = false;
    selectedIndex.value = -1;
}

function onFocus(): void {
    if (query.value.trim()) open.value = true;
}

async function expandSearch(): Promise<void> {
    opened.value = true;
    await nextTick();
    searchInput.value?.focus();
}

function closeSearch(): void {
    opened.value = false;
    open.value = false;
}

function onFocusOut(event: FocusEvent): void {
    if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) closeSearch();
}

async function onKeydown(event: KeyboardEvent): Promise<void> {
    if (event.key === 'Escape' && expanded.value) {
        event.stopPropagation();
        closeSearch();
        if (pinned.value) searchInput.value?.blur();
        else searchToggle.value?.focus();
        return;
    }
    if (!open.value) return;
    if (event.key === 'ArrowDown') {
        event.preventDefault();
        selectedIndex.value = results.value.length
            ? (selectedIndex.value + 1) % results.value.length
            : -1;
    } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        selectedIndex.value = results.value.length
            ? (selectedIndex.value <= 0 ? results.value.length - 1 : selectedIndex.value - 1)
            : -1;
    } else if (event.key === 'Enter' && selectedIndex.value >= 0) {
        event.preventDefault();
        select(results.value[selectedIndex.value]);
    } else if (event.key === 'Escape') {
        open.value = false;
        await nextTick();
        (event.currentTarget as HTMLInputElement).blur();
    }
}

function onScreenChange(event: MediaQueryListEvent): void {
    pinned.value = event.matches;
}

function onShortcut(event: KeyboardEvent): void {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (document.querySelector('.modal.show:not(#movie-modal), dialog[open]')) return;
    event.preventDefault();
    void expandSearch();
}

onMounted(() => {
    i18n?.addListener?.(onLanguageChange);
    wideScreen?.addEventListener?.('change', onScreenChange);
    document.addEventListener('keydown', onShortcut);
});
onBeforeUnmount(() => {
    wideScreen?.removeEventListener?.('change', onScreenChange);
    document.removeEventListener('keydown', onShortcut);
    i18n?.removeListener?.(onLanguageChange);
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    searchController?.abort();
    request += 1;
});
</script>

<template>
    <div class="search-container expandable-search" :class="{ 'expandable-search--open': expanded }" @focusout="onFocusOut">
        <button ref="searchToggle" class="global-search-toggle expandable-search__toggle" type="button" :aria-label="searchLabel"
            :aria-expanded="expanded" aria-controls="global-search-input" :tabindex="expanded ? -1 : 0" @click="expandSearch">
            <i :class="loading && expanded ? 'fas fa-spinner fa-spin' : 'fas fa-search'" aria-hidden="true"></i>
        </button>
        <input
            id="global-search-input"
            ref="searchInput"
            v-model="query"
            :tabindex="expanded ? 0 : -1"
            :aria-hidden="!expanded"
            type="text"
            class="search-input expandable-search__input"
            :placeholder="searchLabel"
            role="combobox"
            aria-controls="global-search-results"
            aria-autocomplete="list"
            :aria-label="searchLabel"
            :aria-activedescendant="activeDescendant"
            :aria-expanded="String(open)"
            @input="scheduleSearch"
            @focus="onFocus"
            @keydown="onKeydown"
        >
        <kbd v-if="pinned && !query" class="search-shortcut" aria-hidden="true">/</kbd>
        <div id="global-search-results" class="search-results" :class="{ show: open }" role="listbox">
            <div v-if="status" class="search-status" :class="{ error: !!error }"
                :role="error ? 'alert' : 'status'" aria-live="polite">
                <i :class="error ? 'fas fa-exclamation-triangle' : loading ? 'fas fa-spinner fa-spin' : 'fas fa-search'" aria-hidden="true"></i>
                <span>{{ status }}</span>
            </div>
            <button
                v-for="(result, index) in results"
                :id="resultId(result, index)"
                :key="`${result.type || 'movie'}-${result.personId || result.id || result.movieId}`"
                type="button"
                class="search-result-item"
                :class="{ selected: selectedIndex === index, 'person-result': result.type === 'person' }"
                :data-type="result.type || 'movie'"
                :data-movie-id="result.type === 'person' ? undefined : result.id || result.movieId"
                :data-person-id="result.type === 'person' ? result.personId || result.id : undefined"
                role="option"
                :aria-selected="selectedIndex === index"
                @mousedown.prevent="select(result)"
                @mouseenter="selectedIndex = index"
            >
                <div class="search-result-poster" :class="{ 'person-photo': result.type === 'person' }">
                    <img v-if="resultImage(result)" :src="resultImage(result)" :alt="resultTitle(result)" loading="lazy">
                    <i v-else class="fas" :class="result.type === 'person' ? 'fa-user' : 'fa-film'"></i>
                </div>
                <div class="search-result-info">
                    <div class="search-result-title">{{ resultTitle(result) }}</div>
                    <div class="search-result-meta">{{ resultMeta(result) }}</div>
                </div>
            </button>
        </div>
    </div>
</template>
