<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { activateModalAccessibility, deactivateModalAccessibility, isTopModalAccessibility } from '../../../js/utils/modal-accessibility.js';
import type { CineClubMovieStatus } from '../../data/repositories/cineclub-repository';
import {
    countryNames,
    formatCurrency,
    formatRating,
    formatRuntime,
    genreName,
    legacyI18n,
    tmdbImageUrl,
    MOVIE_POSTER_PLACEHOLDER,
    peopleNames,
    posterUrl,
    translate as translateMovie
} from './movie-format';
import type {
    MovieActionDetail,
    MovieDetailAction,
    MovieDetailModel,
    MovieId,
    MovieReferer,
    MovieSummary,
    MovieUserStatus,
    MovieVideo
} from './movie.contract';

const props = defineProps<{
    loadVideos: (movieId: MovieId) => Promise<MovieVideo[]>;
    loadRecommendations?: (movieId: MovieId) => Promise<MovieSummary[]>;
    loadCineClubStatuses?: (movieId: MovieId) => Promise<CineClubMovieStatus[]>;
}>();

const emit = defineEmits<{
    movieAction: [detail: MovieActionDetail];
    openMovie: [movieId: MovieId];
}>();

const languageVersion = ref(0);
const onLanguageChange = (): void => { languageVersion.value += 1; };
const i18n = legacyI18n();
function translate(key: string, fallback: string, params?: Record<string, unknown>): string {
    void languageVersion.value;
    return translateMovie(key, fallback, params);
}
const detailRoot = ref<HTMLElement | null>(null);
const movie = shallowRef<MovieDetailModel | null>(null);
const referer = shallowRef<MovieReferer | null>(null);
const userStatus = ref<MovieUserStatus | null>(null);
const cineClubMember = ref(false);
const proposedToCineClub = ref(false);
const cineClubStatuses = shallowRef<CineClubMovieStatus[]>([]);
let cineClubStatusRequest = 0;
const trailerKey = ref<string | null>(null);
const trailerLoading = ref(false);
const recommendations = ref<MovieSummary[]>([]);
let detailRequest = 0;
const loadingAction = ref<MovieDetailAction | null>(null);
const feedbackAction = ref<MovieUserStatus | null>(null);
let videoRequest = 0;
let feedbackTimer: number | null = null;
let backdrop: HTMLElement | null = null;

const modal = (): HTMLElement | null => detailRoot.value?.closest('#movie-modal') ?? null;
const isBackNavigation = computed(() => referer.value !== null);
const backdropStyle = computed<Record<string, string>>(() => {
    const path = movie.value?.backdropPath ? tmdbImageUrl(movie.value.backdropPath, 'w1280') : null;
    return path ? { '--backdrop-image': `url("${path.replace(/"/g, '\\"')}")` } : {};
});
const genres = computed(() => movie.value?.genres?.map(genreName) ?? []);
const directorLabel = computed(() => translate('redesign.collection.directedBy', 'Di {{director}}', {
    director: movie.value?.director ?? ''
}));
const cast = computed(() => movie.value?.cast?.slice(0, 4) ?? []);
const returnLabel = computed(() => translate('redesign.detail.back', 'Indietro'));
const personalRating = computed(() => userStatus.value === 'watched'
    && typeof movie.value?.userRating === 'number' && Number.isFinite(movie.value.userRating)
    ? movie.value.userRating.toFixed(1) : null);
const trailerUrl = computed(() => trailerKey.value
    ? `https://www.youtube.com/embed/${trailerKey.value}?autoplay=0&controls=1&rel=0&modestbranding=1`
    : '');
const metadata = computed(() => {
    const current = movie.value;
    if (!current) return [];
    const items: Array<{ label: string; value: string }> = [];

    if (current.director) {
        items.push({ label: translate('modal.director', 'Regista'), value: current.director });
    }
    if (current.cast?.length) {
        items.push({ label: translate('modal.cast', 'Cast'), value: peopleNames(current.cast, 5) });
    }
    if (current.productionCountries?.length) {
        items.push({
            label: translate('modal.countries', 'Paesi'),
            value: countryNames(current.productionCountries)
        });
    }
    if (current.budget && current.budget > 0) {
        items.push({ label: translate('modal.budget', 'Budget'), value: formatCurrency(current.budget) });
    }
    if (current.revenue && current.revenue > 0) {
        items.push({ label: translate('modal.revenue', 'Incassi'), value: formatCurrency(current.revenue) });
    }
    if (current.imdbRating && current.imdbRating !== current.rating) {
        items.push({ label: 'IMDb', value: `${current.imdbRating}/10` });
    }
    if (current.rottenTomatoesRating) {
        items.push({ label: 'Rotten Tomatoes', value: String(current.rottenTomatoesRating) });
    }
    return items;
});

