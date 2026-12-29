<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { CineClubDashboard, CineClubProposal, CineClubWatchedFilm } from '../../data/repositories/cineclub-repository';
import { CINECLUB_MOVIE_LOADER, type CineClubDataSource, type CineClubSection } from './cineclub.contract';
import { formatCineClubRating } from './cineclub-format';
import { legacyI18n } from '../movies/movie-format';
import type { MovieDetailModel } from '../movies/movie.contract';
import { useCineClubI18n } from './use-cineclub-i18n';
import CineClubHomeCarousel from './CineClubHomeCarousel.vue';
import CineClubProposals from './CineClubProposals.vue';
import CineClubWatched from './CineClubWatched.vue';
import { useScheduledMovies } from './use-scheduled-movies';
import { CINECLUB_CALENDAR_CHANGED_EVENT, type CineClubScreening } from '../../data/repositories/cineclub-calendar-types';

const props = withDefaults(defineProps<{ dataSource: CineClubDataSource; displayName?: string; searchQuery?: string; active?: boolean; visible?: boolean }>(), { searchQuery: '', active: true, visible: true });
const emit = defineEmits<{
    navigate: [section: CineClubSection]; openMovie: [tmdbId: number]; openRatings: [tmdbId: number];
    'update:searchQuery': [query: string];
    randomMovie: [tmdbId: number]; scheduleMovie: [film: CineClubProposal]; openScreening: [id: string];
}>();
const t = useCineClubI18n();
const { events: scheduledEvents, loading: scheduleLoading, failed: scheduleFailed, load: loadSchedules } = useScheduledMovies(() => props.dataSource.calendar);
const loadMovie = inject(CINECLUB_MOVIE_LOADER, null);
const dashboard = ref<CineClubDashboard>({ members: [], topFilms: [], daVedereCount: 0, vistiCount: 0 });
const proposals = ref<CineClubProposal[]>([]);
const watched = ref<CineClubWatchedFilm[]>([]);
const screenings = ref<CineClubScreening[]>([]);
const now = ref(Date.now());
const loading = ref(true);
const failures = ref({ dashboard: false, proposals: false, watched: false, screenings: false });
type DashboardTab = 'home' | 'da-vedere' | 'visti';
const selectedTab = ref<DashboardTab>('home');
const visibleEventMovies = ref<number[]>([]);
const visibleProposalMovies = ref<number[]>([]);
const pendingVote = ref<string | null>(null);
const voteFailed = ref(false);
const artwork = ref<Record<number, MovieDetailModel>>({});
const language = ref(legacyI18n()?.getCurrentLanguage?.() || 'it');
const loadedMetadata = new Set<string>();
let disposed = false;
const search = computed({ get: () => props.searchQuery, set: value => emit('update:searchQuery', value) });
const matches = (title: string) => title.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase());
const proposalCards = computed(() => [...proposals.value].filter(film => matches(film.title))
    .sort((a, b) => b.votes.like - a.votes.like || a.title.localeCompare(b.title)));
const upcoming = computed(() => screenings.value.filter(event => event.status === 'scheduled' && Date.parse(event.startsAt) > now.value)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id)));
const upcomingCards = computed(() => upcoming.value.filter(event => matches(event.title)));
const ranking = computed(() => [...watched.value].filter(film => film.avgRating !== null && film.ratingCount > 0)
    .sort((a, b) => b.avgRating! - a.avgRating! || b.ratingCount - a.ratingCount || a.title.localeCompare(b.title)));
const panelTabId = computed(() => ({ home: 'club-home-tab', 'da-vedere': 'club-proposals-tab', visti: 'club-watched-tab' })[selectedTab.value]);
const metadataIds = computed(() => selectedTab.value === 'home' ? [...new Set([...visibleEventMovies.value, ...visibleProposalMovies.value])] : []);
let pendingLoad: Promise<void> | null = null;

