<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import CollectionSearch from '../../components/CollectionSearch.vue';
import CollectionSort from '../../components/CollectionSort.vue';
import RandomMovieButton from '../../components/RandomMovieButton.vue';
import { onCollectionKeydown } from '../../components/collection-keyboard';
import MovieCard from '../movies/MovieCard.vue';
import type { MovieSummary, MovieDetailModel } from '../movies/movie.contract';
import { genreName, legacyI18n, MOVIE_POSTER_PLACEHOLDER, posterUrl, tmdbImageUrl, translate } from '../movies/movie-format';
import { CINECLUB_MOVIE_LOADER, CINECLUB_MOVIE_LOCALIZER } from './cineclub.contract';
import { useLocalizedMovies } from '../movies/use-localized-movies';
import { normalizeCineClubSearch } from './cineclub-format';
import { useCineClubI18n } from './use-cineclub-i18n';

const props = defineProps<{
    films: MovieSummary[]; title: string; prefix: string; searchId: string; listType: 'watchlist' | 'watched';
    loading: boolean; error: string | null; searchQuery: string; view: 'grid' | 'list'; sort: string;
    sortOptions: { value: string; label: string }[]; emptyText: string; random?: boolean;
}>();
const emit = defineEmits<{
    'update:searchQuery': [value: string]; 'update:view': [value: 'grid' | 'list']; 'update:sort': [value: string];
    open: [tmdbId: number]; random: [origin?: DOMRectReadOnly]; retry: []; filteredIds: [ids: number[]];
}>();
const t = useCineClubI18n();
const loadMovie = inject(CINECLUB_MOVIE_LOADER, null);
const localizeMovies = inject(CINECLUB_MOVIE_LOCALIZER, undefined);
const metadata = ref<Record<string, MovieDetailModel>>({});
const language = ref(legacyI18n()?.getCurrentLanguage?.() || 'it');
const selectedId = ref<number | null>(null);
const inspector = ref<HTMLElement | null>(null);
const limit = ref(60);
const pending = new Set<string>();
let disposed = false;
const query = computed({ get: () => props.searchQuery, set: value => emit('update:searchQuery', value) });
const sorting = computed({ get: () => props.sort, set: value => emit('update:sort', value) });
const needle = computed(() => normalizeCineClubSearch(query.value));
const localized = useLocalizedMovies(
    () => needle.value ? props.films : [],
    () => language.value,
    () => localizeMovies
);
const localizedById = computed(() => new Map(localized.value.map(film => [film.id, film])));
const filtered = computed(() => {
    return props.films.flatMap(film => {
        const translation = localizedById.value.get(film.id);
        const movie = { ...film, ...translation, ...metadata.value[`${language.value}:${film.id}`], id: film.id, watchDate: film.watchDate };
        const searchable = [movie.title, movie.director, genres(movie), year(movie)].join(' ');
        const matches = !needle.value || [film.title, translation?.title, searchable]
            .some(value => value && normalizeCineClubSearch(value).includes(needle.value));
        return matches ? [movie] : [];
    });
});
const visible = computed(() => filtered.value.slice(0, limit.value));
const selected = computed(() => visible.value.find(film => Number(film.id) === selectedId.value) ?? visible.value[0] ?? null);
const count = computed(() => filtered.value.length === props.films.length
    ? t('filmCount', '{count} film', { count: props.films.length })
    : translate('counts.filmsFiltered', `${filtered.value.length} di ${props.films.length} film`, { visible: filtered.value.length, total: props.films.length }));
const isSelected = (movie: MovieSummary) => Number(selected.value?.id) === Number(movie.id);
function genres(movie: MovieSummary): string { return movie.genres?.map(genreName).filter(Boolean).join(', ') ?? ''; }
function year(movie: MovieSummary): string | number | null { return movie.year || movie.releaseDate?.slice(0, 4) || null; }
function runtime(movie: MovieSummary): string | null { return movie.runtime ? `${movie.runtime} min` : null; }
function placeholder(event: Event): void {
    const image = event.currentTarget as HTMLImageElement;
    if (image.src !== MOVIE_POSTER_PLACEHOLDER) image.src = MOVIE_POSTER_PLACEHOLDER;
}
function open(movie: MovieSummary): void {
    selectedId.value = Number(movie.id);
    if (props.view === 'grid' || window.matchMedia?.('(max-width: 1180px)').matches) emit('open', Number(movie.id));
}
function openSelected(): void { if (selected.value) emit('open', Number(selected.value.id)); }
function languageChanged(): void { language.value = legacyI18n()?.getCurrentLanguage?.() || 'it'; }
watch(() => `${language.value}:${visible.value.map(film => film.id).join(',')}`, async () => {
    if (!loadMovie) return;
    const currentLanguage = language.value;
    // Localize only visible entries; keep group votes and watch dates outside metadata.
    await Promise.allSettled(visible.value.map(async movie => {
        const key = `${currentLanguage}:${movie.id}`;
        if (metadata.value[key] || pending.has(key)) return;
        pending.add(key);
        try {
            const details = await loadMovie(Number(movie.id));
            if (!disposed && language.value === currentLanguage) metadata.value[key] = details;
        } finally { pending.delete(key); }
    }));
}, { immediate: true });
watch(() => `${query.value}:${props.sort}:${props.films.map(film => film.id).join(',')}`, () => { limit.value = 60; });
watch(() => filtered.value.map(film => film.id).join(','), () => emit('filteredIds', filtered.value.map(film => Number(film.id))), { immediate: true });
watch(() => selected.value?.id, () => { if (inspector.value) inspector.value.scrollTop = 0; }, { flush: 'post' });
onMounted(() => legacyI18n()?.addListener?.(languageChanged));
onBeforeUnmount(() => { disposed = true; legacyI18n()?.removeListener?.(languageChanged); });
</script>