function usePlaceholder(event: Event): void {
    const image = event.currentTarget as HTMLImageElement;
    if (image.src !== MOVIE_POSTER_PLACEHOLDER) image.src = MOVIE_POSTER_PLACEHOLDER;
}

function hide(restoreFocus = true): void {
    detailRequest += 1;
    cineClubStatusRequest += 1;
    cineClubStatuses.value = [];
    videoRequest += 1;
    trailerKey.value = null;
    trailerLoading.value = false;
    const currentModal = modal();
    currentModal?.classList.remove('show');
    deactivateModalAccessibility(currentModal, { restoreFocus });
    document.body.style.overflow = '';
}

function close(): void {
    const currentReferer = referer.value;
    if (!currentReferer || typeof currentReferer.callback !== 'function') {
        referer.value = null;
        hide();
        return;
    }

    referer.value = null;
    if (currentReferer.shouldHide) hide();
    currentReferer.callback();
}

function onBackdropClick(): void {
    referer.value = null;
    hide();
}

function onNavigation(): void {
    if (!modal()?.matches('.show:not(.person-modal-mode)')) return;
    referer.value = null;
    hide(false);
}

function onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || (event.target instanceof Element && event.target.closest('#app > .header'))) return;
    if (event.key === 'Escape' && modal()?.matches('.show:not(.person-modal-mode)') && isTopModalAccessibility(modal())) {
        referer.value = null;
        hide();
    }
}

async function loadTrailer(currentMovie: MovieDetailModel): Promise<void> {
    const request = ++videoRequest;
    trailerKey.value = null;
    trailerLoading.value = true;
    try {
        const videos = await props.loadVideos(currentMovie.id);
        if (request !== videoRequest) return;
        trailerKey.value = videos.find(video =>
            video.type === 'Trailer' && video.site === 'YouTube'
        )?.key ?? currentMovie.trailerKey ?? null;
    } catch (error) {
        if (request !== videoRequest) return;
        console.warn('Failed to fetch trailer:', error);
        trailerKey.value = currentMovie.trailerKey ?? null;
    } finally {
        if (request === videoRequest) trailerLoading.value = false;
    }
}

async function refreshCineClubStatuses(): Promise<void> {
    const currentMovieId = movie.value?.id;
    if (currentMovieId === undefined || !props.loadCineClubStatuses) return;
    const request = ++cineClubStatusRequest;
    const currentDetailRequest = detailRequest;
    const isCurrent = (): boolean => request === cineClubStatusRequest
        && currentDetailRequest === detailRequest && String(movie.value?.id) === String(currentMovieId);
    try {
        const statuses = await props.loadCineClubStatuses(currentMovieId);
        if (!isCurrent()) return;
        cineClubStatuses.value = statuses.filter(status => status.proposed || status.watched);
    } catch (error) {
        if (!isCurrent()) return;
        cineClubStatuses.value = [];
        console.warn('CineClub movie status unavailable:', error);
    }
}

function onCineClubFilmChanged(event: Event): void {
    const changedMovie = (event as CustomEvent<{ tmdbId?: MovieId }>).detail?.tmdbId;
    if (changedMovie === undefined || String(changedMovie) !== String(movie.value?.id) || !modal()?.classList.contains('show')) return;
    void refreshCineClubStatuses();
}

async function show(
    nextMovie: MovieDetailModel,
    nextStatus: MovieUserStatus | null = null,
    nextReferer: MovieReferer | null = null
): Promise<void> {
    const request = ++detailRequest;
    recommendations.value = [];
    videoRequest += 1;
    trailerKey.value = null;
    trailerLoading.value = true;
    movie.value = nextMovie;
    cineClubStatusRequest += 1;
    cineClubStatuses.value = [];
    userStatus.value = nextStatus;
    cineClubMember.value = (window.cineclubMembership?.hasClubs ?? window.cineclubMembership?.isMember) === true;
    proposedToCineClub.value = window.cineclubMembership?.proposedTmdbIds?.has(Number(nextMovie.id)) === true;
    referer.value = nextReferer;
    feedbackAction.value = null;
    await nextTick();
    const currentModal = modal();
    currentModal?.classList.add('show');
    activateModalAccessibility(currentModal, '.modal-close', { keepInteractive: document.querySelector('#app > .header') });
    document.body.style.overflow = 'hidden';
    void refreshCineClubStatuses();
    if (props.loadRecommendations) {
        void props.loadRecommendations(nextMovie.id).then(films => {
            if (detailRequest === request) recommendations.value = films.filter(film => String(film.id) !== String(nextMovie.id)).slice(0, 5);
        }).catch(() => { /* Il dettaglio resta utilizzabile senza suggerimenti. */ });
    }
    await loadTrailer(nextMovie);
    await nextTick();
}

