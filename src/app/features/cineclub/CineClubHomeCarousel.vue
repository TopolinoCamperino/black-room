<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { CineClubScreening } from '../../data/repositories/cineclub-calendar-types';
import type { CineClubDashboardMember, CineClubProposal } from '../../data/repositories/cineclub-repository';
import type { MovieDetailModel } from '../movies/movie.contract';
import { legacyI18n, posterUrl, tmdbImageUrl } from '../movies/movie-format';
import { useCineClubI18n } from './use-cineclub-i18n';
import CineClubScheduleButton from './CineClubScheduleButton.vue';
import { nextMovieScreening } from './cineclub-calendar-format';

const props = withDefaults(defineProps<{
    events: CineClubScreening[]; films: CineClubProposal[]; artwork?: Record<number, MovieDetailModel>;
    members?: CineClubDashboardMember[]; active?: boolean; pendingVote?: string | null; canSchedule?: boolean;
    autoplayEnabled?: boolean; compact?: boolean; label?: string;
    scheduledEvents?: CineClubScreening[]; scheduleLoading?: boolean; scheduleFailed?: boolean;
}>(), { artwork: () => ({}), members: () => [], active: true, pendingVote: null, canSchedule: true,
    autoplayEnabled: true, compact: false, label: '', scheduledEvents: () => [], scheduleLoading: false, scheduleFailed: false });
const emit = defineEmits<{
    openScreening: [id: string]; openMovie: [tmdbId: number]; vote: [film: CineClubProposal];
    scheduleMovie: [film: CineClubProposal]; visibleMovies: [tmdbIds: number[]];
}>();
type Slide = { key: string; kind: 'event'; item: CineClubScreening } | { key: string; kind: 'film'; item: CineClubProposal };
const t = useCineClubI18n();
const root = ref<HTMLElement | null>(null);
const slides = computed<Slide[]>(() => {
    const eventMovies = new Set(props.events.map(event => event.tmdbId));
    const films = props.films.filter(film => !eventMovies.has(film.tmdbId));
    const mixed: Slide[] = [];
    for (let i = 0; i < Math.max(props.events.length, films.length); i++) {
        const event = props.events[i]; const film = films[i];
        if (event) mixed.push({ key: `event:${event.id}`, kind: 'event', item: event });
        if (film) mixed.push({ key: `film:${film.id}`, kind: 'film', item: film });
    }
    return mixed;
});
const currentKey = ref('');
const index = computed(() => Math.max(0, slides.value.findIndex(slide => slide.key === currentKey.value)));
const current = computed(() => slides.value[index.value]);
const hovered = ref(false); const focused = ref(false); const visible = ref(true); const hidden = ref(false);
const mounted = ref(false); const reducedMotion = ref(false); const userPlaying = ref<boolean | null>(null);
const paused = computed(() => !(userPlaying.value ?? !reducedMotion.value));
const autoplay = computed(() => props.autoplayEnabled && mounted.value && props.active && slides.value.length > 1
    && !paused.value && visible.value && !hidden.value && !hovered.value && !focused.value);
const failedBackdrops = ref(new Set<string>());
const failedPosters = ref(new Set<string>());
let timer: ReturnType<typeof setTimeout> | undefined;
let observer: IntersectionObserver | undefined;
let observedRoot: HTMLElement | null = null;
let motionQuery: MediaQueryList | undefined;
let swipeStart: { x: number; y: number } | null = null;

function pointerDown(event: PointerEvent): void {
    swipeStart = event.pointerType === 'touch' ? { x: event.clientX, y: event.clientY } : null;
}
function pointerUp(event: PointerEvent): void {
    if (!swipeStart) return;
    const dx = event.clientX - swipeStart.x; const dy = event.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
}

