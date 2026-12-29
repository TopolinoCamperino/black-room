<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { CineClubDashboard, CineClubProposal, CineClubWatchedFilm } from '../../data/repositories/cineclub-repository';
import { CINECLUB_MOVIE_LOCALIZER, type CineClubDataSource, type CineClubSection } from './cineclub.contract';
import { formatCineClubDate, formatCineClubRating } from './cineclub-format';
import { gridPosterUrl, legacyI18n, MOVIE_POSTER_PLACEHOLDER } from '../movies/movie-format';
import type { MovieMetadataPatch } from '../movies/movie.contract';
import { useCineClubI18n } from './use-cineclub-i18n';
import CineClubScheduleButton from './CineClubScheduleButton.vue';
import CineClubStatisticsPage from './CineClubStatisticsPage.vue';
import CineClubStatsOverview from './CineClubStatsOverview.vue';
import { nextMovieScreening } from './cineclub-calendar-format';
import { useScheduledMovies } from './use-scheduled-movies';
import { CINECLUB_CALENDAR_CHANGED_EVENT, type CineClubScreening } from '../../data/repositories/cineclub-calendar-types';

const props = withDefaults(defineProps<{ dataSource: CineClubDataSource; active?: boolean; showStatistics?: boolean }>(), { active: true });
const emit = defineEmits<{
    navigate: [section: CineClubSection]; openMovie: [tmdbId: number]; openRatings: [tmdbId: number];
    scheduleMovie: [film: CineClubProposal]; openScreening: [id: string];
}>();
const t = useCineClubI18n();
const { events: scheduledEvents, loading: scheduleLoading, failed: scheduleFailed, load: loadSchedules } = useScheduledMovies(() => props.dataSource.calendar);
const localizeMovies = inject(CINECLUB_MOVIE_LOCALIZER, null);
const dashboard = ref<CineClubDashboard>({ members: [], topFilms: [], daVedereCount: 0, vistiCount: 0 });
const proposals = ref<CineClubProposal[]>([]);
const watched = ref<CineClubWatchedFilm[]>([]);
const screenings = ref<CineClubScreening[]>([]);
const now = ref(Date.now());
const loading = ref(true);
const failures = ref({ dashboard: false, proposals: false, watched: false, screenings: false });
const pendingVote = ref<string | null>(null);
const voteFailed = ref(false);
const artwork = ref<Record<number, MovieMetadataPatch>>({});
const language = ref(legacyI18n()?.getCurrentLanguage?.() || 'it');
let artworkLanguage = language.value;
let disposed = false;
function upcomingScreenings(events: CineClubScreening[], timestamp: number): CineClubScreening[] {
    return events.filter(event => event.status === 'scheduled' && Date.parse(event.startsAt) > timestamp)
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id));
}
function compareProposals(a: CineClubProposal, b: CineClubProposal): number {
    return b.votes.like - a.votes.like || a.title.localeCompare(b.title);
}
const upcoming = computed(() => upcomingScreenings(screenings.value, now.value));
const proposalCards = computed(() => [...proposals.value].sort(compareProposals));
const ranking = computed(() => [...watched.value].filter(film => film.avgRating !== null && film.ratingCount > 0)
    .sort((a, b) => b.avgRating! - a.avgRating! || b.ratingCount - a.ratingCount || a.title.localeCompare(b.title)));
const latestWatched = computed(() => watched.value[0] ?? null);
const metrics = computed(() => {
    const votes = ranking.value.reduce((sum, film) => sum + film.ratingCount, 0);
    const total = ranking.value.reduce((sum, film) => sum + film.avgRating! * film.ratingCount, 0);
    return [
        { label: t('watchedTogether', 'Visti insieme'), value: failures.value.watched ? '—' : watched.value.length },
        { label: t('averageRating', 'Voto medio del club'), value: failures.value.watched ? '—' : formatCineClubRating(votes ? total / votes : null) },
        { label: t('clubMembers', 'Membri del club'), value: failures.value.dashboard ? '—' : dashboard.value.members.length }
    ];
});