function updateActionButtons(status: MovieUserStatus | null, movieId?: MovieId, userRating?: number | null): void {
    if (movieId !== undefined && String(movie.value?.id) !== String(movieId)) return;
    userStatus.value = status;
    if (movie.value && userRating !== undefined) movie.value = { ...movie.value, userRating };
}

function updateCineClubProposalState(proposed: boolean): void {
    proposedToCineClub.value = proposed;
}

function showActionFeedback(action: MovieUserStatus): void {
    feedbackAction.value = action;
    if (feedbackTimer !== null) window.clearTimeout(feedbackTimer);
    feedbackTimer = window.setTimeout(() => {
        feedbackAction.value = null;
        feedbackTimer = null;
    }, 1_000);
}

function handleAction(action: MovieDetailAction, event: MouseEvent): void {
    if (!movie.value) return;
    const button = event.currentTarget as HTMLButtonElement;
    loadingAction.value = action;
    emit('movieAction', {
        movieId: movie.value.id,
        action,
        movie: movie.value,
        btnElement: button
    });
    queueMicrotask(() => {
        if (loadingAction.value === action) loadingAction.value = null;
    });
}

watch(() => window.cineclubMembership?.proposedTmdbIds?.has(Number(movie.value?.id)) === true, updateCineClubProposalState);

onMounted(() => {
    i18n?.addListener?.(onLanguageChange);
    backdrop = modal()?.querySelector<HTMLElement>('.modal-backdrop') ?? null;
    backdrop?.addEventListener('click', onBackdropClick);
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('cineclubFilmChanged', onCineClubFilmChanged);
    document.addEventListener('movieDetailNavigation', onNavigation);
});

onBeforeUnmount(() => {
    i18n?.removeListener?.(onLanguageChange);
    backdrop?.removeEventListener('click', onBackdropClick);
    document.removeEventListener('keydown', onKeydown);
    document.removeEventListener('cineclubFilmChanged', onCineClubFilmChanged);
    document.removeEventListener('movieDetailNavigation', onNavigation);
    deactivateModalAccessibility(modal(), { restoreFocus: false });
    if (feedbackTimer !== null) window.clearTimeout(feedbackTimer);
    videoRequest += 1;
    detailRequest += 1;
    cineClubStatusRequest += 1;
});

defineExpose({ show, hide, updateActionButtons, updateCineClubProposalState, showActionFeedback });
</script>

