<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useSessionStore } from '../../stores/session';
import CollectionSearch from '../../components/CollectionSearch.vue';
import CollectionSort from '../../components/CollectionSort.vue';
import RandomMovieButton from '../../components/RandomMovieButton.vue';
import { onCollectionKeydown } from '../../components/collection-keyboard';
import type { RandomTicketReplay } from '../../components/random-ticket';
import MovieCard from '../movies/MovieCard.vue';
import {
    genreName,
    legacyI18n,
    MOVIE_POSTER_PLACEHOLDER,
    posterUrl,
    tmdbImageUrl,
    translate
} from '../movies/movie-format';
import type { MovieCardAction, MovieSummary } from '../movies/movie.contract';
import {
    PERSONAL_MOVIE_LISTS_DATA_SOURCE,
    type MovieListViewMode,
    type PersonalMovieListActionHandler,
    type PersonalMovieListMetadata,
    type PersonalMovieListType
} from './personal-lists.contract';

type MovieListSortMode = 'added' | 'title' | 'year' | 'rating';

const props = defineProps<{
    listType: PersonalMovieListType;
    onOpenMovie: (movie: MovieSummary) => void;
    onAction: PersonalMovieListActionHandler;
    onRandomMovie?: (movie: MovieSummary, origin?: DOMRectReadOnly, replay?: RandomTicketReplay) => void;
}>();

const source = inject(PERSONAL_MOVIE_LISTS_DATA_SOURCE);
if (!source) throw new Error('Personal movie lists data source not provided');

const session = useSessionStore();
const movies = ref<MovieSummary[]>([]);
const query = ref('');
const collectionSearch = ref<InstanceType<typeof CollectionSearch> | null>(null);
const missingWatchDatesOnly = ref(false);
const loading = ref(false);
const error = ref<string | null>(null);
const removingMovieId = ref<string | null>(null);
const pendingInspectorAction = ref<MovieCardAction | null>(null);
const pendingMovieId = ref<string | null>(null);
const languageVersion = ref(0);
const localizedMetadata = shallowRef(new Map<string, PersonalMovieListMetadata>());
const inspectorElement = ref<HTMLElement | null>(null);
let localizationRequest = 0;
let loadRequest = 0;
const COLLECTION_PAGE_SIZE = 60;
const visibleLimit = ref(COLLECTION_PAGE_SIZE);
const loadMoreSentinel = ref<HTMLElement | null>(null);
let collectionObserver: IntersectionObserver | null = null;

const storageKey = computed(() => `movietracker_${props.listType}_view`);
const storedView = localStorage.getItem(storageKey.value);
const viewMode = ref<MovieListViewMode>(storedView === 'list' ? 'list' : 'grid');
const sortMode = ref<MovieListSortMode>('added');
const sortOptions = computed<{ value: MovieListSortMode; label: string }[]>(() => {
    void languageVersion.value;
    return [
        { value: 'added', label: translate('redesign.collection.sortAdded', 'Data aggiunta') },
        { value: 'title', label: translate('redesign.collection.sortTitle', 'Titolo (A-Z)') },
        { value: 'year', label: translate('redesign.collection.sortYear', 'Anno (più recente)') },
        { value: 'rating', label: translate('redesign.collection.sortRating', 'Voto TMDb (più alto)') }
    ];
});
const inspectorProposed = computed(() =>
    window.cineclubMembership?.proposedTmdbIds?.has(Number(selectedMovie.value?.id)) === true);
const selectedMovieId = ref<string | null>(null);
const currentLanguage = computed(() => {
    void languageVersion.value;
    return legacyI18n()?.getCurrentLanguage?.() === 'en' ? 'en' : 'it';
});
const displayMovies = computed(() => movies.value.map(movie => {
    const metadata = localizedMetadata.value.get(`${currentLanguage.value}:${movie.id}`)
        ?? localizedMetadata.value.get(`${currentLanguage.value === 'en' ? 'it' : 'en'}:${movie.id}`);
    return metadata ? { ...movie, ...metadata } : movie;
}));

