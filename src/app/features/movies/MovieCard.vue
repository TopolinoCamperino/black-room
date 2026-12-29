<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import MovieCardActions from './MovieCardActions.vue';
import {
    formatReleaseDate,
    formatRuntime,
    gridPosterUrl,
    legacyI18n,
    MOVIE_POSTER_PLACEHOLDER,
    posterUrl,
    translate as translateMovie
} from './movie-format';
import type { MovieCardAction, MovieListType, MovieSummary } from './movie.contract';

const props = withDefaults(defineProps<{
    movie: MovieSummary;
    index?: number;
    viewMode?: 'grid' | 'list';
    showRemoveButton?: boolean;
    currentListType?: MovieListType;
    showRating?: boolean;
    showCineClubProposalButton?: boolean;
    interactive?: boolean;
    selected?: boolean;
    selectionMode?: boolean;
}>(), {
    index: 0,
    viewMode: 'grid',
    showRemoveButton: false,
    currentListType: null,
    showRating: false,
    showCineClubProposalButton: false,
    interactive: false,
    selected: false,
    selectionMode: false
});

const emit = defineEmits<{
    open: [movie: MovieSummary];
    action: [action: MovieCardAction, movie: MovieSummary, button: HTMLButtonElement];
}>();

const languageVersion = ref(0);
const i18n = legacyI18n();
const onLanguageChange = (): void => { languageVersion.value += 1; };
function translate(key: string, fallback: string): string {
    void languageVersion.value;
    return translateMovie(key, fallback);
}
onMounted(() => i18n?.addListener?.(onLanguageChange));
onBeforeUnmount(() => i18n?.removeListener?.(onLanguageChange));

const gridPoster = computed(() => gridPosterUrl(props.movie.posterPath));
const listPoster = computed(() => posterUrl(props.movie.posterPath));
const releaseDate = computed(() => {
    void languageVersion.value;
    return formatReleaseDate(props.movie.releaseDate);
});
const rating = computed(() => {
    const value = props.movie.rating;
    if (value === null || value === undefined || value === '') {
        return translate('common.notAvailable', 'N/A');
    }
    const parsed = Number.parseFloat(String(value));
    return Number.isFinite(parsed) ? parsed.toFixed(1) : translate('common.notAvailable', 'N/A');
});
const personalRating = computed(() => {
    const value = props.movie.userRating;
    return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(1) : null;
});
const isWatchedGrid = computed(() => props.viewMode === 'grid' && props.showRemoveButton && props.currentListType === 'watched');
const showPersonalRating = computed(() => props.currentListType === 'watched' && personalRating.value !== null);
const displayedRating = computed(() => isWatchedGrid.value
    ? (personalRating.value ?? '—')
    : showPersonalRating.value ? personalRating.value : rating.value);
const ratingLabel = computed(() => translate(
    showPersonalRating.value ? 'redesign.detail.yourRating' : 'redesign.detail.tmdbRating',
    showPersonalRating.value ? 'Il tuo voto' : 'Valutazione TMDb'
));
const overview = computed(() => {
    const value = props.movie.overview?.trim();
    if (!value) return translate('modal.noDescription', 'Nessuna descrizione disponibile.');
    return value.length > 150 ? `${value.slice(0, 150)}...` : value;
});
function canProposeToCineClub(): boolean {
    return props.showRemoveButton &&
        props.currentListType === 'watchlist' &&
        (window.cineclubMembership?.hasClubs ?? window.cineclubMembership?.isMember) === true;
}

function canProposeFromCatalog(): boolean {
    return props.showCineClubProposalButton && !props.showRemoveButton &&
        (window.cineclubMembership?.hasClubs ?? window.cineclubMembership?.isMember) === true;
}

function isProposed(): boolean {
    return window.cineclubMembership?.proposedTmdbIds?.has(Number(props.movie.id)) === true;
}

function usePlaceholder(event: Event): void {
    const image = event.currentTarget as HTMLImageElement;
    if (image.src !== MOVIE_POSTER_PLACEHOLDER) image.src = MOVIE_POSTER_PLACEHOLDER;
}