<template>
    <button class="modal-close detail-return" type="button" :class="{ 'back-btn': isBackNavigation }"
        :title="isBackNavigation ? translate('buttons.back', 'Torna indietro') : translate('buttons.close', 'Chiudi')"
        :aria-label="isBackNavigation ? translate('buttons.back', 'Torna indietro') : translate('buttons.close', 'Chiudi')"
        @click="close">
        <i class="fas fa-arrow-left" aria-hidden="true"></i><span>{{ returnLabel }}</span>
    </button>
    <div ref="detailRoot" class="movie-detail" :class="{ 'has-backdrop': Boolean(movie?.backdropPath) }" :style="backdropStyle">
        <div class="movie-detail-media">
            <div class="movie-poster">
                <img id="modal-poster" :src="posterUrl(movie?.posterPath)" :alt="movie?.title || ''" @error="usePlaceholder">
            </div>
        </div>
        <header class="movie-detail-heading">
            <h1 id="modal-title">{{ movie?.title || '' }}</h1>
            <div class="movie-meta">
                <span id="modal-year">{{ movie?.year || movie?.releaseDate?.slice(0, 4) || 'N/A' }}</span>
                <span id="modal-genres" class="movie-genres">{{ genres.join(', ') || translate('genres.unknown', 'Sconosciuto') }}</span>
                <span id="modal-runtime">{{ formatRuntime(movie?.runtime) }}</span>
            </div>
            <p v-if="movie?.director" class="movie-director">
                {{ directorLabel }}
            </p>
            <div class="movie-detail-statuses">
            <button v-if="userStatus === 'watchlist'" class="action-btn watchlist-btn movie-collection-status" type="button"
                :class="{ active: userStatus === 'watchlist', loading: loadingAction === 'watchlist' }"
                data-action="watchlist" data-list-status="watchlist" :aria-pressed="userStatus === 'watchlist'"
                disabled>
                <i class="fas fa-bookmark" aria-hidden="true"></i>
                <span class="btn-text">{{ translate('redesign.detail.stateWatchlist', 'Da vedere') }}</span>
            </button>
            <span v-else class="movie-collection-status" :class="`movie-collection-status--${userStatus ?? 'none'}`"
                :data-list-status="userStatus ?? 'none'" role="status">
                <i :class="userStatus === 'watched' ? 'fas fa-eye' : 'fas fa-film'" aria-hidden="true"></i>
                {{ userStatus === 'watched'
                    ? translate('redesign.detail.stateWatched', 'Visto')
                    : translate('redesign.detail.stateNone', 'Non in lista') }}
            </span>
            <template v-for="status in cineClubStatuses" :key="status.clubId">
                <span v-if="status.proposed" class="movie-club-status" :data-club-id="status.clubId" data-club-status="proposed">
                    <i class="fas fa-users" aria-hidden="true"></i>
                    <span>{{ translate('modal.cineClubProposed', 'Proposto al CineClub') }} · {{ status.clubName }}</span>
                </span>
                <span v-if="status.watched" class="movie-club-status" :data-club-id="status.clubId" data-club-status="watched">
                    <i class="fas fa-eye" aria-hidden="true"></i>
                    <span>{{ translate('cineclub.watchedWithClub', 'Visto con CineClub') }} · {{ status.clubName }}</span>
                </span>
            </template>
            </div>
        </header>
        <div class="movie-info">
            <section class="movie-synopsis" aria-labelledby="movie-synopsis-title">
                <h2 id="movie-synopsis-title">{{ translate('redesign.detail.synopsis', 'Sinossi') }}</h2>
                <p id="modal-overview">{{ movie?.overview || translate('modal.noDescription', 'Nessuna descrizione disponibile.') }}</p>
            </section>
            <section v-if="cast.length" class="movie-cast" aria-labelledby="movie-cast-title">
                <h2 id="movie-cast-title">{{ translate('modal.cast', 'Cast') }}</h2>
                <ul class="movie-cast-list">
                    <li v-for="person in cast" :key="person.id || person.name">
                        <img v-if="person.profilePath" :src="tmdbImageUrl(person.profilePath, 'w185')" :alt="person.name" loading="lazy" @error="usePlaceholder">
                        <span v-else class="movie-cast-placeholder" aria-hidden="true"><i class="fas fa-user"></i></span>
                        <span class="movie-cast-name">{{ person.name }}</span>
                    </li>
                </ul>
            </section>
            <details v-if="metadata.length" class="movie-facts">
                <summary>{{ translate('redesign.detail.facts', 'Scheda tecnica') }}</summary>
                <dl class="movie-metadata">
                    <div v-for="item in metadata" :key="item.label" class="metadata-item">
                        <dt>{{ item.label }}</dt><dd>{{ item.value }}</dd>
                    </div>
                </dl>
            </details>
            <section id="trailer-container" class="trailer-container">
                <h3 class="trailer-title"><i class="fas fa-play" aria-hidden="true"></i>{{ translate('modal.trailer', 'Trailer') }}</h3>
                <div v-if="trailerKey" id="youtube-player" class="youtube-player">
                    <iframe :src="trailerUrl"
                        :title="`${translate('modal.trailer', 'Trailer')}: ${movie?.title || ''}`"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
                </div>
                <p v-else role="status">{{ trailerLoading
                    ? translate('common.loading', 'Caricamento...')
                    : translate('modal.noTrailer', 'Trailer non disponibile per questo film.') }}</p>
            </section>
        </div>
        <aside class="movie-detail-controls" :aria-label="translate('redesign.detail.actions', 'Azioni film')">
            <dl class="movie-rating-summary">
                <div class="movie-rating-personal">
                    <dt>{{ translate('redesign.detail.yourRating', 'Il tuo voto') }}</dt>
                    <dd class="movie-personal-rating" :class="{ 'is-rated': personalRating !== null }">
                        <template v-if="personalRating !== null"><strong>{{ personalRating }}</strong><span>/10</span></template>
                        <template v-else>{{ translate('redesign.detail.notRated', 'Non ancora valutato') }}</template>
                    </dd>
                </div>
                <div class="movie-rating-tmdb">
                    <dt>{{ translate('redesign.detail.tmdbRating', 'Valutazione TMDb') }}</dt>
                    <dd id="modal-rating"><strong>{{ formatRating(movie?.rating) }}</strong></dd>
                </div>
            </dl>
            <div class="movie-actions">
                <button v-if="userStatus !== 'watchlist'" class="action-btn watchlist-btn movie-add-watchlist" type="button"
                    :class="{ loading: loadingAction === 'watchlist' }"
                    data-action="watchlist" aria-pressed="false" :disabled="loadingAction === 'watchlist'"
                    @click="handleAction('watchlist', $event)">
                    <i class="fas fa-bookmark" aria-hidden="true"></i><span class="btn-text">{{ translate(
                        userStatus === 'watched' ? 'movieCard.moveToWatchlistTitle' : 'movieCard.addToWatchlistTitle',
                        userStatus === 'watched' ? 'Sposta in Da Vedere' : 'Aggiungi a Da Vedere'
                    ) }}</span>
                </button>
                <button v-if="userStatus !== 'watched'" class="action-btn watched-btn" type="button"
                    :class="{ loading: loadingAction === 'watched', 'is-secondary': userStatus !== 'watchlist' }"
                    data-action="watched" aria-pressed="false"
                    :disabled="loadingAction === 'watched'" @click="handleAction('watched', $event)">
                    <i class="fas fa-eye" aria-hidden="true"></i><span class="btn-text">{{ translate('redesign.collection.markWatched', 'Segna come visto') }}</span>
                </button>
                <section v-if="userStatus === 'watchlist' || cineClubMember" class="movie-state-panel movie-state-panel--watchlist" aria-live="polite">
                    <button v-if="cineClubMember" class="movie-state-action movie-state-action--cineclub" type="button"
                        :class="{ 'is-complete': proposedToCineClub, loading: loadingAction === 'proponi-club' }"
                        data-action="proponi-club" :aria-pressed="proposedToCineClub" :disabled="loadingAction === 'proponi-club'"
                        @click="handleAction('proponi-club', $event)">
                        <i class="fas fa-users" aria-hidden="true"></i><span>{{ proposedToCineClub ? translate('modal.cineClubProposed', 'Proposto al CineClub') : translate('modal.proposeToCineClub', 'Proponi al CineClub') }}</span>
                    </button>
                    <p class="detail-action-hint">{{ proposedToCineClub
                        ? translate('cineclub.proposedChooseAnother', 'Questo film è già stato proposto nel club aperto. Puoi scegliere un altro CineClub.')
                        : cineClubMember
                            ? translate('cineclub.proposalTargetHint', 'Puoi proporre questo film scegliendo uno dei tuoi CineClub.')
                            : translate('modal.cineClubMemberOnly', 'La proposta è disponibile per i membri del CineClub.') }}</p>
                </section>
                <section v-if="userStatus === 'watched'" class="movie-state-panel movie-state-panel--watched">
                    <button class="movie-state-action movie-state-action--review" type="button" data-action="view-rating"
                        :disabled="loadingAction === 'view-rating'" @click="handleAction('view-rating', $event)">
                        <i class="fas fa-star" aria-hidden="true"></i><span>{{ translate('modal.viewReview', 'Visualizza recensione') }}</span>
                    </button>
                </section>
                <button v-if="userStatus" class="detail-remove" type="button" data-action="remove" @click="handleAction('remove', $event)">
                    <i class="fas fa-trash" aria-hidden="true"></i>{{ translate('redesign.collection.remove', 'Rimuovi dalla lista') }}
                </button>
            </div>
        </aside>
        <section v-if="recommendations.length" class="movie-similar" aria-labelledby="movie-similar-title">
            <h2 id="movie-similar-title">{{ translate('redesign.detail.similar', 'Film simili') }}</h2>
            <div class="movie-similar-list">
                <button v-for="film in recommendations" :key="film.id" type="button" @click="emit('openMovie', film.id)">
                    <img :src="tmdbImageUrl(film.backdropPath, 'w500') || posterUrl(film.posterPath)" :alt="film.title" loading="lazy" @error="usePlaceholder">
                    <span class="movie-similar-meta"><strong>{{ film.title }}</strong><span><i class="fas fa-star" aria-hidden="true"></i> {{ formatRating(film.rating) }}</span></span>
                    <span class="movie-similar-year">{{ film.year || film.releaseDate?.slice(0, 4) }}</span>
                </button>
            </div>
        </section>
    </div>