const pageTitle = computed(() => {
    void languageVersion.value;
    return props.listType === 'watchlist'
        ? translate('pages.watchlist.title', 'Da Vedere')
        : translate('pages.watched.title', 'Film Visti');
});
const searchPlaceholder = computed(() => {
    void languageVersion.value;
    return props.listType === 'watchlist'
        ? translate('search.watchlistPlaceholder', 'Cerca nella tua lista...')
        : translate('search.watchedPlaceholder', 'Cerca nei film visti...');
});
const normalizedQuery = computed(() => query.value.trim().toLocaleLowerCase());
const filteredMovies = computed(() => {
    const candidates = missingWatchDatesOnly.value
        ? displayMovies.value.filter(movie => !movie.watchDate?.trim())
        : displayMovies.value;
    if (!normalizedQuery.value) return candidates;
    return candidates.filter(movie => {
        const searchable = [movie.title, movie.director, movieGenres(movie), movie.year, movie.releaseDate]
            .filter(value => value !== null && value !== undefined)
            .join(' ')
            .toLocaleLowerCase();
        return searchable.includes(normalizedQuery.value);
    });
});

function parseNumericValue(value: number | string | null | undefined): number | null {
    if (value === null || value === undefined || value === '') return null;
    const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value));
    return Number.isFinite(parsed) ? parsed : null;
}

function movieYearValue(movie: MovieSummary): number | null {
    const explicit = parseNumericValue(movie.year);
    if (explicit !== null) return explicit;
    const digits = movie.releaseDate?.slice(0, 4) ?? '';
    const parsed = Number.parseInt(digits, 10);
    return Number.isFinite(parsed) ? parsed : null;
}

function compareKnownNumbersDesc(a: number | null, b: number | null): number {
    if (a === null && b === null) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return b - a;
}

const sortedMovies = computed(() => {
    const list = filteredMovies.value;
    if (sortMode.value === 'added') return list;
    const sorted = [...list];
    if (sortMode.value === 'title') {
        sorted.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
    } else if (sortMode.value === 'year') {
        sorted.sort((a, b) => compareKnownNumbersDesc(movieYearValue(a), movieYearValue(b)));
    } else {
        sorted.sort((a, b) => compareKnownNumbersDesc(
            parseNumericValue(a.rating),
            parseNumericValue(b.rating)
        ));
    }
    return sorted;
});

const visibleMovies = computed(() => sortedMovies.value.slice(0, visibleLimit.value));
const remainingMovies = computed(() => Math.max(0, filteredMovies.value.length - visibleMovies.value.length));
const hasMoreMovies = computed(() => remainingMovies.value > 0);
const countText = computed(() => {
    void languageVersion.value;
    if (filteredMovies.value.length === movies.value.length) {
        return translate('redesign.collection.listCount', `${movies.value.length} film nella tua lista`, {
            count: movies.value.length
        });
    }
    return translate(
        'counts.filmsFiltered',
        `${filteredMovies.value.length} di ${movies.value.length} film`,
        { visible: filteredMovies.value.length, total: movies.value.length }
    );
});

const selectedMovie = computed<MovieSummary | null>(() => {
    if (viewMode.value !== 'list') return null;
    const list = visibleMovies.value;
    if (list.length === 0) return null;
    const current = selectedMovieId.value;
    return list.find(movie => String(movie.id) === current) ?? list[0];
});
const selectedImage = computed(() => selectedMovie.value?.backdropPath
    ? tmdbImageUrl(selectedMovie.value.backdropPath, 'w780')
    : posterUrl(selectedMovie.value?.posterPath));