function movieTitle(movie: { tmdbId: number; title: string }): string {
    return artwork.value[movie.tmdbId]?.title || movie.title;
}
function artworkUrl(movie: { tmdbId: number; posterPath: string | null }): string {
    return gridPosterUrl(artwork.value[movie.tmdbId]?.posterPath || movie.posterPath);
}
function fallbackPoster(event: Event): void {
    const image = event.currentTarget as HTMLImageElement;
    if (image.getAttribute('src') !== MOVIE_POSTER_PLACEHOLDER) image.src = MOVIE_POSTER_PLACEHOLDER;
}
function ticketDate(event: CineClubScreening, options: Intl.DateTimeFormatOptions): string {
    return new Date(event.startsAt).toLocaleString(language.value === 'en' ? 'en-GB' : 'it-IT', { ...options, timeZone: event.timeZone });
}
let pendingLoad: Promise<void> | null = null;

async function loadArtwork(movies: Array<{ tmdbId: number; title: string; posterPath: string | null }>, locale: string) {
    const previous = artworkLanguage === locale ? artwork.value : {};
    const missing = movies.filter(movie => !previous[movie.tmdbId]);
    if (!localizeMovies || !missing.length) return previous;
    const patches = await localizeMovies(missing.map(movie => ({
        id: movie.tmdbId, title: movie.title, posterPath: movie.posterPath
    })), locale).catch(() => []);
    return { ...previous, ...Object.fromEntries(patches.map(patch => [patch.id, patch])) };
}

function load(silent = false): Promise<void> {
    if (pendingLoad) return pendingLoad;
    if (!silent) loading.value = true;
    pendingLoad = (async () => {
        const results = await Promise.allSettled([props.dataSource.getDashboard(), props.dataSource.getProposals(), props.dataSource.getWatchedFilms(),
            props.dataSource.calendar?.getUpcomingScreenings() ?? Promise.resolve([])]);
        if (disposed) return;
        const nextProposals = results[1].status === 'fulfilled' ? results[1].value : proposals.value;
        const nextWatched = results[2].status === 'fulfilled' ? results[2].value : watched.value;
        const nextScreenings = results[3].status === 'fulfilled' ? results[3].value : screenings.value;
        const timestamp = Date.now();
        const movies = [
            ...upcomingScreenings(nextScreenings, timestamp),
            ...[...nextProposals].sort(compareProposals).slice(0, 8),
            ...nextWatched.slice(0, 1)
        ];
        const moviesById = new Map(movies.map(movie => [movie.tmdbId, movie]));
        const schedules = loadSchedules(nextProposals.map(film => film.tmdbId));
        let locale: string;
        let nextArtwork: Record<number, MovieMetadataPatch>;
        do {
            locale = language.value;
            [nextArtwork] = await Promise.all([loadArtwork([...moviesById.values()], locale), schedules]);
        } while (!disposed && locale !== language.value);
        if (disposed) return;

        failures.value = { dashboard: results[0].status === 'rejected', proposals: results[1].status === 'rejected', watched: results[2].status === 'rejected', screenings: results[3].status === 'rejected' };
        if (results[0].status === 'fulfilled') dashboard.value = results[0].value;
        proposals.value = nextProposals;
        watched.value = nextWatched;
        screenings.value = nextScreenings;
        artwork.value = nextArtwork;
        artworkLanguage = locale;
        now.value = Date.now();
    })().finally(() => { loading.value = false; pendingLoad = null; });
    return pendingLoad;
}
async function vote(film: CineClubProposal): Promise<void> {
    if (pendingVote.value) return;
    pendingVote.value = film.id;
    voteFailed.value = false;
    try {
        if (film.myVote === 'like') await props.dataSource.removeVote(film.id);
        else await props.dataSource.vote({ proposal_id: film.id, vote_type: 'like' });
        void window.cineclubMembership?.refreshProposalLikes?.().catch(console.warn);
        if (pendingLoad) await pendingLoad;
        if (!disposed) await load(true);
    } catch { voteFailed.value = true; }
    finally { pendingVote.value = null; }
}
function languageChanged(): void {
    const locale = legacyI18n()?.getCurrentLanguage?.() || 'it';
    if (locale === language.value) return;
    language.value = locale;
    void load(true);
}
defineExpose({ load });
let refreshTimer: ReturnType<typeof setInterval> | undefined;
function refreshVisible(): void { if (props.active && !document.hidden) void load(true); }
function calendarChanged(): void { if (props.active && !document.hidden) void load(true); }
onMounted(() => {
    void load();
    refreshTimer = setInterval(refreshVisible, 30_000);
    document.addEventListener('visibilitychange', refreshVisible);
    document.addEventListener('cineclubFilmChanged', refreshVisible);
    window.addEventListener(CINECLUB_CALENDAR_CHANGED_EVENT, calendarChanged);
    legacyI18n()?.addListener?.(languageChanged);
});
onBeforeUnmount(() => {
    disposed = true;
    clearInterval(refreshTimer);
    document.removeEventListener('visibilitychange', refreshVisible);
    document.removeEventListener('cineclubFilmChanged', refreshVisible);
    window.removeEventListener(CINECLUB_CALENDAR_CHANGED_EVENT, calendarChanged);
    legacyI18n()?.removeListener?.(languageChanged);
});
watch(() => props.active, active => { if (active) void load(true); });
</script>

