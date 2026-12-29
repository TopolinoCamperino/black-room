<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { formatRuntime, legacyI18n, posterUrl, tmdbImageUrl, translate } from '../movies/movie-format';
import { useLocalizedMovies } from '../movies/use-localized-movies';
import type { MovieMetadataLoader } from '../movies/movie.contract';
import type { SpotlightMovie } from './render-home-spotlight';

const props = defineProps<{
    movies: SpotlightMovie[];
    onOpenMovie: (movieId: number) => void;
    onMarkWatched: (movie: SpotlightMovie) => void;
    localizeMovies?: MovieMetadataLoader;
}>();
const index = ref(0);
const imageFailed = ref(false);
const backdropFailed = ref(false);
const languageVersion = ref(0);
const pausedByUser = ref(false);
const motionOptIn = ref(false);
const isHovered = ref(false);
const isFocused = ref(false);
const isVisible = ref(false);
const documentHidden = ref(document.hidden);
const reducedMotion = ref(false);
const pauseReason = computed(() => pausedByUser.value || isHovered.value || isFocused.value || !isVisible.value || documentHidden.value || (reducedMotion.value && !motionOptIn.value));
const spotlightElement = ref<HTMLElement | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
let observer: IntersectionObserver | undefined;
let motionQuery: MediaQueryList | undefined;
const localizedMovies = useLocalizedMovies(
    () => {
        const current = props.movies[index.value];
        const next = props.movies[(index.value + 1) % props.movies.length];
        return current ? next && next.id !== current.id ? [current, next] : [current] : [];
    },
    () => {
        void languageVersion.value;
        return legacyI18n()?.getCurrentLanguage?.() ?? 'it';
    },
    () => props.localizeMovies
);
const movie = computed(() => localizedMovies.value[0]);
const imageUrl = computed(() => movie.value?.backdropPath && !backdropFailed.value
    ? tmdbImageUrl(movie.value.backdropPath, 'w1280')
    : movie.value?.posterPath ? posterUrl(movie.value.posterPath) : null);