const selectedDirector = computed(() => selectedMovie.value?.director?.trim() ?? '');
const selectedYear = computed(() => (selectedMovie.value ? movieYearValue(selectedMovie.value) : null));
const selectedRuntime = computed(() => {
    void languageVersion.value;
    return selectedMovie.value ? movieRuntime(selectedMovie.value) : null;
});
function formatListRating(value: number | string | null | undefined): string | null {
    void languageVersion.value;
    const parsed = parseNumericValue(value);
    return parsed === null ? null : new Intl.NumberFormat(
        legacyI18n()?.getCurrentLanguage?.() === 'en' ? 'en-US' : 'it-IT',
        { minimumFractionDigits: 1, maximumFractionDigits: 1 }
    ).format(parsed);
}
const selectedRating = computed(() => formatListRating(selectedMovie.value?.rating));
const selectedPersonalRating = computed(() => formatListRating(selectedMovie.value?.userRating));
const inspectorPrimaryAction = computed<MovieCardAction>(() =>
    props.listType === 'watchlist' ? 'move-to-watched' : 'view-rating'
);

function inspectorPrimaryLabel(): string {
    void languageVersion.value;
    return props.listType === 'watchlist'
        ? translate('redesign.collection.markWatched', 'Segna come visto')
        : translate('redesign.collection.rate', 'Valutazione');
}

function movieGenres(movie: MovieSummary): string {
    return movie.genres?.map(genreName).map(name => name.trim()).filter(Boolean).join(', ') ?? '';
}

function movieRuntime(movie: MovieSummary): string | null {
    return typeof movie.runtime === 'number' && movie.runtime > 0 ? `${movie.runtime} min` : null;
}

function isSelected(movie: MovieSummary): boolean {
    return selectedMovie.value !== null && String(selectedMovie.value.id) === String(movie.id);
}

function canProposeToCineClub(): boolean {
    return props.listType === 'watchlist' && (window.cineclubMembership?.hasClubs ?? window.cineclubMembership?.isMember) === true;
}

function inspectorOverview(movie: MovieSummary): string {
    const value = movie.overview?.trim();
    return value ? value : translate('modal.noDescription', 'Nessuna descrizione disponibile.');
}

function useInspectorPlaceholder(event: Event): void {
    const image = event.currentTarget as HTMLImageElement;
    if (image.src !== MOVIE_POSTER_PLACEHOLDER) image.src = MOVIE_POSTER_PLACEHOLDER;
}

function setView(mode: MovieListViewMode): void {
    viewMode.value = mode;
    localStorage.setItem(storageKey.value, mode);
}

function clearSearch(): void {
    query.value = '';
    collectionSearch.value?.focusInput();
}

function showMissingWatchDates(): void {
    if (props.listType !== 'watched') return;
    query.value = '';
    missingWatchDatesOnly.value = true;
}

function clearMissingWatchDatesFilter(): void {
    missingWatchDatesOnly.value = false;
}

function showMoreMovies(): void {
    visibleLimit.value = Math.min(
        filteredMovies.value.length,
        visibleLimit.value + COLLECTION_PAGE_SIZE
    );
}

function handleMovieOpen(movie: MovieSummary): void {
    if (viewMode.value === 'list') {
        selectedMovieId.value = String(movie.id);
        if (window.matchMedia?.('(max-width: 1180px)').matches) props.onOpenMovie(movie);
        return;
    }
    props.onOpenMovie(movie);
}

function openSelectedDetails(): void {
    if (selectedMovie.value) props.onOpenMovie(selectedMovie.value);
}

async function load(): Promise<void> {
    const request = ++loadRequest;
    error.value = null;
    if (!session.authenticated) {
        movies.value = [];
        loading.value = false;
        return;
    }

    loading.value = true;
    try {
        const nextMovies = await source.list(props.listType);
        if (request === loadRequest) movies.value = nextMovies;
    } catch (cause) {
        if (request !== loadRequest) return;
        console.error(`Error loading ${props.listType}:`, cause);
        error.value = translate('common.loadingError', 'Impossibile caricare i film');
        movies.value = [];
    } finally {
        if (request === loadRequest) loading.value = false;
    }
}