<template>
    <div class="cineclub-dashboard-page club-box-office" data-testid="cineclub-dashboard">
        <p v-if="loading" class="cineclub-collection-message" role="status">{{ t('loading', 'Caricamento...') }}</p>
        <CineClubStatisticsPage v-else-if="showStatistics" :ranking="ranking" :failed="failures.watched" :members-failed="failures.dashboard"
            @open-ratings="emit('openRatings', $event)" @retry="load(true)">
            <CineClubStatsOverview :metrics="metrics" />
        </CineClubStatisticsPage>
        <div v-if="!loading" v-show="!showStatistics">
            <section class="club-overview-events" aria-labelledby="club-events-title">
                <div class="cineclub-carousel-heading">
                    <h2 id="club-events-title">{{ t('calendar.upcoming', 'Eventi programmati') }}</h2>
                    <button v-if="dataSource.calendar" class="cineclub-see-all" type="button" @click="emit('navigate', 'calendario')">
                        {{ t('calendar.tab', 'Calendario') }}<i class="fas fa-arrow-right" aria-hidden="true"></i>
                    </button>
                </div>
                <div v-if="failures.screenings" class="cineclub-collection-message" role="alert" data-testid="cineclub-upcoming-error">
                    <p>{{ t('calendar.loadError', 'Impossibile caricare le proiezioni. Riprova.') }}</p>
                    <button class="btn-secondary" type="button" @click="load()">{{ t('retry', 'Riprova') }}</button>
                </div>
                <div v-if="upcoming.length" class="club-ticket-grid">
                    <button v-for="event in upcoming" :key="event.id" class="club-event-ticket" type="button"
                        :data-upcoming-screening="event.id" @click="emit('openScreening', event.id)">
                        <time class="club-ticket-date" :datetime="event.startsAt">
                            <strong>{{ ticketDate(event, { day: 'numeric' }) }}</strong>
                            <span>{{ ticketDate(event, { month: 'short' }) }}</span>
                        </time>
                        <span class="club-ticket-film">
                            <img :src="artworkUrl(event)" alt="" width="31" height="46" loading="lazy" decoding="async" @error="fallbackPoster">
                            <span class="club-ticket-copy">
                                <strong>{{ movieTitle(event) }}</strong>
                                <span>{{ ticketDate(event, { hour: '2-digit', minute: '2-digit' }) }}<template v-if="event.location"> · {{ event.location }}</template></span>
                            </span>
                        </span>
                        <i class="fas fa-arrow-right" aria-hidden="true"></i>
                    </button>
                </div>
                <p v-else-if="!failures.screenings" class="cineclub-collection-message" role="status">
                    {{ t('homeCarousel.noEvents', 'Nessun evento in programma. Calendarizza un film da vedere per organizzare la prossima visione.') }}
                </p>
            </section>
            <div class="club-overview-columns">
                <section class="club-overview-watchlist" aria-labelledby="club-watchlist-title">
                    <div class="cineclub-carousel-heading">
                        <h2 id="club-watchlist-title"><i class="fas fa-bookmark" aria-hidden="true"></i>{{ t('toWatch', 'Da vedere') }}</h2>
                        <button id="cineclub-da-vedere-counter" class="cineclub-see-all" type="button" @click="emit('navigate', 'da-vedere')">
                            {{ t('seeAll', 'Vedi tutti') }}<i class="fas fa-arrow-right" aria-hidden="true"></i>
                        </button>
                    </div>
                    <div v-if="failures.proposals" class="cineclub-collection-message" role="alert">
                        <p>{{ t('loadingError', 'Impossibile caricare i film del club.') }}</p>
                        <button class="btn-secondary" type="button" @click="load()">{{ t('retry', 'Riprova') }}</button>
                    </div>
                    <div v-if="proposalCards.length" class="club-queue">
                        <div class="club-queue-header">
                            <span><i class="fas fa-thumbs-up" aria-hidden="true"></i> {{ t('mostPreferences', 'Più preferenze') }}</span>
                            <span>{{ t('filmCount', '{count} film', { count: proposalCards.length }) }}</span>
                        </div>
                        <div class="club-queue-scroll" tabindex="0" role="region" aria-labelledby="club-watchlist-title" :aria-busy="!!pendingVote">
                            <ul class="club-queue-list">
                                <li v-for="film in proposalCards" :key="film.id" class="club-queue-row" :data-proposal-id="film.id">
                                    <button class="club-queue-film" type="button" @click="emit('openMovie', film.tmdbId)">
                                        <img :src="artworkUrl(film)" alt="" width="31" height="46" loading="lazy" decoding="async" @error="fallbackPoster">
                                        <span><strong>{{ movieTitle(film) }}</strong><small v-if="artwork[film.tmdbId]?.year">{{ artwork[film.tmdbId].year }}</small></span>
                                    </button>
                                    <button type="button" class="club-queue-action club-home-vote" data-vote-type="like"
                                        :aria-pressed="film.myVote === 'like'" :aria-disabled="pendingVote ? 'true' : undefined"
                                        :aria-label="film.myVote === 'like' ? t('removePreference', 'Rimuovi preferenza') + ': ' + movieTitle(film) : t('likeFor', 'Mi piace: {title}', { title: movieTitle(film) })"
                                        :title="t('preferences', '{count} preferenze', { count: film.votes.like })" @click="vote(film)">
                                        <i class="fas fa-thumbs-up" aria-hidden="true"></i>{{ film.votes.like }}
                                    </button>
                                    <CineClubScheduleButton v-if="dataSource.calendar" class="club-queue-action club-home-schedule" :film="film"
                                        :event="nextMovieScreening(scheduledEvents, film.tmdbId, now)" :loading="scheduleLoading" :failed="scheduleFailed" icon-only
                                        @schedule="emit('scheduleMovie', $event)" @open-screening="emit('openScreening', $event)" />
                                </li>
                            </ul>
                        </div>
                        <div class="club-queue-guide">
                            <span><i class="fas fa-thumbs-up" aria-hidden="true"></i> {{ t('like', 'Mi piace') }}</span>
                            <span v-if="dataSource.calendar"><i class="fas fa-calendar-plus" aria-hidden="true"></i> {{ t('calendar.schedule', 'Calendarizza') }}</span>
                        </div>
                    </div>
                    <p v-else-if="!failures.proposals" class="cineclub-collection-message" role="status">{{ t('noProposals', 'Nessuna proposta: cerca un film da proporre al club.') }}</p>
                    <p v-if="voteFailed" class="cineclub-collection-message" role="alert">{{ t('voteError', 'Impossibile salvare il voto. Riprova.') }}</p>
                </section>
                <div class="club-overview-side">
                    <section aria-labelledby="club-watched-title">
                        <div class="cineclub-carousel-heading">
                            <h2 id="club-watched-title"><i class="fas fa-eye" aria-hidden="true"></i>{{ t('watchedTogether', 'Visti insieme') }}</h2>
                            <button id="cineclub-visti-counter" class="cineclub-see-all" type="button" @click="emit('navigate', 'visti')">
                                {{ t('seeAll', 'Vedi tutti') }}<i class="fas fa-arrow-right" aria-hidden="true"></i>
                            </button>
                        </div>
                        <div v-if="failures.watched" class="cineclub-collection-message" role="alert">
                            <p>{{ t('watchedError', 'Impossibile caricare i film visti.') }}</p>
                            <button class="btn-secondary" type="button" @click="load()">{{ t('retry', 'Riprova') }}</button>
                        </div>
                        <div v-if="latestWatched" class="club-overview-card">
                            <button class="club-queue-film club-last-watched" type="button" @click="emit('openMovie', latestWatched.tmdbId)">
                                <img :src="artworkUrl(latestWatched)" alt="" width="31" height="46" loading="lazy" decoding="async" @error="fallbackPoster">
                                <span><strong>{{ movieTitle(latestWatched) }}</strong><small v-if="latestWatched.watchDate">{{ formatCineClubDate(latestWatched.watchDate, true) }}</small></span>
                            </button>
                        </div>
                        <p v-else-if="!failures.watched" class="cineclub-collection-message" role="status">{{ t('noWatchedFilms', 'Nessun film visto insieme.') }}</p>
                    </section>
                    <section aria-labelledby="club-stats-title">
                        <div class="cineclub-carousel-heading">
                            <h2 id="club-stats-title"><i class="fas fa-chart-column" aria-hidden="true"></i>{{ t('statistics', 'Statistiche') }}</h2>
                            <button class="cineclub-see-all" type="button" @click="emit('navigate', 'statistiche')">
                                {{ t('openStatistics', 'Apri statistiche') }}<i class="fas fa-arrow-right" aria-hidden="true"></i>
                            </button>
                        </div>
                        <div class="club-overview-card">
                            <CineClubStatsOverview :metrics="metrics" />
                            <p class="club-stats-hint">{{ t('homeCarousel.ranking', 'Classifica generale') }}</p>
                        </div>
                        <div v-if="failures.dashboard" class="cineclub-collection-message" role="alert" data-testid="cineclub-dashboard-error">
                            <p>{{ t('membersError', 'Impossibile caricare i membri del club. Riprova.') }}</p>
                            <button class="btn-secondary" type="button" @click="load()">{{ t('retry', 'Riprova') }}</button>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    </div>