watch(slides, (next, previous) => {
    if (next.some(slide => slide.key === currentKey.value)) return;
    const oldIndex = previous?.findIndex(slide => slide.key === currentKey.value) ?? 0;
    currentKey.value = next[Math.max(0, Math.min(oldIndex, next.length - 1))]?.key ?? '';
}, { immediate: true });
watch(() => props.active ? [current.value?.item.tmdbId, slides.value[(index.value + 1) % slides.value.length]?.item.tmdbId]
    .filter((id): id is number => id !== undefined).filter((id, i, ids) => ids.indexOf(id) === i).join(',') : '', ids => {
    if (ids) emit('visibleMovies', ids.split(',').map(Number));
}, { immediate: true });
function stopTimer(): void { if (timer !== undefined) clearTimeout(timer); timer = undefined; }
function restartTimer(): void {
    stopTimer();
    if (autoplay.value) timer = setTimeout(() => move(1), 6000);
}
watch([autoplay, currentKey], restartTimer);
function observeRoot(element: HTMLElement | null): void {
    if (!observer || element === observedRoot) return;
    if (observedRoot) observer.disconnect();
    observedRoot = element;
    visible.value = false;
    if (element) observer.observe(element);
}
watch(root, observeRoot);
function move(direction: number): void {
    if (slides.value.length < 2) return;
    currentKey.value = slides.value[(index.value + direction + slides.value.length) % slides.value.length]!.key;
}
function keyboard(event: KeyboardEvent): void {
    if ((event.target as HTMLElement).closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
    if (event.altKey || event.ctrlKey || event.metaKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault(); move(event.key === 'ArrowRight' ? 1 : -1);
}
function focusOut(event: FocusEvent): void { focused.value = !!event.relatedTarget && !!root.value?.contains(event.relatedTarget as Node); }
function leave(element: Element): void {
    element.setAttribute('inert', ''); element.setAttribute('aria-hidden', 'true');
    element.querySelectorAll('button').forEach(button => button.setAttribute('tabindex', '-1'));
}
function enter(element: Element): void {
    element.removeAttribute('inert'); element.removeAttribute('aria-hidden');
    element.querySelectorAll('button').forEach(button => button.removeAttribute('tabindex'));
}
function title(slide: Slide): string { return props.artwork[slide.item.tmdbId]?.title || slide.item.title; }
function backdrop(slide: Slide): string {
    const details = props.artwork[slide.item.tmdbId];
    const posterPath = slide.item.posterPath || details?.posterPath;
    return [tmdbImageUrl(details?.backdropPath, 'w1280'), posterPath ? posterUrl(posterPath) : '']
        .find(path => path && !failedBackdrops.value.has(path) && !failedPosters.value.has(path)) || '';
}
function poster(slide: Slide): string {
    const path = posterUrl(slide.item.posterPath || props.artwork[slide.item.tmdbId]?.posterPath);
    return failedPosters.value.has(path) ? posterUrl(null) : path;
}
function proposer(film: CineClubProposal): string {
    return props.members.find(member => member.userId === film.proposedBy)?.displayName || t('member', 'Membro');
}
function voteLabel(film: CineClubProposal): string {
    return film.myVote === 'like' ? t('removePreference', 'Rimuovi preferenza') : t('likeFor', 'Mi piace: {title}', { title: film.title });
}
function dateLabel(event: CineClubScreening): string {
    t('calendar.upcoming', 'Eventi programmati');
    return new Date(event.startsAt).toLocaleString(legacyI18n()?.getCurrentLanguage?.() === 'en' ? 'en-GB' : 'it-IT', {
        timeZone: event.timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short'
    });
}
function responseLabel(event: CineClubScreening): string {
    return event.myResponse === 'pending' && !event.myRespondedAt ? t('calendar.awaiting', 'In attesa')
        : t(`calendar.${event.myResponse}`, { accepted: 'Partecipo', pending: 'Neutro', declined: 'Non partecipo' }[event.myResponse]);
}
function visibilityChanged(): void { hidden.value = document.hidden; }
function motionChanged(): void { reducedMotion.value = motionQuery?.matches ?? false; }
onMounted(() => {
    hidden.value = document.hidden;
    motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    motionChanged(); motionQuery?.addEventListener?.('change', motionChanged);
    document.addEventListener('visibilitychange', visibilityChanged);
    if (typeof IntersectionObserver !== 'undefined') {
        visible.value = false;
        observer = new IntersectionObserver(entries => { visible.value = entries.some(entry => entry.isIntersecting); }, { threshold: .15 });
        observeRoot(root.value);
    }
    mounted.value = true;
});
onBeforeUnmount(() => {
    stopTimer(); observer?.disconnect();
    document.removeEventListener('visibilitychange', visibilityChanged);
    motionQuery?.removeEventListener?.('change', motionChanged);
});
</script>

<template>
    <section v-if="current" ref="root" class="club-home-carousel" :class="{ 'club-home-compact': compact }" data-testid="cineclub-home-carousel"
        :aria-label="label || t('homeCarousel.title', 'In primo piano')" tabindex="0" @keydown="keyboard"
        @mouseenter="hovered = true" @mouseleave="hovered = false" @focusin="focused = true" @focusout="focusOut">
        <div class="club-home-stage" :aria-live="autoplay ? 'off' : 'polite'"
            @pointerdown="pointerDown" @pointerup="pointerUp" @pointercancel="swipeStart = null">
            <Transition name="club-home-slide" @before-leave="leave" @before-enter="enter">
                <article :key="current.key" class="club-home-slide" :data-slide-key="current.key"
                    :data-upcoming-screening="current.kind === 'event' ? current.item.id : undefined"
                    :data-proposal-id="current.kind === 'film' ? current.item.id : undefined"
                    role="group" :aria-label="t('homeCarousel.position', '{current} / {total}', { current: index + 1, total: slides.length })">
                    <img v-if="backdrop(current)" class="club-home-backdrop" :src="backdrop(current)" alt="" decoding="async"
                        @error="failedBackdrops.add(backdrop(current))">
                    <div class="club-home-copy">
                        <span class="club-home-kind" :class="`club-home-kind-${current.kind}`">
                            <i :class="current.kind === 'event' ? 'fas fa-calendar-alt' : 'fas fa-bookmark'" aria-hidden="true"></i>
                            {{ current.kind === 'event' ? t('homeCarousel.event', 'Evento') : t('toWatch', 'Da vedere') }}
                        </span>
                        <h3>{{ title(current) }}</h3>
                        <template v-if="current.kind === 'event'">
                            <p class="club-home-date"><time :datetime="current.item.startsAt">{{ dateLabel(current.item) }}</time></p>
                            <p v-if="current.item.location" class="club-home-meta"><i class="fas fa-location-dot" aria-hidden="true"></i>{{ current.item.location }}</p>
                            <p class="club-home-response" :data-response="current.item.myResponse">{{ t('calendar.yourResponse', 'La tua risposta') }}: <strong>{{ responseLabel(current.item) }}</strong></p>
                            <div class="club-home-actions"><button class="club-home-event-action" type="button" @click="emit('openScreening', current.item.id)">
                                {{ t('homeCarousel.eventDetails', 'Dettagli evento') }}<i class="fas fa-arrow-right" aria-hidden="true"></i>
                            </button></div>
                        </template>
                        <template v-else>
                            <p class="club-home-meta">{{ t('proposedBy', 'Proposto da {name}', { name: proposer(current.item) }) }}</p>
                            <p class="club-home-meta club-home-preferences"><i class="fas fa-thumbs-up" aria-hidden="true"></i>{{ t('preferences', '{count} preferenze', { count: current.item.votes.like }) }}</p>
                            <div class="club-home-actions">
                                <button class="club-home-vote club-home-icon" type="button" :aria-label="voteLabel(current.item)" :title="voteLabel(current.item)"
                                    :aria-pressed="current.item.myVote === 'like'" :disabled="!!pendingVote" :aria-busy="pendingVote === current.item.id" @click="emit('vote', current.item)"><i class="fas fa-thumbs-up" aria-hidden="true"></i></button>
                                <CineClubScheduleButton v-if="canSchedule" class="club-home-schedule club-home-icon" :film="current.item" icon-only
                                    :event="nextMovieScreening(scheduledEvents, current.item.tmdbId)" :loading="scheduleLoading" :failed="scheduleFailed"
                                    @schedule="emit('scheduleMovie', $event)" @open-screening="emit('openScreening', $event)" />
                                <button class="club-home-details" type="button" @click="emit('openMovie', current.item.tmdbId)">{{ t('homeCarousel.filmDetails', 'Dettagli film') }}<i class="fas fa-arrow-right" aria-hidden="true"></i></button>
                            </div>
                        </template>
                    </div>
                    <img class="club-home-poster" :src="poster(current)" alt="" width="200" height="300" decoding="async" @error="failedPosters.add(poster(current))">
                </article>
            </Transition>
        </div>
        <div class="club-home-navigation">
            <div class="club-home-thumbnails" :aria-label="label || t('homeCarousel.title', 'In primo piano')">
                <button v-for="slide in slides" :key="slide.key" class="club-home-thumbnail" type="button" :data-slide-target="slide.key"
                    :aria-current="slide.key === currentKey ? 'true' : undefined" :aria-label="t('homeCarousel.goTo', 'Vai a {title}', { title: title(slide) })"
                    :title="`${slide.kind === 'event' ? t('homeCarousel.event', 'Evento') : t('toWatch', 'Da vedere')}: ${title(slide)}`" @click="currentKey = slide.key">
                    <img :src="poster(slide)" alt="" width="28" height="42" loading="lazy" @error="failedPosters.add(poster(slide))">
                    <i :class="slide.kind === 'event' ? 'fas fa-calendar-alt' : 'fas fa-bookmark'" :data-kind="slide.kind" aria-hidden="true"></i>
                </button>
            </div>
            <div class="club-home-controls">
                <button class="club-home-icon" type="button" :disabled="slides.length <= 1" :aria-label="t('homeCarousel.previous', 'Precedente')" @click="move(-1)"><i class="fas fa-chevron-left" aria-hidden="true"></i></button>
                <span class="club-home-position">{{ t('homeCarousel.position', '{current} / {total}', { current: index + 1, total: slides.length }) }}</span>
                <button class="club-home-icon" type="button" :disabled="slides.length <= 1" :aria-label="t('homeCarousel.next', 'Successivo')" @click="move(1)"><i class="fas fa-chevron-right" aria-hidden="true"></i></button>
                <button v-if="autoplayEnabled" class="club-home-icon club-home-playback" type="button" :disabled="slides.length <= 1" :aria-label="paused ? t('homeCarousel.play', 'Riprendi') : t('homeCarousel.pause', 'Pausa')"
                    @click="userPlaying = paused"><i :class="paused ? 'fas fa-play' : 'fas fa-pause'" aria-hidden="true"></i></button>
            </div>
        </div>
    </section>
</template>

<style scoped>
.club-home-carousel { min-width: 0; color: var(--text-primary); background: var(--bg-1, #020a0d); border: 1px solid var(--border-1); border-radius: 16px; overflow: hidden; }
.club-home-stage { position: relative; overflow: hidden; isolation: isolate; touch-action: pan-y; }
.club-home-slide { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) 200px; align-items: center; gap: 40px; min-height: 370px; padding: 32px 48px; isolation: isolate; }
.club-home-backdrop { position: absolute; inset: 0; z-index: -2; width: 100%; height: 100%; object-fit: cover; opacity: .38; pointer-events: none; }
.club-home-slide::before { position: absolute; inset: 0; z-index: -1; content: ''; background: linear-gradient(90deg, #020a0d 2%, rgb(2 10 13 / .94) 35%, rgb(2 10 13 / .54) 100%); pointer-events: none; }
.club-home-copy { min-width: 0; max-width: 660px; }
.club-home-kind { display: inline-flex; align-items: center; gap: 8px; padding: 5px 10px; border: 1px solid; border-radius: 6px; font-size: .8125rem; font-weight: 800; line-height: 1.4; }
.club-home-kind-event { color: var(--action-club-text); border-color: var(--action-club-border); background: var(--action-club-bg); }
.club-home-kind-film { color: var(--status-watchlist-text); border-color: var(--status-watchlist-border); background: var(--status-watchlist-bg); }
.club-home-copy h3 { margin: 20px 0 16px; font: 400 clamp(2rem, 4vw, 3.75rem)/1.06 var(--font-editorial, 'Newsreader', serif); letter-spacing: -.025em; text-wrap: balance; overflow-wrap: anywhere; }
.club-home-date { margin: 0 0 8px; color: var(--action-club-text); font-weight: 800; font-size: .9375rem; line-height: 1.6; }
.club-home-meta { display: flex; align-items: baseline; gap: 8px; margin: 8px 0 0; color: var(--text-secondary); font-size: .9375rem; line-height: 1.5; overflow-wrap: anywhere; }
.club-home-meta i { flex-shrink: 0; }
.club-home-preferences i { color: var(--sand, #c5ae89); }
.club-home-response { margin: 12px 0 0; color: var(--text-secondary); font-size: .875rem; line-height: 1.5; }
.club-home-response strong { color: var(--text-primary); }
.club-home-response[data-response=accepted] strong { color: var(--status-watched-text); }
.club-home-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 24px; }
.club-home-carousel button { font-family: var(--font-body, 'Nunito', sans-serif); cursor: pointer; }
.club-home-icon { display: inline-grid; place-items: center; width: 44px; min-width: 44px; height: 44px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--text-primary); }
.club-home-carousel i { font-size: 16px; }
.club-home-kind i { font-size: 13px; }
.club-home-vote { color: var(--sand, #c5ae89); border: 1px solid var(--sand, #c5ae89); background: rgb(197 174 137 / .08); }
.club-home-vote[aria-pressed=true] { background: var(--sand, #c5ae89); color: #020a0d; }
.club-home-schedule { color: var(--action-club-text); border: 1px solid var(--action-club-border); background: var(--action-club-bg); }
.club-home-event-action, .club-home-details { display: inline-flex; align-items: center; justify-content: center; gap: 12px; min-height: 44px; padding: 10px 16px; border: 1px solid var(--action-club-border); border-radius: 8px; background: var(--action-club-bg); color: var(--action-club-text); font-size: .875rem; font-weight: 800; line-height: 1.4; }
.club-home-details { border-color: transparent; background: transparent; color: var(--text-primary); }
.club-home-poster { display: block; width: 200px; height: 300px; object-fit: cover; border-radius: 8px; background: var(--bg-2); box-shadow: 0 12px 28px rgb(0 0 0 / .35); }
.club-home-navigation { display: flex; justify-content: space-between; align-items: center; gap: 24px; padding: 12px 24px; border-top: 1px solid var(--border-1); }
.club-home-thumbnails { display: flex; gap: 4px; min-width: 0; overflow-x: auto; padding: 4px; scrollbar-width: thin; scrollbar-color: var(--sand) transparent; }
.club-home-thumbnail { position: relative; flex: 0 0 44px; display: grid; place-items: center; width: 44px; height: 56px; padding: 4px; border: 1px solid transparent; border-radius: 6px; color: var(--text-primary); background: transparent; opacity: .56; }
.club-home-thumbnail[aria-current=true] { opacity: 1; border-color: var(--sand, #c5ae89); }
.club-home-thumbnail img { width: 28px; height: 42px; object-fit: cover; border-radius: 3px; }
.club-home-thumbnail i { position: absolute; bottom: 1px; right: 0; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 4px; font-size: 10px; background: var(--status-watchlist-bg); color: var(--status-watchlist-text); }
.club-home-thumbnail i[data-kind=event] { background: var(--action-club-bg); color: var(--action-club-text); }
.club-home-controls { display: flex; flex-shrink: 0; align-items: center; gap: 2px; }
.club-home-position { min-width: 50px; color: var(--text-secondary); text-align: center; font-size: .8125rem; font-variant-numeric: tabular-nums; }
.club-home-playback { margin-left: 8px; }
.club-home-carousel button:disabled { opacity: .35; cursor: default; }
.club-home-carousel:focus-visible, .club-home-carousel button:focus-visible { outline: 2px solid var(--sand, #c5ae89); outline-offset: -3px; }
.club-home-carousel button { transition: transform 140ms var(--ease-out), opacity 140ms var(--ease-out); }
.club-home-carousel button:active:not(:disabled) { transform: scale(.96); }
@media (hover: hover) and (pointer: fine) {
    .club-home-icon:hover:not(:disabled), .club-home-details:hover { background: var(--bg-3); }
    .club-home-vote[aria-pressed=true]:hover:not(:disabled) { background: var(--sand-soft, #c5ae89); }
    .club-home-event-action:hover, .club-home-schedule:hover { background: var(--action-club-hover); }
    .club-home-thumbnail:hover { opacity: 1; }
}
.club-home-slide-enter-active, .club-home-slide-leave-active { transition: opacity 220ms var(--ease-out), transform 220ms var(--ease-out); }
.club-home-slide-leave-active { position: absolute; inset: 0; pointer-events: none; }
.club-home-slide-enter-from { opacity: 0; transform: translateX(12px); }
.club-home-slide-leave-to { opacity: 0; transform: translateX(-12px); }
.club-home-compact .club-home-slide { grid-template-columns: minmax(0, 1fr) 110px; gap: 20px; min-height: 310px; padding: 24px; }
.club-home-compact .club-home-poster { width: 110px; height: 165px; }
.club-home-compact .club-home-copy h3 { font-size: clamp(1.75rem, 2.5vw, 2.5rem); }
.club-home-compact .club-home-navigation { gap: 8px; padding: 8px 12px; }
.club-home-compact .club-home-actions { gap: 4px; margin-top: 20px; }
.club-home-compact .club-home-details { padding-inline: 8px; }
@media (max-width: 760px) {
    .club-home-slide { grid-template-columns: minmax(0, 1fr) 140px; gap: 24px; padding: 28px; }
    .club-home-poster { width: 140px; height: 210px; }
    .club-home-copy h3 { font-size: 2.5rem; }
    .club-home-navigation { gap: 12px; padding-inline: 16px; }
}
@media (max-width: 520px) {
    .club-home-slide { grid-template-columns: minmax(0, 1fr) 72px; align-items: start; gap: 16px; min-height: 400px; padding: 20px; }
    .club-home-poster { width: 72px; height: 108px; }
    .club-home-copy h3 { margin: 16px 0 12px; font-size: 1.75rem; }
    .club-home-actions { margin-top: 18px; }
    .club-home-slide::before { background: linear-gradient(0deg, #020a0d 2%, rgb(2 10 13 / .94) 50%, rgb(2 10 13 / .4) 100%); }
    .club-home-navigation { gap: 8px; padding: 8px; }
    .club-home-thumbnails { flex: 1; }
    .club-home-date, .club-home-meta { font-size: .875rem; }
    .club-home-compact .club-home-slide { grid-template-columns: minmax(0, 1fr) 64px; gap: 12px; padding: 20px; }
    .club-home-compact .club-home-poster { width: 64px; height: 96px; }
    .club-home-compact .club-home-copy h3 { font-size: 1.75rem; }
    .club-home-compact .club-home-navigation { flex-wrap: wrap; }
    .club-home-compact .club-home-controls { margin-left: auto; }
}
@media (prefers-reduced-motion: reduce) {
    .club-home-carousel button { transition: none; }
    .club-home-slide-enter-active, .club-home-slide-leave-active { transition: opacity 100ms linear; }
    .club-home-slide-enter-from, .club-home-slide-leave-to { transform: none; }
}
</style>