function reset(): void {
    loadRequest += 1;
    localizationRequest += 1;
    localizedMetadata.value = new Map();
    movies.value = [];
    query.value = '';
    collectionSearch.value?.collapse();
    missingWatchDatesOnly.value = false;
    error.value = null;
    loading.value = false;
    removingMovieId.value = null;
    pendingInspectorAction.value = null;
    pendingMovieId.value = null;
    sortMode.value = 'added';
    selectedMovieId.value = null;
}

async function handleAction(
    action: MovieCardAction,
    movie: MovieSummary,
    button: HTMLButtonElement
): Promise<void> {
    if (pendingInspectorAction.value !== null) return;
    pendingInspectorAction.value = action;
    pendingMovieId.value = String(movie.id);
    try {
        const completed = await props.onAction({
            type: props.listType,
            action,
            movie,
            button
        });
        if (action !== 'remove' || completed !== true) return;

        removingMovieId.value = String(movie.id);
        await new Promise(resolve => window.setTimeout(resolve, 260));
        movies.value = movies.value.filter(item => String(item.id) !== String(movie.id));
        removingMovieId.value = null;
    } catch (cause) {
        console.error(`Error handling ${action} on ${props.listType}:`, cause);
    } finally {
        pendingInspectorAction.value = null;
        pendingMovieId.value = null;
    }
}

async function handleInspectorAction(action: MovieCardAction, event: MouseEvent): Promise<void> {
    const movie = selectedMovie.value;
    if (movie) await handleAction(action, movie, event.currentTarget as HTMLButtonElement);
}

function showRandomMovie(...ticket: [origin?: DOMRectReadOnly, replay?: RandomTicketReplay]): void {
    if (!props.onRandomMovie || movies.value.length < 2) return;
    const index = Math.floor(Math.random() * movies.value.length);
    props.onRandomMovie(movies.value[index], ...ticket);
}

function onLanguageChange(): void {
    languageVersion.value += 1;
}

watch(
    () => `${session.userId}:${currentLanguage.value}:${visibleMovies.value.map(movie => movie.id).join(',')}`,
    async (_next, _previous, onCleanup) => {
        const request = ++localizationRequest;
        if (!source.localize || !session.authenticated) return;
        const language = currentLanguage.value;
        const missing = visibleMovies.value.filter(movie => !localizedMetadata.value.has(`${language}:${movie.id}`));
        if (missing.length === 0) return;
        let cancelled = false;
        onCleanup(() => { cancelled = true; });
        try {
            const localized = await source.localize(missing, language);
            if (cancelled || request !== localizationRequest) return;
            const requestedIds = new Set(missing.map(movie => String(movie.id)));
            const updated = new Map(localizedMetadata.value);
            for (const metadata of localized) {
                if (requestedIds.has(String(metadata.id))) updated.set(`${language}:${metadata.id}`, metadata);
            }
            localizedMetadata.value = updated;
        } catch (cause) {
            if (!cancelled && request === localizationRequest) console.warn('Movie list localization unavailable:', cause);
        }
    },
    { immediate: true, flush: 'post' }
);
watch(() => selectedMovie.value?.id, () => {
    if (inspectorElement.value) inspectorElement.value.scrollTop = 0;
}, { flush: 'post' });
watch([normalizedQuery, missingWatchDatesOnly, sortMode, movies], () => {
    visibleLimit.value = COLLECTION_PAGE_SIZE;
});
watch(loadMoreSentinel, (next, previous) => {
    if (previous) collectionObserver?.unobserve(previous);
    if (next) collectionObserver?.observe(next);
});