function handleOpen(event: MouseEvent): void {
    if (!props.interactive) return;
    if ((event.target as Element).closest('button')) return;
    emit('open', props.movie);
}

function handleTitleOpen(event: MouseEvent): void {
    if (!props.interactive) return;
    event.stopPropagation();
    emit('open', props.movie);
}

function handleAction(action: MovieCardAction, event: MouseEvent): void {
    if (!props.interactive) return;
    event.preventDefault();
    event.stopPropagation();
    emit('action', action, props.movie, event.currentTarget as HTMLButtonElement);
}

function cardAnimationDelay(step: number): string {
    return `${Math.min(props.index, 6) * step}s`;
}
</script>

<template>
    <div
        v-if="viewMode === 'grid'"
        class="movie-card"
        :class="{ selected: selected }"
        :data-movie-id="movie.id"
        :data-status="currentListType || undefined"
        :data-release-date="movie.releaseDate || ''"
        :style="{ animationDelay: cardAnimationDelay(0.08) }"
        @click="handleOpen"
    >
        <div class="movie-poster movie-poster-tilt">
            <div class="movie-poster-visual" aria-hidden="true">
                <img
                    :src="gridPoster"
                    :alt="movie.title"
                    loading="lazy"
                    decoding="async"
                    :fetchpriority="index < 8 ? 'high' : 'low'"
                    @error="usePlaceholder"
                >
            </div>

            <slot name="rating">
            <button
                v-if="isWatchedGrid"
                type="button"
                class="movie-rating movie-rating--personal movie-rating-button"
                data-action="view-rating"
                :title="translate('movieCard.viewRatingTitle', 'Visualizza valutazione')"
                :aria-label="`${translate('movieCard.viewRatingTitle', 'Visualizza valutazione')}: ${displayedRating}`"
                @click="handleAction('view-rating', $event)"
            >
                <span class="movie-rating-value">{{ displayedRating }}</span>
                <span class="movie-rating-caption">{{ translate('redesign.detail.yourRating', 'Il tuo voto') }}</span>
            </button>
            <div v-else-if="showRating" class="movie-rating" :class="{ 'movie-rating--personal': showPersonalRating }" :title="ratingLabel" :aria-label="`${ratingLabel}: ${displayedRating}`">
                <i :class="showPersonalRating ? 'fas fa-user' : 'fas fa-star'" aria-hidden="true"></i>
                <span>{{ displayedRating }}</span>
            </div>
            </slot>

            <slot name="poster-actions">
            <button
                v-if="showRemoveButton && currentListType === 'watchlist'"
                type="button"
                class="card-remove-btn"
                data-action="remove"
                :title="translate('movieCard.removeTitle', 'Rimuovi dalla lista')"
                @click="handleAction('remove', $event)"
            >
                <i class="fas fa-trash"></i>
            </button>
            </slot>

            <slot name="actions">
            <MovieCardActions
                v-if="!showRemoveButton"
                :current-list-type="currentListType"
                :can-propose="canProposeFromCatalog()"
                :proposed="isProposed()"
                :labels="{
                    actions: `${translate('movieCard.quickActionsTitle', 'Azioni film')}: ${movie.title}`,
                    watchlist: translate('movieCard.addToWatchlistTitle', 'Aggiungi a Da Vedere'),
                    watched: translate('movieCard.addToWatchedTitle', 'Aggiungi a Visti'),
                    club: translate('modal.proposeToCineClub', 'Proponi al CineClub')
                }"
                @action="handleAction"
            />
            <div v-else-if="!isWatchedGrid" class="card-actions">
                <div class="movie-actions">
                    <template v-if="currentListType === 'watched'">
                        <button
                            type="button"
                            class="action-btn remove-btn"
                            data-action="remove"
                            :title="translate('movieCard.removeTitle', 'Rimuovi dalla lista')"
                            @click="handleAction('remove', $event)"
                        >
                            <i class="fas fa-trash"></i>
                        </button>
                        <button
                            v-if="!movie.watchDate"
                            type="button"
                            class="action-btn complete-watch-date-btn"
                            data-action="complete-watch-date"
                            :title="translate('movieCard.completeWatchDateTitle', 'Aggiungi la data di visione')"
                            @click="handleAction('complete-watch-date', $event)"
                        >
                            <i class="fas fa-calendar-plus"></i>
                        </button>
                        <button
                            type="button"
                            class="action-btn rating-btn"
                            data-action="view-rating"
                            :title="translate('movieCard.viewRatingTitle', 'Visualizza valutazione')"
                            @click="handleAction('view-rating', $event)"
                        >
                            <i class="fas fa-star"></i>
                        </button>
                    </template>

                    <template v-else-if="currentListType === 'watchlist'">
                        <button
                            v-if="canProposeToCineClub()"
                            type="button"
                            class="action-btn proponi-al-club-btn"
                            :class="{ proposto: isProposed() }"
                            data-action="proponi-club"
                            :title="translate('modal.proposeToCineClub', 'Proponi al CineClub')"
                            :aria-label="translate('modal.proposeToCineClub', 'Proponi al CineClub')"
                            @click="handleAction('proponi-club', $event)"
                        >
                            <i class="fas fa-users"></i>
                        </button>
                        <button
                            type="button"
                            class="action-btn watched-btn"
                            data-action="move-to-watched"
                            :title="translate('movieCard.moveToWatchedTitle', 'Sposta in Visti')"
                            @click="handleAction('move-to-watched', $event)"
                        >
                            <i class="fas fa-check"></i>
                        </button>
                    </template>
                </div>
            </div>
            </slot>
        </div>

        <div class="movie-info">
            <button
                type="button"
                class="movie-title movie-title-button"
                :title="movie.title"
                @click="handleTitleOpen"
            >
                {{ movie.title }}
            </button>
            <div class="movie-release-date">{{ releaseDate }}</div>
        </div>
    </div>

    <div
        v-else
        class="movie-list-item"
        :class="{ selected: selected }"
        :data-movie-id="movie.id"
        :data-status="currentListType || undefined"
        :data-release-date="movie.releaseDate || ''"
        :style="{ animationDelay: cardAnimationDelay(0.04) }"
        @click="handleOpen"
    >
        <button
            v-if="showRemoveButton && currentListType === 'watchlist' && !selectionMode"
            type="button"
            class="card-remove-btn"
            data-action="remove"
            :title="translate('movieCard.removeTitle', 'Rimuovi dalla lista')"
            @click="handleAction('remove', $event)"
        >
            <i class="fas fa-trash"></i>
        </button>

        <div class="movie-list-poster">
            <img :src="listPoster" :alt="movie.title" loading="lazy" @error="usePlaceholder">
        </div>

        <div class="movie-list-info">
            <button
                type="button"
                class="movie-list-title movie-list-title-button"
                :aria-pressed="selectionMode ? selected : undefined"
                :title="movie.title"
                @click="handleTitleOpen"
            >
                {{ movie.title }}
            </button>
            <div class="movie-list-meta">
                <span class="movie-year">
                    <i class="fas fa-calendar"></i>
                    {{ releaseDate }}
                </span>
                <span v-if="showRating" class="movie-rating">
                    <i class="fas fa-star"></i>
                    {{ rating }}/10
                </span>
                <span v-if="movie.runtime" class="movie-runtime">
                    <i class="fas fa-clock"></i>
                    {{ formatRuntime(movie.runtime) }}
                </span>
            </div>
            <p class="movie-list-overview">{{ overview }}</p>
            <div v-if="showRemoveButton && currentListType === 'watched' && !selectionMode" class="movie-actions">
                <button
                    v-if="!movie.watchDate"
                    type="button"
                    class="action-btn complete-watch-date-btn"
                    data-action="complete-watch-date"
                    :title="translate('movieCard.completeWatchDateTitle', 'Aggiungi la data di visione')"
                    @click="handleAction('complete-watch-date', $event)"
                >
                    <i class="fas fa-calendar-plus"></i>
                </button>
                <button
                    type="button"
                    class="action-btn rating-btn"
                    data-action="view-rating"
                    :title="translate('movieCard.viewRatingTitle', 'Visualizza valutazione')"
                    @click="handleAction('view-rating', $event)"
                >
                    <i class="fas fa-star"></i>
                </button>
            </div>
        </div>

        <div v-if="!selectionMode" class="movie-list-actions">
            <template v-if="showRemoveButton && currentListType === 'watchlist'">
                <button
                    v-if="canProposeToCineClub()"
                    type="button"
                    class="action-btn proponi-al-club-btn"
                    :class="{ proposto: isProposed() }"
                    data-action="proponi-club"
                    :title="translate('modal.proposeToCineClub', 'Proponi al CineClub')"
                    :aria-label="translate('modal.proposeToCineClub', 'Proponi al CineClub')"
                    @click="handleAction('proponi-club', $event)"
                >
                    <i class="fas fa-users"></i>
                </button>
                <button
                    type="button"
                    class="quick-move-btn move-to-watched"
                    data-action="move-to-watched"
                    :title="translate('movieCard.moveToWatchedTitle', 'Sposta in Visti')"
                    @click="handleAction('move-to-watched', $event)"
                >
                    <i class="fas fa-check"></i>
                </button>
            </template>
            <button
                v-else-if="showRemoveButton && currentListType === 'watched'"
                type="button"
                class="remove-btn"
                data-action="remove"
                :title="translate('movieCard.removeTitle', 'Rimuovi dalla lista')"
                @click="handleAction('remove', $event)"
            >
                <i class="fas fa-trash"></i>
            </button>
            <template v-else>
                <button
                    type="button"
                    class="action-btn watchlist-btn"
                    data-action="watchlist"
                    :class="{ active: currentListType === 'watchlist' }"
                    :aria-pressed="currentListType === 'watchlist'"
                    :title="translate('movieCard.addToWatchlistTitle', 'Aggiungi a Da Vedere')"
                    @click="handleAction('watchlist', $event)"
                >
                    <i class="fas fa-clock"></i>
                </button>
                <button
                    type="button"
                    class="action-btn watched-btn"
                    data-action="watched"
                    :class="{ active: currentListType === 'watched' }"
                    :aria-pressed="currentListType === 'watched'"
                    :title="translate('movieCard.addToWatchedTitle', 'Aggiungi a Visti')"
                    @click="handleAction('watched', $event)"
                >
                    <i class="fas fa-check"></i>
                </button>
            </template>
        </div>
    </div>