</template>

<style scoped>
#movie-modal .movie-detail-statuses { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2); }
#movie-modal .movie-club-status {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    max-width: 100%;
    padding: var(--sp-2) var(--sp-2h);
    border: 1px solid var(--action-club-border);
    border-radius: var(--r-pill);
    background: var(--action-club-bg);
    color: var(--action-club-text);
    font-size: var(--fs-sm);
    font-weight: 600;
    line-height: 1.4;
}
#movie-modal .movie-club-status > i { flex-shrink: 0; }
#movie-modal .movie-club-status > span { min-width: 0; overflow-wrap: anywhere; }

#movie-modal .detail-return {
    border: 1px solid var(--action-neutral-border);
    background: var(--action-neutral-bg);
    color: var(--action-neutral-text);
}

#movie-modal .detail-return:hover:not(:disabled),
#movie-modal .detail-return:focus-visible {
    border-color: var(--action-neutral-text);
    background: #1d3942;
}

#movie-modal .movie-detail-controls .movie-add-watchlist,
#movie-modal .movie-detail-heading .movie-collection-status[data-list-status="watchlist"] {
    border: 1px solid var(--status-watchlist-border);
    background: var(--status-watchlist-bg);
    color: var(--status-watchlist-text);
}

#movie-modal .movie-detail-controls .movie-add-watchlist:hover:not(:disabled),
#movie-modal .movie-detail-controls .movie-add-watchlist:focus-visible {
    border-color: var(--status-watchlist);
    background: var(--status-watchlist-hover);
}