function showFilmTab(tab: DashboardTab): void { selectedTab.value = tab; emit('navigate', 'dashboard'); }
function showRandomProposal(): void {
    if (proposals.value.length < 2 || loading.value || failures.value.proposals) return;
    const film = proposals.value[Math.floor(Math.random() * proposals.value.length)];
    if (film) emit('randomMovie', film.tmdbId);
}
function load(silent = false): Promise<void> {
    if (pendingLoad) return pendingLoad;
    if (!silent) loading.value = true;
    pendingLoad = (async () => {
        const results = await Promise.allSettled([props.dataSource.getDashboard(), props.dataSource.getProposals(), props.dataSource.getWatchedFilms(),
            props.dataSource.calendar?.getUpcomingScreenings() ?? Promise.resolve([])]);
        if (disposed) return;
        failures.value = { dashboard: results[0].status === 'rejected', proposals: results[1].status === 'rejected', watched: results[2].status === 'rejected', screenings: results[3].status === 'rejected' };
        if (results[0].status === 'fulfilled') dashboard.value = results[0].value;
        if (results[1].status === 'fulfilled') proposals.value = results[1].value;
        if (results[2].status === 'fulfilled') watched.value = results[2].value;
        now.value = Date.now();
        if (results[3].status === 'fulfilled') screenings.value = results[3].value;
        await loadSchedules(proposals.value.map(film => film.tmdbId));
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
        await load(true);
    } catch { voteFailed.value = true; }
    finally { pendingVote.value = null; }
}
function languageChanged(): void { language.value = legacyI18n()?.getCurrentLanguage?.() || 'it'; }
watch(() => [language.value, ...metadataIds.value], async () => {
    if (!loadMovie) return;
    const currentLanguage = language.value;
    await Promise.allSettled(metadataIds.value.map(async tmdbId => {
        const key = currentLanguage + ':' + tmdbId;
        if (loadedMetadata.has(key)) return;
        loadedMetadata.add(key);
        try {
            const details = await loadMovie(tmdbId);
            if (!disposed && currentLanguage === language.value) artwork.value = { ...artwork.value, [tmdbId]: details };
            else loadedMetadata.delete(key);
        } catch { loadedMetadata.delete(key); }
    }));
});
defineExpose({ load });
let refreshTimer: ReturnType<typeof setInterval> | undefined;
function refreshVisible(): void { if (props.active && !document.hidden) void load(true); }
function calendarChanged(): void { if (props.active && !document.hidden) void load(true); }
onMounted(() => {
    void load();
    refreshTimer = setInterval(refreshVisible, 30_000);
    document.addEventListener('visibilitychange', refreshVisible);
    window.addEventListener(CINECLUB_CALENDAR_CHANGED_EVENT, calendarChanged);
    legacyI18n()?.addListener?.(languageChanged);
});
onBeforeUnmount(() => {
    disposed = true;
    clearInterval(refreshTimer);
    document.removeEventListener('visibilitychange', refreshVisible);
    window.removeEventListener(CINECLUB_CALENDAR_CHANGED_EVENT, calendarChanged);
    legacyI18n()?.removeListener?.(languageChanged);
});
watch(() => props.active, active => { if (active) void load(true); });
</script>

<template>
    <div class="cineclub-dashboard-page" data-testid="cineclub-dashboard">
        <div class="cineclub-social-layout">
            <main class="cineclub-program">
                <div class="cineclub-program-toolbar">
                    <div class="cineclub-program-tabs" role="tablist" :aria-label="t('navigation', 'Navigazione CineClub')">
                        <button id="club-home-tab" type="button" role="tab" :aria-selected="selectedTab === 'home'"
                            aria-controls="club-program-panel" @click="showFilmTab('home')">{{ t('homeCarousel.home', 'Home') }}</button>
                        <button id="club-proposals-tab" type="button" role="tab" :aria-selected="selectedTab === 'da-vedere'"
                            aria-controls="club-program-panel" @click="showFilmTab('da-vedere')">{{ t('toWatch', 'Da vedere') }}</button>
                        <button id="club-watched-tab" type="button" role="tab" :aria-selected="selectedTab === 'visti'"
                            aria-controls="club-program-panel" @click="showFilmTab('visti')">{{ t('watchedTogether', 'Visti insieme') }}</button>
                    </div>
                    <div v-if="selectedTab === 'home'" class="cineclub-search-wrap">
                        <i class="fas fa-search" aria-hidden="true"></i>
                        <input id="cineclub-dashboard-search" v-model="search" type="search" class="cineclub-search-input"
                            :placeholder="t('search', 'Cerca nei film del CineClub')" :aria-label="t('search', 'Cerca nei film del CineClub')">
                    </div>
                </div>
                <div v-if="selectedTab === 'home' && failures.screenings" class="cineclub-collection-message" role="alert" data-testid="cineclub-upcoming-error"><p>{{ t('calendar.loadError', 'Impossibile caricare le proiezioni. Riprova.') }}</p><button class="btn-secondary" type="button" @click="load()">{{ t('retry', 'Riprova') }}</button></div>
                <div v-if="selectedTab === 'home' && failures.proposals" class="cineclub-collection-message" role="alert"><p>{{ t('loadingError', 'Impossibile caricare i film del club.') }}</p><button class="btn-secondary" type="button" @click="load()">{{ t('retry', 'Riprova') }}</button></div>
                <div id="club-program-panel" role="tabpanel" :aria-labelledby="panelTabId">
                    <p v-if="loading && selectedTab === 'home'" class="cineclub-collection-message" role="status">{{ t('loading', 'Caricamento...') }}</p>
                    <template v-else-if="selectedTab === 'home'">
                        <section class="club-overview-events" aria-labelledby="club-events-title">
                            <div class="cineclub-carousel-heading">
                                <h2 id="club-events-title">{{ t('calendar.upcoming', 'Eventi programmati') }} <span class="cineclub-section-count">{{ upcomingCards.length }}</span></h2>
                            </div>
                            <CineClubHomeCarousel v-if="upcomingCards.length" :events="upcomingCards" :films="[]" :autoplay-enabled="false"
                                :label="t('calendar.upcoming', 'Eventi programmati')" :artwork="artwork" :active="active"
                                @open-screening="emit('openScreening', $event)" @visible-movies="visibleEventMovies = $event" />
                            <p v-else-if="!failures.screenings" class="cineclub-collection-message club-overview-empty" role="status">{{ search.trim() ? t('noResults', 'Nessun film corrisponde alla ricerca.') : t('homeCarousel.noEvents', 'Nessun evento in programma. Calendarizza un film da vedere per organizzare la prossima visione.') }}</p>
                        </section>
                        <div class="club-overview-columns">
                            <section class="club-overview-watchlist" aria-labelledby="club-watchlist-title">
                                <div class="cineclub-carousel-heading">
                                    <h2 id="club-watchlist-title">{{ t('toWatch', 'Da vedere') }} <span class="cineclub-section-count">{{ proposalCards.length }}</span></h2>
                                    <button id="cineclub-da-vedere-counter" class="cineclub-see-all" type="button" @click="emit('navigate', 'da-vedere')">{{ t('seeAll', 'Vedi tutti') }}<span class="counter-number">{{ proposalCards.length }}</span><i class="fas fa-arrow-right" aria-hidden="true"></i></button>
                                </div>
                                <CineClubHomeCarousel v-if="proposalCards.length" :events="[]" :films="proposalCards" compact
                                    :scheduled-events="scheduledEvents" :schedule-loading="scheduleLoading" :schedule-failed="scheduleFailed"
                                    :label="t('toWatch', 'Da vedere')" :artwork="artwork" :members="dashboard.members" :active="active" :pending-vote="pendingVote" :can-schedule="!!dataSource.calendar"
                                    @open-movie="emit('openMovie', $event)" @vote="vote" @schedule-movie="emit('scheduleMovie', $event)" @open-screening="emit('openScreening', $event)" @visible-movies="visibleProposalMovies = $event" />
                                <p v-else-if="!failures.proposals" class="cineclub-collection-message club-overview-empty" role="status">{{ search.trim() ? t('noResults', 'Nessun film corrisponde alla ricerca.') : t('noProposals', 'Nessuna proposta: cerca un film da proporre al club.') }}</p>
                                <button id="cineclub-dashboard-random" class="cineclub-random-btn club-overview-random" type="button"
                                    :disabled="failures.proposals || proposals.length < 2" @click="showRandomProposal"><i class="fas fa-dice" aria-hidden="true"></i>{{ t('randomFilm', 'Film casuale') }}</button>
                            </section>
                            <section class="cineclub-ranking club-overview-ranking" aria-labelledby="club-ranking-title">
                                <div class="cineclub-carousel-heading"><h2 id="club-ranking-title">{{ t('homeCarousel.ranking', 'Classifica generale') }} <span class="cineclub-section-count">{{ ranking.length }}</span></h2></div>
                                <p class="club-ranking-description">{{ t('homeCarousel.rankingDescription', 'Tutti i film valutati dal club, per voto medio.') }}</p>
                                <div v-if="failures.watched" class="cineclub-collection-message" role="alert"><p>{{ t('loadingError', 'Impossibile caricare i film del club.') }}</p><button class="btn-secondary" type="button" @click="load()">{{ t('retry', 'Riprova') }}</button></div>
                                <div v-else-if="ranking.length" class="club-ranking-scroll" tabindex="0" role="region" :aria-label="t('homeCarousel.ranking', 'Classifica generale')">
                                    <ol class="cineclub-top-films-list">
                                        <li v-for="(film, index) in ranking" :key="film.tmdbId"><button class="cineclub-top-film-item" type="button" @click="emit('openRatings', film.tmdbId)">
                                            <span class="film-rank">{{ index + 1 }}.</span><span class="film-title">{{ film.title }}</span><span class="film-votes">{{ formatCineClubRating(film.avgRating) }}<i class="fas fa-star" aria-hidden="true"></i><span class="film-votes-count">{{ t('ratingCount', '{count} voti', { count: film.ratingCount }) }}</span></span>
                                        </button></li>
                                    </ol>
                                </div>
                                <p v-else class="cineclub-collection-message club-overview-empty" role="status">{{ t('homeCarousel.noRatings', 'I film valutati dal club compariranno qui.') }}</p>
                            </section>
                        </div>
                    </template>
                    <CineClubProposals v-else-if="visible && selectedTab === 'da-vedere'" :data-source="dataSource" :display-name="displayName" v-model:search-query="search"
                        @open-movie="emit('openMovie', $event)" @random-movie="emit('randomMovie', $event)" @schedule-movie="emit('scheduleMovie', $event)" @open-screening="emit('openScreening', $event)" />
                    <CineClubWatched v-else-if="visible && selectedTab === 'visti'" :data-source="dataSource" v-model:search-query="search"
                        @open-movie="emit('openMovie', $event)" @open-ratings="emit('openRatings', $event)" />
                    <p v-if="voteFailed" class="cineclub-collection-message" role="alert">{{ t('voteError', 'Impossibile salvare il voto. Riprova.') }}</p>
                </div>
            </main>
        </div>
        <div v-if="failures.dashboard" class="cineclub-collection-message" role="alert" data-testid="cineclub-dashboard-error"><p>{{ t('dashboardError', 'Impossibile caricare membri e classifica.') }}</p><button class="btn-secondary" type="button" @click="load()">{{ t('retry', 'Riprova') }}</button></div>
    </div>
</template>

<style scoped>
.club-overview-events { min-width: 0; }
.club-overview-columns { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 32px; margin-top: 28px; align-items: start; }
.club-overview-watchlist, .club-overview-ranking { min-width: 0; }
.cineclub-ranking.club-overview-ranking { margin-top: 0; }
.club-overview-columns .cineclub-carousel-heading { min-height: 44px; margin-bottom: 12px; }
.club-overview-empty { padding: 24px; background: var(--bg-2); border-radius: 12px; line-height: 1.6; }
.club-overview-random { margin-top: 12px; }
.club-ranking-description { margin: 0 0 12px; color: var(--text-secondary); font-size: .875rem; line-height: 1.5; }
.club-ranking-scroll { max-height: 352px; overflow-y: auto; overscroll-behavior-y: contain; scrollbar-width: thin; scrollbar-color: var(--sand) transparent; padding: 0 8px 4px 2px; }
.club-ranking-scroll .cineclub-top-film-item { min-height: 64px; }
.club-ranking-scroll .film-votes { flex: 0 0 78px; font-variant-numeric: tabular-nums; }
.club-ranking-scroll:focus-visible, .club-overview-ranking button:focus-visible { outline: 2px solid var(--sand); outline-offset: -2px; }
@media (max-width: 900px) { .club-overview-columns { grid-template-columns: minmax(0, 1fr); gap: 28px; } }
.cineclub-action-icon { display: inline-flex; align-items: center; justify-content: center; width: 44px; min-width: 44px; height: 44px; flex-shrink: 0; }
.cineclub-vote-primary.cineclub-action-icon, .cineclub-schedule-btn.cineclub-action-icon { padding: 0; font-size: 16px; }
.cineclub-vote-primary.cineclub-action-icon { background: rgba(var(--sand-rgb), .1); color: var(--sand-soft); }
.cineclub-vote-primary.cineclub-action-icon[aria-pressed=true] { background: var(--sand); color: var(--text-on-accent); }
.cineclub-story-actions { margin-top: 8px; }
@media (hover: hover) and (pointer: fine) {
    .cineclub-vote-primary.cineclub-action-icon:hover:not(:disabled) { background: rgba(var(--sand-rgb), .2); }
    .cineclub-vote-primary.cineclub-action-icon[aria-pressed=true]:hover:not(:disabled) { background: var(--sand-soft); }
}
</style>