</template>

<style>
#app .movie-card .movie-rating--personal {
    color: var(--amber-soft, #fbbf24);
    border-color: rgba(245, 158, 11, 0.48);
}

#app .movie-card .movie-rating--personal i {
    color: var(--amber, #f59e0b);
}

#app .movie-card .movie-rating-button {
    top: 4px;
    right: 4px;
    min-width: 44px;
    min-height: 44px;
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
    padding: 4px 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--amber);
    box-shadow: none;
    backdrop-filter: none;
    font-family: var(--font-body);
    text-shadow: 0 1px 3px var(--bg-1);
    cursor: pointer;
    transition: color var(--dur-1) ease;
}

#app .movie-card .movie-rating-value {
    font-size: 20px;
    font-weight: 800;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
}

#app .movie-card .movie-rating-caption {
    color: var(--text-1);
    font-size: 11px;
    font-weight: 600;
    line-height: 1.2;
}

#app .movie-card .movie-rating-button:hover {
    color: var(--amber-soft);
}

@media (hover: hover) and (pointer: fine) {
    #app .movie-card .movie-rating-button:hover .movie-rating-value {
        text-decoration: underline;
        text-underline-offset: 3px;
    }
}

#app .movie-card .movie-rating-button:focus-visible {
    outline: 2px solid var(--amber, #f59e0b);
    outline-offset: 2px;
}

#app .movie-card .movie-rating:not(.movie-rating--personal) {
    color: var(--text-2, #a1a1aa);
    border-color: rgba(148, 163, 184, 0.28);
}

#app .movie-card .movie-rating:not(.movie-rating--personal) i {
    color: var(--text-2, #a1a1aa);
}
</style>