onMounted(() => {
    legacyI18n()?.addListener?.(onLanguageChange);
    if (typeof IntersectionObserver === 'function') {
        collectionObserver = new IntersectionObserver((entries) => {
            if (entries.some(entry => entry.isIntersecting)) showMoreMovies();
        }, { rootMargin: '600px 0px' });
        if (loadMoreSentinel.value) collectionObserver.observe(loadMoreSentinel.value);
    }
});
onBeforeUnmount(() => {
    localizationRequest += 1;
    legacyI18n()?.removeListener?.(onLanguageChange);
    collectionObserver?.disconnect();
});

defineExpose({
    load,
    reset,
    showMissingWatchDates,
    get count() {
        return movies.value.length;
    }
});
</script>

<template>
    <div class="personal-movie-list-page" :data-list-type="listType">
        <div class="page-header collection-page-header collection-page-header--compact">
            <div class="collection-heading">
                <h2>{{ pageTitle }}</h2>
                <p :id="listType + '-count'" class="collection-description" aria-live="polite">{{ countText }}</p>
            </div>

            <div class="page-controls collection-toolbar">
                <CollectionSearch ref="collectionSearch" v-model="query" :input-id="listType + '-search'" :clear-id="listType + '-clear'"
                    :label="searchPlaceholder" :clear-label="translate('buttons.clearSearch', 'Cancella ricerca')" />

                <RandomMovieButton
                    v-if="listType === 'watchlist' && onRandomMovie"
                    class="random-watchlist-btn"
                    :disabled="loading || !!error || movies.length < 2"
                    :label="translate('buttons.randomMovie', 'Film Casuale')"
                    replayable
                    @draw="showRandomMovie"
                />

                <CollectionSort :id="listType + '-sort'" v-model="sortMode"
                    :label="translate('redesign.collection.sortLabel', 'Ordina:')" :options="sortOptions" />

                <div class="view-controls">
                    <div class="view-toggle">
                        <button
                            type="button"
                            class="view-btn"
                            :class="{ active: viewMode === 'grid' }"
                            data-view="grid"
                            :aria-pressed="viewMode === 'grid'"
                            :title="translate('view.grid', 'Visualizzazione a griglia')"
                            :aria-label="translate('view.grid', 'Visualizzazione a griglia')"
                            @click="setView('grid')"
                        >
                            <i class="fas fa-th" aria-hidden="true"></i>
                        </button>
                        <button
                            type="button"
                            class="view-btn"
                            :class="{ active: viewMode === 'list' }"
                            data-view="list"
                            :aria-pressed="viewMode === 'list'"
                            :title="translate('view.list', 'Visualizzazione a elenco')"
                            :aria-label="translate('view.list', 'Visualizzazione a elenco')"
                            @click="setView('list')"
                        >
                            <i class="fas fa-list" aria-hidden="true"></i>
                        </button>
                    </div>
                </div>
            </div>
        </div>

        <div
            v-if="listType === 'watched' && missingWatchDatesOnly"
            class="personal-list-filter-notice"
            data-testid="missing-watch-dates-filter"
        >
            <span>
                <i class="fas fa-calendar-xmark" aria-hidden="true"></i>
                {{ translate('pages.watched.missingDatesFilter', 'Film senza data di visione') }}
            </span>
            <button type="button" @click="clearMissingWatchDatesFilter">
                {{ translate('pages.watched.showAll', 'Mostra tutti') }}
            </button>
        </div>

        <div class="collection-body" :class="viewMode === 'list' && selectedMovie && !loading && !error ? 'collection-body--list' : 'collection-body--grid'">
            <div class="collection-main" :tabindex="viewMode === 'list' ? 0 : undefined" role="region" :aria-label="pageTitle"
                @keydown="viewMode === 'list' && onCollectionKeydown($event, openSelectedDetails)">
                <div :id="`${listType}-movies`" :class="viewMode === 'list' ? 'movie-list' : 'movie-grid'">
                    <div v-if="loading" class="collection-loading" role="status">
                        <span class="collection-loading-label">{{ translate('common.loading', 'Caricamento...') }}</span>
                        <div v-for="index in 4" :key="index" class="collection-skeleton" aria-hidden="true">
                            <span class="collection-skeleton-poster"></span>
                            <span class="collection-skeleton-copy"></span>
                        </div>
                    </div>
                    <div v-else-if="error" class="empty-state collection-empty">
                        <i class="fas fa-exclamation-triangle" aria-hidden="true"></i>
                        <h3>{{ error }}</h3>
                        <button type="button" class="account-btn" @click="load">{{ translate('common.retry', 'Riprova') }}</button>
                    </div>
                    <div v-else-if="filteredMovies.length === 0 && missingWatchDatesOnly && !normalizedQuery" class="empty-state collection-empty">
                        <i class="fas fa-calendar-check" aria-hidden="true"></i>
                        <h3>{{ translate('pages.watched.noMissingDates', 'Tutti i film hanno una data di visione') }}</h3>
                        <button type="button" class="account-btn" @click="clearMissingWatchDatesFilter">
                            {{ translate('pages.watched.showAll', 'Mostra tutti') }}
                        </button>
                    </div>
                    <div
                        v-else-if="filteredMovies.length === 0 && normalizedQuery"
                        class="empty-state collection-empty collection-no-results"
                        data-testid="collection-no-results"
                    >
                        <i class="fas fa-magnifying-glass" aria-hidden="true"></i>
                        <h3>{{ translate('redesign.collection.noResults', 'Nessun film corrisponde alla ricerca') }}</h3>
                        <button type="button" class="account-btn" @click="clearSearch">
                            {{ translate('redesign.collection.clearSearch', 'Cancella ricerca') }}
                        </button>
                    </div>
                    <div v-else-if="filteredMovies.length === 0" class="empty-state collection-empty">
                        <i class="fas fa-film" aria-hidden="true"></i>
                        <h3>{{ translate('common.noMoviesFound', 'Nessun film trovato') }}</h3>
                        <p>{{ translate('common.startAdding', 'Inizia ad aggiungere film alle tue liste!') }}</p>
                    </div>
                    <template v-else>
                        <table v-if="viewMode === 'list'" class="collection-table" :aria-label="pageTitle">
                            <colgroup>
                                <col class="collection-film-column">
                                <col class="collection-year-column">
                                <col class="collection-runtime-column">
                            </colgroup>
                            <thead>
                                <tr>
                                    <th scope="col">{{ translate('redesign.collection.columnFilm', 'Film') }}</th>
                                    <th scope="col">{{ translate('redesign.collection.columnYear', 'Anno') }}</th>
                                    <th scope="col">{{ translate('redesign.collection.columnRuntime', 'Durata') }}</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr
                                    v-for="movie in visibleMovies"
                                    :key="movie.id"
                                    class="movie-list-item collection-row"
                                    :class="{ selected: isSelected(movie), removing: removingMovieId === String(movie.id) }"
                                    :data-movie-id="movie.id"
                                    :data-release-date="movie.releaseDate || ''"
                                    :aria-selected="isSelected(movie)"
                                    :aria-busy="pendingMovieId === String(movie.id)"
                                    @click="handleMovieOpen(movie)"
                                    @dblclick="openSelectedDetails"
                                >
                                    <td class="collection-film-cell">
                                        <div class="collection-film">
                                            <div class="movie-list-poster">
                                                <img :src="posterUrl(movie.posterPath)" :alt="movie.title" loading="lazy" decoding="async" @error="useInspectorPlaceholder">
                                            </div>
                                            <div class="movie-list-info">
                                                <button
                                                    type="button"
                                                    class="movie-list-title movie-list-title-button"
                                                    :title="movie.title"
                                                    :aria-pressed="isSelected(movie)"
                                                    @click.stop="handleMovieOpen(movie)"
                                                >{{ movie.title }}</button>
                                                <p v-if="listType === 'watched' && formatListRating(movie.userRating) !== null" class="collection-row-personal-rating">
                                                    <i class="fas fa-star" aria-hidden="true"></i>
                                                    {{ translate('redesign.detail.yourRating', 'Il tuo voto') }}
                                                    <strong>{{ formatListRating(movie.userRating) }}/10</strong>
                                                </p>
                                                <p v-if="movie.director" class="collection-row-director">{{ movie.director }}</p>
                                                <p v-if="movieGenres(movie)" class="collection-row-genres">{{ movieGenres(movie) }}</p>
                                                <p class="collection-row-mobile-meta">
                                                    <span v-if="movieYearValue(movie) !== null">{{ movieYearValue(movie) }}</span>
                                                    <span v-if="movieRuntime(movie)">{{ movieRuntime(movie) }}</span>
                                                </p>
                                            </div>
                                        </div>
                                    </td>
                                    <td class="collection-row-year">{{ movieYearValue(movie) ?? translate('common.notAvailable', 'N/A') }}</td>
                                    <td class="collection-row-runtime">{{ movieRuntime(movie) ?? translate('common.notAvailable', 'N/A') }}</td>
                                </tr>
                            </tbody>
                        </table>
                        <template v-else>
                            <MovieCard
                                v-for="(movie, index) in visibleMovies"
                                :key="movie.id"
                                :movie="movie"
                                :index="index"
                                view-mode="grid"
                                :show-remove-button="true"
                                :current-list-type="listType"
                                :show-rating="listType === 'watched'"
                                :interactive="true"
                                :class="{ removing: removingMovieId === String(movie.id) }"
                                @open="handleMovieOpen"
                                @action="handleAction"
                            >
                                <template v-if="missingWatchDatesOnly && !movie.watchDate" #poster-actions>
                                    <button class="btn-secondary collection-add-watch-date" type="button" data-action="complete-watch-date"
                                        :disabled="pendingInspectorAction !== null"
                                        @click.stop="handleAction('complete-watch-date', movie, $event.currentTarget as HTMLButtonElement)">
                                        <i class="fas fa-calendar-plus" aria-hidden="true"></i>
                                        {{ translate('redesign.collection.addWatchDate', 'Aggiungi data di visione') }}
                                    </button>
                                </template>
                            </MovieCard>
                        </template>
                        <button
                            v-if="hasMoreMovies"
                            ref="loadMoreSentinel"
                            type="button"
                            class="account-btn collection-load-more"
                            @click="showMoreMovies"
                        >{{ translate('person.showMoreCount', 'Mostra altri ' + Math.min(COLLECTION_PAGE_SIZE, remainingMovies), { count: Math.min(COLLECTION_PAGE_SIZE, remainingMovies) }) }}</button>
                    </template>
                </div>

                <div v-if="!loading && !error && movies.length > 0" class="collection-footer">
                    <span>{{ translate('redesign.collection.shownCount', visibleMovies.length + ' di ' + filteredMovies.length + ' film', { visible: visibleMovies.length, total: filteredMovies.length }) }}</span>

                </div>
            </div>

            <aside
                v-if="viewMode === 'list' && selectedMovie && !loading && !error"
                ref="inspectorElement"
                class="collection-inspector"
                tabindex="0"
                :data-inspector-movie-id="selectedMovie.id"
                :aria-label="translate('redesign.collection.inspectorLabel', 'Dettagli film selezionato')"
                :aria-busy="pendingInspectorAction !== null"
            >
                <div class="collection-inspector-image" :class="{ 'collection-inspector-image--poster': !selectedMovie.backdropPath }">
                    <img :src="selectedImage" :alt="selectedMovie.title" decoding="async" @error="useInspectorPlaceholder">
                </div>
                <div class="collection-inspector-body">
                    <h3 class="collection-inspector-title">{{ selectedMovie.title }}</h3>
                    <p v-if="selectedDirector" class="collection-inspector-director">
                        {{ translate('redesign.collection.directedBy', 'Di ' + selectedDirector, { director: selectedDirector }) }}
                    </p>
                    <div class="collection-inspector-meta">
                        <span v-if="selectedYear !== null" class="collection-inspector-year">{{ selectedYear }}</span>
                        <span v-if="selectedRuntime" class="collection-inspector-runtime">{{ selectedRuntime }}</span>
                        <span v-if="movieGenres(selectedMovie)" class="collection-inspector-genres">{{ movieGenres(selectedMovie) }}</span>
                    </div>
                    <div class="collection-inspector-ratings">
                        <div v-if="listType === 'watched'" class="collection-inspector-personal-rating">
                            <span>{{ translate('redesign.detail.yourRating', 'Il tuo voto') }}</span>
                            <strong v-if="selectedPersonalRating !== null">{{ selectedPersonalRating }}<small>/10</small></strong>
                            <span v-else class="collection-inspector-unrated">{{ translate('redesign.detail.notRated', 'Non ancora valutato') }}</span>
                        </div>
                        <div v-if="selectedRating !== null" class="collection-inspector-rating">
                            <span>{{ translate('redesign.detail.tmdbRating', 'Valutazione TMDb') }}</span>
                            <strong>{{ selectedRating }}/10</strong>
                        </div>
                    </div>
                    <p class="collection-inspector-overview">{{ inspectorOverview(selectedMovie) }}</p>
                    <div class="collection-inspector-actions">
                        <button
                            type="button"
                            class="collection-inspector-primary"
                            :data-action="inspectorPrimaryAction"
                            :disabled="pendingInspectorAction !== null"
                            @click="handleInspectorAction(inspectorPrimaryAction, $event)"
                        >
                            <i :class="listType === 'watchlist' ? 'fas fa-check' : 'fas fa-star'" aria-hidden="true"></i>
                            <span>{{ inspectorPrimaryLabel() }}</span>
                        </button>
                        <button
                            v-if="canProposeToCineClub()"
                            type="button"
                            class="collection-inspector-action proponi-al-club-btn"
                            :class="{ proposto: inspectorProposed }" :aria-pressed="inspectorProposed"
                            data-action="proponi-club"
                            :disabled="pendingInspectorAction !== null"
                            @click="handleInspectorAction('proponi-club', $event)"
                        ><i class="fas fa-users" aria-hidden="true"></i><span>{{ inspectorProposed ? translate('modal.cineClubProposed', 'Proposto al CineClub') : translate('redesign.collection.propose', 'Proponi al CineClub') }}</span></button>
                        <button
                            v-if="listType === 'watched' && !selectedMovie.watchDate"
                            type="button"
                            class="collection-inspector-action complete-watch-date-btn"
                            data-action="complete-watch-date"
                            :disabled="pendingInspectorAction !== null"
                            @click="handleInspectorAction('complete-watch-date', $event)"
                        ><i class="fas fa-calendar-plus" aria-hidden="true"></i><span>{{ translate('redesign.collection.addWatchDate', 'Aggiungi data di visione') }}</span></button>
                        <div class="collection-inspector-quiet-actions">
                            <button
                                type="button"
                                class="collection-inspector-action collection-inspector-remove"
                                data-action="remove"
                                :disabled="pendingInspectorAction !== null"
                                @click="handleInspectorAction('remove', $event)"
                            ><i class="fas fa-trash" aria-hidden="true"></i><span>{{ translate('redesign.collection.remove', 'Rimuovi dalla lista') }}</span></button>
                            <button
                                type="button"
                                class="collection-inspector-action collection-inspector-details"
                                :disabled="pendingInspectorAction !== null"
                                @click="openSelectedDetails"
                            ><i class="fas fa-up-right-from-square" aria-hidden="true"></i><span>{{ translate('redesign.collection.details', 'Dettagli completi') }}</span></button>
                        </div>
                    </div>
                </div>
            </aside>
        </div>
    </div>
</template>
