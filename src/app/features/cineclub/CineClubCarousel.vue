<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { cineClubPosterUrl } from './cineclub-format';
import { useCineClubI18n } from './use-cineclub-i18n';

interface CarouselFilm {
    tmdbId: number;
    title: string;
    posterPath: string | null;
    subtitle: string;
}
const props = defineProps<{
    section: 'da-vedere' | 'visti'; title: string; count: number;
    films: CarouselFilm[]; loading: boolean; failed: boolean; searching: boolean;
}>();
const emit = defineEmits<{ expand: []; openMovie: [tmdbId: number]; retry: [] }>();
const t = useCineClubI18n();
const track = ref<HTMLElement | null>(null);
const canPrevious = ref(false);
const canNext = ref(false);
const failedPosters = ref(new Set<number>());
const trackId = computed(() => `cineclub-${props.section}-carousel`);
let observer: ResizeObserver | undefined;

function updateControls(): void {
    const element = track.value;
    canPrevious.value = !!element && element.scrollLeft > 2;
    canNext.value = !!element && element.scrollLeft + element.clientWidth < element.scrollWidth - 2;
}
function move(direction: number): void {
    const element = track.value;
    if (!element) return;
    element.scrollBy({ left: direction * element.clientWidth,
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}
function navigateCards(event: KeyboardEvent): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const buttons = Array.from(track.value?.querySelectorAll<HTMLButtonElement>('.cineclub-preview-card') ?? []);
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault();
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
        : Math.max(0, Math.min(buttons.length - 1, index + (event.key === 'ArrowRight' ? 1 : -1)));
    buttons[target]?.focus();
}
watch(() => props.films, async () => { await nextTick(); updateControls(); });
watch(track, element => { observer?.disconnect(); if (element) observer?.observe(element); updateControls(); });
onMounted(() => {
    if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(updateControls);
        if (track.value) observer.observe(track.value);
    }
    updateControls();
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
    <section class="cineclub-carousel" :aria-labelledby="`${trackId}-title`" :aria-busy="loading">
        <div class="cineclub-carousel-heading">
            <h2 :id="`${trackId}-title`">{{ title }} <span class="cineclub-section-count">{{ count }}</span></h2>
            <div class="cineclub-carousel-actions">
                <button :id="`cineclub-${section}-counter`" class="cineclub-see-all" type="button" @click="emit('expand')">
                    {{ t('seeAll', 'Vedi tutti') }} <span class="counter-number">{{ count }}</span>
                    <i class="fas fa-arrow-right" aria-hidden="true"></i>
                </button>
                <button class="cineclub-carousel-arrow" type="button" :aria-controls="trackId"
                    :aria-label="`${t('previous', 'Film precedenti')} — ${title}`" :disabled="!canPrevious" @click="move(-1)">
                    <i class="fas fa-chevron-left" aria-hidden="true"></i>
                </button>
                <button class="cineclub-carousel-arrow" type="button" :aria-controls="trackId"
                    :aria-label="`${t('next', 'Film successivi')} — ${title}`" :disabled="!canNext" @click="move(1)">
                    <i class="fas fa-chevron-right" aria-hidden="true"></i>
                </button>
            </div>
        </div>
        <p v-if="loading" class="cineclub-collection-message" role="status">{{ t('loading', 'Caricamento film…') }}</p>
        <div v-else-if="failed" class="cineclub-collection-message" role="alert">
            <p>{{ t('collectionError', 'Impossibile caricare questa raccolta.') }}</p>
            <button class="btn-secondary" type="button" @click="emit('retry')">{{ t('retry', 'Riprova') }}</button>
        </div>
        <p v-else-if="!films.length" class="cineclub-collection-message" role="status">
            {{ searching ? t('noResults', 'Nessun film trovato.') : section === 'da-vedere'
                ? t('noProposals', 'Nessuna proposta: cerca un film da proporre al club.')
                : t('noWatched', 'I film visti insieme compariranno qui.') }}
        </p>
        <div v-else :id="trackId" ref="track" class="cineclub-carousel-track" @scroll.passive="updateControls" @keydown="navigateCards">
            <button v-for="film in films" :key="film.tmdbId" class="cineclub-preview-card" type="button"
                :data-tmdb-id="film.tmdbId" @click="emit('openMovie', film.tmdbId)">
                <span class="cineclub-preview-poster">
                    <img v-if="film.posterPath && !failedPosters.has(film.tmdbId)" :src="cineClubPosterUrl(film.posterPath) ?? undefined"
                        alt="" loading="lazy" width="300" height="450" @error="failedPosters.add(film.tmdbId)">
                    <i v-else class="fas fa-film" aria-hidden="true"></i>
                </span>
                <span class="cineclub-preview-title">{{ film.title }}</span>
                <span class="cineclub-preview-meta">{{ film.subtitle }}</span>
            </button>
        </div>
    </section>
</template>

<style>
.cineclub-carousel{min-width:0;margin-bottom:32px}
.cineclub-carousel-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cineclub-carousel-arrow{width:44px;height:44px;display:grid;place-items:center;border:1px solid var(--border-2);border-radius:10px;background:var(--bg-2);color:var(--text-1);cursor:pointer}
.cineclub-carousel-arrow:disabled{opacity:.35;cursor:default}
.cineclub-carousel-track{--cineclub-visible:5.25;display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 16px * (var(--cineclub-visible) - 1)) / var(--cineclub-visible));gap:16px;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scroll-padding-inline:3px;padding:4px 3px 14px;scrollbar-width:thin}
.cineclub-preview-card{display:flex;flex-direction:column;gap:7px;min-width:0;padding:0;border:0;border-radius:10px;background:transparent;color:var(--text-1);text-align:left;font-family:var(--font-body);cursor:pointer;scroll-snap-align:start}
.cineclub-preview-poster{display:grid;place-items:center;width:100%;aspect-ratio:2/3;border:1px solid var(--border-1);border-radius:12px;background:var(--bg-2);overflow:hidden}
.cineclub-preview-poster img{display:block;width:100%;height:100%;object-fit:cover}
.cineclub-preview-poster>i{color:var(--accent-soft);font-size:2rem}
.cineclub-preview-title{font-weight:800;line-height:1.35;overflow-wrap:anywhere}
.cineclub-preview-meta{color:var(--text-2);font-size:var(--fs-sm);line-height:1.4;overflow-wrap:anywhere}
@media (max-width:1100px){.cineclub-carousel-track{--cineclub-visible:4.2}}
@media (max-width:680px){.cineclub-carousel-track{--cineclub-visible:2.2;gap:12px;grid-auto-columns:calc((100% - 12px * (var(--cineclub-visible) - 1)) / var(--cineclub-visible))}}
@media (prefers-reduced-motion:reduce){.cineclub-carousel-track{scroll-behavior:auto}}
.cineclub-carousel-arrow:focus-visible,.cineclub-preview-card:focus-visible{outline:2px solid var(--sand);outline-offset:2px}
</style>