</template>

<style scoped>
.club-box-office {
    container-type: inline-size;
    --ticket-panel: color-mix(in srgb, var(--sand) 12%, var(--bg-1));
    --ticket-line: color-mix(in srgb, var(--sand) 32%, var(--bg-2));
    --home-gap: clamp(16px, 1.65cqi, 24px);
    --home-inset: clamp(8px, .75cqi, 11px);
    --home-title-size: clamp(.875rem, calc(.85rem + .1cqi), .9375rem);
    --home-meta-size: clamp(.8125rem, calc(.76rem + .1cqi), .875rem);
    --home-poster-width: clamp(32px, 2.6cqi, 36px);
    --home-ticket-height: clamp(72px, 5.55cqi, 80px);
    --home-row-height: clamp(60px, 4.7cqi, 68px);
}
.club-overview-columns { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: var(--home-gap); margin-top: var(--home-gap); }
.club-overview-side { display: grid; gap: clamp(16px, 1.4cqi, 20px); align-content: start; min-width: 0; }
.club-box-office .cineclub-carousel-heading { min-height: 44px; margin-bottom: var(--sp-2); }
.club-box-office .cineclub-carousel-heading h2 { font-size: clamp(var(--fs-xl), calc(1.25rem + .45cqi), 1.65rem); }
.club-box-office .cineclub-carousel-heading h2 i { color: var(--sand-soft); font-size: .6em; }
.club-box-office .cineclub-see-all { font-size: var(--home-title-size); }
.club-box-office .cineclub-collection-message { min-height: 72px; margin-bottom: var(--sp-2); }
.club-ticket-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--home-inset); max-height: calc(2 * var(--home-ticket-height) + 3 * var(--home-inset) + 2px); overflow-y: auto; padding: var(--home-inset); }
.club-ticket-grid, .club-queue, .club-overview-card { border: 1px solid var(--ticket-line); border-radius: var(--r-md); background: var(--ticket-panel); }
.club-event-ticket { display: grid; grid-template-columns: clamp(55px, 4.45cqi, 64px) minmax(0, 1fr) auto; align-items: center; gap: clamp(10px, .9cqi, 13px); min-height: var(--home-ticket-height); padding: 0 var(--sp-3) 0 0; border-radius: var(--r-sm); background: var(--sand-soft); color: var(--text-on-accent); text-align: left; }
.club-event-ticket:nth-child(even) { background: var(--sand); }
.club-event-ticket:hover { filter: brightness(1.09); }
.club-ticket-date { display: grid; align-content: center; justify-items: center; align-self: stretch; gap: 2px; border-right: 1px dashed rgb(39 31 22 / .48); font-size: var(--fs-xs); }
.club-ticket-date strong { font: 400 clamp(1.75rem, calc(1.5rem + .58cqi), 2rem)/1 var(--font-editorial); }
.club-ticket-film, .club-queue-film { display: flex; align-items: center; gap: var(--home-inset); min-width: 0; font-size: var(--home-title-size); }
.club-ticket-film img, .club-queue-film img { flex: 0 0 auto; width: var(--home-poster-width); height: calc(var(--home-poster-width) * 1.5); border-radius: var(--r-xs); object-fit: cover; }
.club-ticket-copy, .club-queue-film > span { min-width: 0; overflow-wrap: anywhere; }
.club-ticket-copy strong, .club-ticket-copy > span, .club-queue-film strong, .club-queue-film small { display: block; }
.club-ticket-copy > span, .club-queue-film small { font-size: var(--home-meta-size); }
.club-queue { overflow: hidden; }
.club-queue-header, .club-queue-guide { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--sp-1) var(--sp-2h); padding: var(--home-inset) calc(var(--home-inset) + 2px); color: var(--sand-soft); font-size: var(--home-meta-size); }
.club-queue-header { border-bottom: 1px solid var(--ticket-line); background: rgba(var(--sand-rgb), .05); }
.club-queue-guide { border-top: 1px solid var(--ticket-line); }
.club-queue-header i, .club-queue-guide i { margin-inline-end: var(--sp-1); }
.club-queue-scroll { max-height: calc(4 * var(--home-row-height) + 4px); overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: thin; scrollbar-color: var(--sand-dark) transparent; }
.club-queue-list { list-style: none; margin: 0; padding: 0 var(--home-inset); }
.club-queue-row { display: flex; align-items: center; gap: clamp(5px, .55cqi, 8px); min-height: var(--home-row-height); padding-block: var(--sp-1); }
.club-queue-row + .club-queue-row { border-top: 1px solid var(--ticket-line); }
.club-queue-film { flex: 1; padding: 3px; border-radius: var(--r-xs); color: var(--text-primary); text-align: left; }
.club-queue-film:hover { background: rgba(var(--sand-rgb), .09); }
.club-queue-film small { color: var(--text-secondary); }
.club-queue-action { display: inline-flex; align-items: center; justify-content: center; gap: var(--sp-1); min-width: clamp(44px, 3.35cqi, 48px); height: clamp(44px, 3.35cqi, 48px); padding: var(--sp-1) var(--sp-2); border: 1px solid var(--ticket-line); border-radius: var(--r-sm); color: var(--sand-soft); font-size: var(--home-meta-size); }
.club-queue-action:hover:not(:disabled) { background: rgba(var(--sand-rgb), .13); }
.club-queue-action[aria-pressed="true"], .club-queue-action[aria-pressed="true"]:hover { background: var(--sand); color: var(--text-on-accent); }
.club-queue-action.is-scheduled { background: var(--action-club-bg); border-color: var(--action-club-border); color: var(--action-club-text); }
.club-queue-action:disabled, .club-queue-action[aria-disabled="true"] { opacity: .6; cursor: default; }
.club-last-watched { width: calc(100% - 2 * var(--home-inset)); margin: var(--home-inset); }
.club-overview-card {
    --club-metric-padding: clamp(12px, 1.1cqi, 16px);
    --club-metric-value-size: clamp(1.875rem, calc(1.7rem + .48cqi), 2.125rem);
    --club-metric-label-size: var(--home-meta-size);
}
.club-stats-hint { margin: 0; padding: var(--home-inset) calc(var(--home-inset) + 4px); border-top: 1px solid var(--ticket-line); color: var(--text-secondary); font-size: var(--home-meta-size); }
.club-box-office :is(button, [tabindex]):focus-visible { outline: 2px solid var(--sand-ivory); outline-offset: -2px; }
.club-box-office .club-event-ticket:focus-visible { outline-color: var(--text-on-accent); }
@container (min-width: 1500px) {
    .club-ticket-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
@container (max-width: 840px) {
    .club-ticket-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (max-width: 600px) {
    .club-overview-columns, .club-ticket-grid { grid-template-columns: minmax(0, 1fr); }
    .club-box-office .cineclub-carousel-heading h2 { font-size: var(--fs-lg); }
}
</style>