#movie-modal .movie-detail-controls .watched-btn,
#movie-modal .movie-detail-heading .movie-collection-status[data-list-status="watched"] {
    border: 1px solid var(--status-watched-border);
    background: var(--status-watched-bg);
    color: var(--status-watched-text);
}

#movie-modal .movie-detail-controls .watched-btn:hover:not(:disabled),
#movie-modal .movie-detail-controls .watched-btn:focus-visible {
    border-color: var(--status-watched);
    background: var(--status-watched-hover);
}

#movie-modal .movie-detail-heading .movie-collection-status[data-list-status="none"] {
    border: 1px solid var(--action-neutral-border);
    background: var(--action-neutral-bg);
    color: var(--action-neutral-text);
}

#movie-modal .movie-state-action--cineclub {
    border: 1px solid var(--action-club-border);
    background: var(--action-club-bg);
    color: var(--action-club-text);
}

#movie-modal .movie-state-action--cineclub.is-complete {
    border-color: var(--sand);
    color: var(--sand-soft);
}
#movie-modal .movie-state-action--cineclub:hover:not(:disabled),
#movie-modal .movie-state-action--cineclub:focus-visible {
    border-color: var(--action-club-text);
    background: var(--action-club-hover);
}

#movie-modal .movie-state-action--review {
    border: 1px solid var(--action-review-border);
    background: var(--action-review-bg);
    color: var(--action-review-text);
}

#movie-modal .movie-state-action--review:hover:not(:disabled),
#movie-modal .movie-state-action--review:focus-visible {
    border-color: #b19e67;
    background: #403b25;
}

#movie-modal .detail-remove {
    border: 1px solid var(--action-remove-border);
    border-radius: var(--r-xs);
    padding: var(--sp-2h) var(--sp-3);
    justify-content: center;
    background: var(--action-remove-bg);
    color: var(--action-remove-text);
}

#movie-modal .detail-remove:hover:not(:disabled),
#movie-modal .detail-remove:focus-visible {
    border-color: #b7777f;
    background: #452b31;
}

#movie-modal .movie-detail-controls button:disabled,
#movie-modal .movie-detail-heading button:disabled {
    cursor: default;
    opacity: .78;
}

#movie-modal .movie-detail-controls button:focus-visible,
#movie-modal .detail-return:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 3px;
}

#movie-modal .movie-collection-status {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    width: fit-content;
    padding: var(--sp-2) var(--sp-2h);
    border-radius: var(--r-pill);
    font-size: var(--fs-sm);
    font-weight: 600;
}

#movie-modal .movie-detail-controls .movie-add-watchlist:focus-visible {
    outline: 2px solid var(--status-watchlist);
    outline-offset: 3px;
}

</style>