<template>
    <div class="personal-movie-list-page cineclub-collection-page" :data-list-type="listType">
        <div class="page-header collection-page-header collection-page-header--compact">
            <div class="collection-heading"><h2>{{ title }}</h2><p class="collection-description" aria-live="polite">{{ count }}</p></div>
            <div class="page-controls collection-toolbar">
                <CollectionSearch v-model="query" :input-id="searchId" :label="t('searchFilmsPlaceholder', 'Cerca film...')"
                    :clear-label="t('clearSearch', 'Cancella ricerca')" />
                <RandomMovieButton v-if="random" id="cineclub-da-vedere-random" class="random-watchlist-btn"
                    :disabled="loading || films.length < 2" :label="t('randomFilm', 'Film casuale')" @draw="(...origin) => emit('random', ...origin)" />
                <CollectionSort :id="`${prefix}-sort`" v-model="sorting"
                    :label="translate('redesign.collection.sortLabel', 'Ordina:')" :options="sortOptions" />
                <div class="view-controls"><div class="view-toggle" role="group" :aria-label="t('viewToggle', 'Visualizzazione')">
                    <button v-for="mode in (['grid', 'list'] as const)" :key="mode" class="view-btn" :class="{ active: view === mode }"
                        :data-view="mode" type="button" :aria-pressed="view === mode"
                        :title="mode === 'list' ? translate('view.list', 'Visualizzazione a elenco') : translate('view.grid', 'Visualizzazione a griglia')"
                        :aria-label="mode === 'list' ? translate('view.list', 'Visualizzazione a elenco') : translate('view.grid', 'Visualizzazione a griglia')"
                        @click="emit('update:view', mode)"><i :class="mode === 'list' ? 'fas fa-list' : 'fas fa-th'" aria-hidden="true"></i></button>
                </div></div>
            </div>
        </div>
        <div v-if="error && films.length" class="form-error" role="alert"><p>{{ error }}</p><button type="button" class="account-btn" @click="emit('retry')">{{ t('retry', 'Riprova') }}</button></div>
        <div class="collection-body" :class="view === 'list' && selected && !loading ? 'collection-body--list' : 'collection-body--grid'">
            <div class="collection-main" :tabindex="view === 'list' ? 0 : undefined" role="region" :aria-label="title"
                @keydown="view === 'list' && onCollectionKeydown($event, openSelected)">
                <div :class="view === 'list' ? 'movie-list' : 'movie-grid'">
                    <div v-if="loading" class="collection-loading" role="status"><span class="collection-loading-label">{{ t('loading', 'Caricamento...') }}</span><div v-for="index in 4" :key="index" class="collection-skeleton" aria-hidden="true"><span class="collection-skeleton-poster"></span><span class="collection-skeleton-copy"></span></div></div>
                    <div v-else-if="error && !films.length" class="empty-state collection-empty" role="alert"><i class="fas fa-exclamation-triangle" aria-hidden="true"></i><h3>{{ error }}</h3><button type="button" class="account-btn" @click="emit('retry')">{{ t('retry', 'Riprova') }}</button></div>
                    <div v-else-if="!filtered.length" class="empty-state collection-empty"><i :class="query.trim() ? 'fas fa-search' : 'fas fa-film'" aria-hidden="true"></i><h3>{{ query.trim() ? t('noSearchResults', 'Nessun film trovato per “{query}”.', { query: query.trim() }) : emptyText }}</h3><button v-if="query.trim()" class="account-btn" type="button" @click="query = ''">{{ t('clearSearch', 'Cancella ricerca') }}</button></div>
                    <template v-else>
                        <table v-if="view === 'list'" class="collection-table" :aria-label="title">
                            <colgroup><col class="collection-film-column"><col class="collection-year-column"><col class="collection-runtime-column"></colgroup>
                            <thead><tr><th scope="col">{{ translate('redesign.collection.columnFilm', 'Film') }}</th><th scope="col">{{ translate('redesign.collection.columnYear', 'Anno') }}</th><th scope="col">{{ translate('redesign.collection.columnRuntime', 'Durata') }}</th></tr></thead>
                            <tbody><tr v-for="movie in visible" :key="movie.id" class="movie-list-item collection-row" :class="{ selected: isSelected(movie) }" :data-movie-id="movie.id" :aria-selected="isSelected(movie)" @click="open(movie)" @dblclick="openSelected">
                                <td class="collection-film-cell"><div class="collection-film"><div class="movie-list-poster"><img :src="posterUrl(movie.posterPath)" :alt="movie.title" loading="lazy" decoding="async" @error="placeholder"></div><div class="movie-list-info">
                                    <button class="movie-list-title movie-list-title-button" type="button" :title="movie.title" :aria-pressed="isSelected(movie)" @click.stop="open(movie)">{{ movie.title }}</button>
                                    <slot name="row-meta" :movie="movie"></slot>
                                    <slot name="row-actions" :movie="movie"></slot>
                                    <p v-if="movie.director" class="collection-row-director">{{ movie.director }}</p><p v-if="genres(movie)" class="collection-row-genres">{{ genres(movie) }}</p><p class="collection-row-mobile-meta"><span v-if="year(movie)">{{ year(movie) }}</span><span v-if="runtime(movie)">{{ runtime(movie) }}</span></p>
                                </div></div></td><td class="collection-row-year">{{ year(movie) ?? translate('common.notAvailable', 'N/A') }}</td><td class="collection-row-runtime">{{ runtime(movie) ?? translate('common.notAvailable', 'N/A') }}</td>
                            </tr></tbody>
                        </table>
                        <template v-else><MovieCard v-for="(movie, index) in visible" :key="movie.id" :movie="movie" :index="index" view-mode="grid" :show-remove-button="true" :current-list-type="listType" :interactive="true" @open="open">
                            <template #rating><slot name="grid-rating" :movie="movie"></slot></template><template #poster-actions><slot name="grid-poster-actions" :movie="movie"></slot></template><template #actions><slot name="grid-actions" :movie="movie"></slot></template>
                        </MovieCard></template>
                        <button v-if="filtered.length > visible.length" class="account-btn collection-load-more" type="button" @click="limit += 60">{{ translate('person.showMoreCount', 'Mostra altri ' + Math.min(60, filtered.length - visible.length), { count: Math.min(60, filtered.length - visible.length) }) }}</button>
                    </template>
                </div>
                <div v-if="!loading && films.length" class="collection-footer"><span>{{ translate('redesign.collection.shownCount', `${visible.length} di ${filtered.length} film`, { visible: visible.length, total: filtered.length }) }}</span><slot name="exports"></slot></div>
            </div>
            <aside v-if="view === 'list' && selected && !loading" ref="inspector" class="collection-inspector" tabindex="0" :data-inspector-movie-id="selected.id" :aria-label="translate('redesign.collection.inspectorLabel', 'Dettagli film selezionato')">
                <div class="collection-inspector-image" :class="{ 'collection-inspector-image--poster': !selected.backdropPath }"><img :src="selected.backdropPath ? tmdbImageUrl(selected.backdropPath, 'w780') : posterUrl(selected.posterPath)" :alt="selected.title" decoding="async" @error="placeholder"></div>
                <div class="collection-inspector-body"><h3 class="collection-inspector-title">{{ selected.title }}</h3><p v-if="selected.director" class="collection-inspector-director">{{ translate('redesign.collection.directedBy', 'Di ' + selected.director, { director: selected.director }) }}</p>
                    <div class="collection-inspector-meta"><span v-if="year(selected)" class="collection-inspector-year">{{ year(selected) }}</span><span v-if="runtime(selected)" class="collection-inspector-runtime">{{ runtime(selected) }}</span><span v-if="genres(selected)" class="collection-inspector-genres">{{ genres(selected) }}</span></div>
                    <div class="collection-inspector-ratings"><slot name="rating" :movie="selected"></slot><div v-if="selected.rating !== null && selected.rating !== undefined" class="collection-inspector-rating"><span>{{ translate('redesign.detail.tmdbRating', 'Valutazione TMDb') }}</span><strong>{{ Number(selected.rating).toFixed(1) }}/10</strong></div></div>
                    <p class="collection-inspector-overview">{{ selected.overview || translate('modal.noDescription', 'Nessuna descrizione disponibile.') }}</p>
                    <div class="collection-inspector-actions"><slot name="actions" :movie="selected"></slot><div class="collection-inspector-quiet-actions"><button class="collection-inspector-action" type="button" @click="emit('open', Number(selected.id))"><i class="fas fa-up-right-from-square" aria-hidden="true"></i><span>{{ translate('redesign.collection.details', 'Dettagli completi') }}</span></button></div></div>
                </div>
            </aside>
        </div>
    </div>
</template>