const year = computed(() => movie.value?.year || movie.value?.releaseDate?.slice(0, 4));
const rating = computed(() => {
    void languageVersion.value;
    const value = Number(movie.value?.rating);
    return movie.value?.rating !== null && movie.value?.rating !== undefined && movie.value?.rating !== '' && Number.isFinite(value)
        ? value.toLocaleString(legacyI18n()?.getCurrentLanguage?.() === 'en' ? 'en-GB' : 'it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : null;
});
function t(key: string, fallback: string): string {
    void languageVersion.value;
    return translate(key, fallback);
}
function move(delta: number): void {
    if (props.movies.length < 2) return;
    index.value = (index.value + delta + props.movies.length) % props.movies.length;
    scheduleNext();
}
function prepareLeavingSlide(element: Element): void {
    const slide = element as HTMLElement;
    slide.inert = true;
    slide.setAttribute('aria-hidden', 'true');
}
function prepareEnteringSlide(element: Element): void {
    const slide = element as HTMLElement;
    slide.inert = false;
    slide.removeAttribute('aria-hidden');
}
function clearTimer(): void {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
}
function scheduleNext(): void {
    clearTimer();
    if (props.movies.length < 2 || pauseReason.value) return;
    timer = setTimeout(() => {
        timer = undefined;
        move(1);
    }, 6000);
}
function syncTimer(): void { scheduleNext(); }
function togglePause(): void {
    if (pausedByUser.value || (reducedMotion.value && !motionOptIn.value)) {
        pausedByUser.value = false;
        if (reducedMotion.value) motionOptIn.value = true;
    } else {
        pausedByUser.value = true;
    }
    scheduleNext();
}
function onDocumentVisibilityChange(): void {
    documentHidden.value = document.hidden;
    syncTimer();
}
function onMotionChange(event: MediaQueryListEvent | MediaQueryList): void {
    reducedMotion.value = event.matches;
    if (event.matches) { motionOptIn.value = false; pausedByUser.value = true; }
    syncTimer();
}
function onLanguageChange(): void { languageVersion.value += 1; }
function onImageError(): void {
    if (movie.value?.backdropPath && !backdropFailed.value) { backdropFailed.value = true; return; }
    imageFailed.value = true;
}
watch(() => props.movies.map(item => item.id).join(','), () => { index.value = 0; scheduleNext(); });
watch(() => `${movie.value?.id}:${movie.value?.posterPath}:${movie.value?.backdropPath}`, () => { imageFailed.value = false; backdropFailed.value = false; });
watch(pauseReason, syncTimer);
onMounted(() => {
    legacyI18n()?.addListener?.(onLanguageChange);
    isVisible.value = true;
    if (typeof IntersectionObserver !== 'undefined') {
        observer = new IntersectionObserver(entries => {
            isVisible.value = entries.some(entry => entry.isIntersecting && entry.intersectionRatio > 0);
        });
        if (spotlightElement.value) observer.observe(spotlightElement.value);
    }
    document.addEventListener('visibilitychange', onDocumentVisibilityChange);
    motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (motionQuery) {
        reducedMotion.value = motionQuery.matches;
        if (reducedMotion.value) pausedByUser.value = true;
        if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
        else motionQuery.addListener?.(onMotionChange);
    }
    scheduleNext();
});
onBeforeUnmount(() => {
    clearTimer();
    observer?.disconnect();
    document.removeEventListener('visibilitychange', onDocumentVisibilityChange);
    if (motionQuery?.removeEventListener) motionQuery.removeEventListener('change', onMotionChange);
    else motionQuery?.removeListener?.(onMotionChange);
    legacyI18n()?.removeListener?.(onLanguageChange);
});
</script>

<template>
    <section v-if="movie" ref="spotlightElement" class="home-spotlight" aria-labelledby="home-spotlight-title" @mouseenter="isHovered = true" @mouseleave="isHovered = false" @focusin="isFocused = true" @focusout="isFocused = Boolean(($event.relatedTarget as Node | null) && spotlightElement?.contains($event.relatedTarget as Node))">
        <Transition name="spotlight" @before-leave="prepareLeavingSlide" @before-enter="prepareEnteringSlide" @leave-cancelled="prepareEnteringSlide">
        <div :key="movie.id" class="home-spotlight-slide">
        <img v-if="imageUrl && !imageFailed" class="home-spotlight-image" :src="imageUrl" alt="" decoding="async" fetchpriority="high" @error="onImageError">
        <div class="home-spotlight-content">
            <h1 id="home-spotlight-title">{{ t('redesign.home.watchlistTitle', 'Da Vedere') }}</h1>
            <h2>{{ movie.title }}</h2>
            <div class="home-spotlight-meta">
                <span v-if="year">{{ year }}</span>
                <span v-if="movie.runtime">{{ formatRuntime(movie.runtime) }}</span>
                <span v-if="rating">TMDb <strong>{{ rating }}</strong></span>
            </div>
            <div class="home-spotlight-actions">
                <button type="button" class="btn-primary" @click="onOpenMovie(Number(movie.id))">
                    {{ t('redesign.home.details', 'Dettagli') }} <i class="fas fa-arrow-right" aria-hidden="true"></i>
                </button>
                <button type="button" class="btn-secondary" @click="onMarkWatched(movie)">
                    {{ t('redesign.home.markWatched', 'Segna come visto') }}
                </button>
            </div>
        </div>
        </div>
        </Transition>
        <nav v-if="movies.length > 1" class="home-spotlight-carousel" :aria-label="t('redesign.home.carouselControls', 'Film da vedere')">
            <button type="button" :aria-label="t('redesign.home.previousMovie', 'Film precedente')" @click="move(-1)"><i class="fas fa-chevron-left" aria-hidden="true"></i></button>
            <span :aria-live="pauseReason ? 'polite' : 'off'">{{ index + 1 }} / {{ movies.length }}</span>
            <button type="button" :aria-label="t('redesign.home.nextMovie', 'Film successivo')" @click="move(1)"><i class="fas fa-chevron-right" aria-hidden="true"></i></button>
            <button type="button" :aria-label="t(pausedByUser ? 'redesign.home.resumeAutoplay' : 'redesign.home.pauseAutoplay', pausedByUser ? 'Riprendi riproduzione automatica' : 'Metti in pausa la riproduzione automatica')" :aria-pressed="pausedByUser" @click="togglePause"><i :class="pausedByUser ? 'fas fa-play' : 'fas fa-pause'" aria-hidden="true"></i></button>
        </nav>
    </section>
</template>

<style scoped>
.home-spotlight-actions .btn-secondary { background: var(--status-watched-bg); border-color: var(--status-watched-border); color: var(--status-watched-text); }
.home-spotlight-actions .btn-secondary:hover, .home-spotlight-actions .btn-secondary:focus-visible { background: var(--status-watched-hover); border-color: var(--status-watched); }
.home-spotlight-carousel { position: absolute; inset-inline-end: 1.25rem; inset-block-end: 1.25rem; display: flex; align-items: center; gap: .65rem; color: var(--ivory-100, #f4eee4); }
.home-spotlight-carousel button { display: grid; place-items: center; width: 2.5rem; height: 2.5rem; border: 1px solid var(--sand-300, #c5ae89); border-radius: 50%; color: inherit; background: rgb(2 10 13 / 72%); cursor: pointer; }
.home-spotlight-carousel button:focus-visible { outline: 2px solid var(--sand-300, #c5ae89); outline-offset: 3px; }
.home-spotlight-slide { position: relative; isolation: isolate; min-height: 250px; }
.spotlight-enter-active, .spotlight-leave-active { transition: opacity 180ms var(--ease-out), transform 180ms var(--ease-out); }
.spotlight-leave-active { position: absolute; inset: 0; }
.spotlight-enter-from { opacity: 0; transform: translateX(12px); }
.spotlight-leave-to { opacity: 0; transform: translateX(-12px); }
@media (max-width: 600px) { .home-spotlight-slide { min-height: 244px; } }
@media (prefers-reduced-motion: reduce) {
    .spotlight-enter-active, .spotlight-leave-active { transition: opacity 120ms var(--ease-out); transform: none; }
    .spotlight-enter-from, .spotlight-leave-to { transform: none; }
}
@media (max-width: 800px) { .home-spotlight-carousel { position: static; justify-content: flex-end; padding: 0 1rem 1rem; } }
</style>
