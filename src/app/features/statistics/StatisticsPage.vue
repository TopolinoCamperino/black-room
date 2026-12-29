<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type {
    DirectorStatistic,
    RankedMovie,
    StatisticsDashboard
} from '../../data/repositories/statistics-repository';
import { useSessionStore } from '../../stores/session';
import { useLocalizedMovies } from '../movies/use-localized-movies';
import type { MovieSummary } from '../movies/movie.contract';
import {
    EMPTY_STATISTICS,
    STATISTICS_DATA_SOURCE
} from './statistics.contract';

const emit = defineEmits<{
    openDirector: [directorName: string];
    openMovie: [movieId: number];
    openUndatedWatched: [];
}>();

const dataSource = inject(STATISTICS_DATA_SOURCE);
if (!dataSource) throw new Error('StatisticsDataSource non configurato');

const session = useSessionStore();
const dashboard = ref<StatisticsDashboard>(EMPTY_STATISTICS);
const loading = ref(false);
const error = ref<string | null>(null);
const language = ref('it');
const activeRanking = ref<'year' | 'all'>('year');
const watchedPeriod = ref<'all' | 'year'>('all');
const runtimePeriod = ref<'all' | 'year'>('all');
const activityPeriod = ref<'all' | 'year'>('year');
const decadesPeriod = ref<'all' | 'year'>('all');
const failedPosters = ref(new Set<number>());
const failedDirectorProfiles = ref(new Set<string>());
const showingAllDirectors = ref(false);
const directorDirectoryBackButton = ref<HTMLButtonElement | null>(null);
const directorDirectoryTrigger = ref<HTMLButtonElement | null>(null);

const now = new Date();
const currentYear = now.getFullYear();
const hasData = computed(() => dashboard.value.overview.totalWatched > 0);

function translate(key: string, fallback: string, params: Record<string, unknown> = {}): string {
    void language.value;
    const translator = window.i18n as {
        t?: (translationKey: string, values?: Record<string, unknown>) => string;
    } | undefined;
    const translated = translator?.t?.(key, params);
    return translated && translated !== key ? translated : fallback;
}

function refreshLanguage(): void {
    const translator = window.i18n as { getCurrentLanguage?: () => string } | undefined;
    language.value = translator?.getCurrentLanguage?.() ?? 'it';
}

interface StatisticsLanguageBridge {
    getCurrentLanguage?: () => string;
    addListener?: (callback: (language: string) => void) => void;
    removeListener?: (callback: (language: string) => void) => void;
}

const languageBridge = window.i18n as StatisticsLanguageBridge | undefined;
function handleLanguageChange(): void {
    const previousLanguage = language.value;
    refreshLanguage();
    if (language.value !== previousLanguage) failedPosters.value = new Set();
}

function formatRuntime(minutes: number): string {
    const safeMinutes = Math.max(0, Math.round(minutes));
    return `${Math.floor(safeMinutes / 60)}h ${safeMinutes % 60}m`;
}

function formatRating(rating: number): string {
    return rating.toFixed(1).replace('.0', '');
}

function posterUrl(movie: RankedMovie): string | null {
    if (!movie.posterPath || failedPosters.value.has(movie.tmdbId)) return null;
    return movie.posterPath.startsWith('http')
        ? movie.posterPath
        : `https://image.tmdb.org/t/p/w200${movie.posterPath}`;
}

function directorProfileUrl(director: DirectorStatistic): string | null {
    if (!director.profilePath || failedDirectorProfiles.value.has(director.director)) return null;
    return director.profilePath.startsWith('http')
        ? director.profilePath
        : `https://image.tmdb.org/t/p/w185${director.profilePath}`;
}

function markPosterFailed(movieId: number): void {
    failedPosters.value.add(movieId);
}

function markDirectorProfileFailed(directorName: string): void {
    failedDirectorProfiles.value.add(directorName);
}

function directorProgress(director: DirectorStatistic): number {
    const ratio = directorCompletionRatio(director);
    return ratio < 0 ? 0 : Math.round(ratio * 100);
}

function directorCompletionRatio(director: DirectorStatistic): number {
    if (!director.filmographyCount || director.filmographyCount <= 0) return -1;
    return Math.min(1, director.watchedCount / director.filmographyCount);
}

const sortedDirectors = computed(() => [...dashboard.value.directors].sort((directorA, directorB) => {
    const completionDifference = directorCompletionRatio(directorB) - directorCompletionRatio(directorA);
    if (completionDifference !== 0) return completionDifference;

    const watchedDifference = directorB.watchedCount - directorA.watchedCount;
    if (watchedDifference !== 0) return watchedDifference;

    return directorA.director.localeCompare(
        directorB.director,
        language.value === 'en' ? 'en' : 'it',
        { sensitivity: 'base' }
    );
}));

const summaryDirectors = computed(() => sortedDirectors.value.slice(0, 10));
const displayedDirectors = computed(() => showingAllDirectors.value
    ? sortedDirectors.value
    : summaryDirectors.value);
const additionalDirectorCount = computed(() => Math.max(0, sortedDirectors.value.length - 10));

async function openDirectorDirectory(): Promise<void> {
    showingAllDirectors.value = true;
    await nextTick();
    directorDirectoryBackButton.value?.focus();
}

async function closeDirectorDirectory(): Promise<void> {
    showingAllDirectors.value = false;
    await nextTick();
    directorDirectoryTrigger.value?.focus();
}

const currentYearWatching = computed(() => dashboard.value.watching
    .filter(item => item.month.startsWith(`${currentYear}-`)));

const currentYearMovies = computed(() => currentYearWatching.value
    .reduce((total, month) => total + month.moviesWatched, 0));

const currentYearRuntime = computed(() => currentYearWatching.value
    .reduce((total, month) => total + month.totalRuntimeMinutes, 0));

const displayedWatched = computed(() => watchedPeriod.value === 'year'
    ? currentYearMovies.value
    : dashboard.value.overview.totalWatched);

const displayedRuntime = computed(() => runtimePeriod.value === 'year'
    ? currentYearRuntime.value
    : dashboard.value.overview.totalRuntimeMinutes);

const activityYears = computed(() => {
    const years = dashboard.value.watching
        .map(item => Number(item.month.slice(0, 4)))
        .filter(Number.isFinite);
    if (years.length === 0) return 1;
    return Math.max(1, currentYear - Math.min(...years) + 1);
});

const activityMonths = computed(() => {
    const byMonth = new Map(dashboard.value.watching.map(item => [item.month, item]));
    const formatter = new Intl.DateTimeFormat(language.value === 'en' ? 'en-US' : 'it-IT', {
        month: 'short'
    });
    return Array.from({ length: 12 }, (_, monthIndex) => {
        const date = new Date(currentYear, monthIndex, 1);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        const yearItem = byMonth.get(key);
        const allTimeMovies = dashboard.value.watching
            .filter(item => item.month.endsWith(`-${String(monthIndex + 1).padStart(2, '0')}`))
            .reduce((total, item) => total + item.moviesWatched, 0);
        return {
            key,
            label: formatter.format(date).replace('.', ''),
            moviesWatched: activityPeriod.value === 'all'
                ? allTimeMovies / activityYears.value
                : yearItem?.moviesWatched ?? 0
        };
    });
});

const maxMonthlyMovies = computed(() => Math.max(
    1,
    ...activityMonths.value.map(month => month.moviesWatched)
));

const datedWatched = computed(() => dashboard.value.watching
    .reduce((total, month) => total + month.moviesWatched, 0));

const activityAveragePerMonth = computed(() => datedWatched.value
    / activityYears.value
    / 12);

const activityHasData = computed(() => activityPeriod.value === 'all'
    ? datedWatched.value > 0
    : currentYearMovies.value > 0);

function formatActivityValue(value: number): string {
    return Number.isInteger(value)
        ? String(value)
        : value.toFixed(1).replace('.', language.value === 'it' ? ',' : '.');
}

const decades = computed(() => {
    const buckets = [
        { key: '2020', label: `2020–${translate('stats.today', 'oggi')}`, count: 0 },
        { key: '2010', label: '2010–2019', count: 0 },
        { key: '2000', label: '2000–2009', count: 0 },
        { key: '1990', label: '1990–1999', count: 0 },
        { key: '1980', label: '1980–1989', count: 0 },
        { key: 'older', label: translate('stats.before1980', 'Prima del 1980'), count: 0 }
    ];
    const source = decadesPeriod.value === 'year'
        ? dashboard.value.currentYearReleaseYears
        : dashboard.value.releaseYears;
    source.forEach(({ releaseYear, moviesWatched }) => {
        if (releaseYear >= 2020) buckets[0].count += moviesWatched;
        else if (releaseYear >= 2010) buckets[1].count += moviesWatched;
        else if (releaseYear >= 2000) buckets[2].count += moviesWatched;
        else if (releaseYear >= 1990) buckets[3].count += moviesWatched;
        else if (releaseYear >= 1980) buckets[4].count += moviesWatched;
        else buckets[5].count += moviesWatched;
    });
    return buckets;
});

const topYear = computed(() => dashboard.value.topYear.slice(0, 5));
const topAll = computed(() => dashboard.value.topAll.slice(0, 5));
const localizedRankingMovies = useLocalizedMovies(
    () => session.authenticated ? [...topYear.value, ...topAll.value].map(movie => ({
        id: movie.tmdbId,
        title: movie.title,
        posterPath: movie.posterPath
    })) : [],
    () => language.value,
    () => dataSource.localize
);
function localizedRanking(ranking: typeof dashboard.value.topYear): typeof dashboard.value.topYear {
    const localizedById = new Map<number, MovieSummary>(
        localizedRankingMovies.value.map(movie => [Number(movie.id), movie])
    );
    return ranking.map(movie => {
        const localized = localizedById.get(movie.tmdbId);
        return localized
            ? { ...movie, title: localized.title, posterPath: localized.posterPath ?? null }
            : movie;
    });
}
const visibleTopYear = computed(() => localizedRanking(topYear.value));
const visibleTopAll = computed(() => localizedRanking(topAll.value));
watch(() => localizedRankingMovies.value.map(movie => `${movie.id}:${movie.posterPath}`).join(','), () => {
    failedPosters.value = new Set();
});

onMounted(() => languageBridge?.addListener?.(handleLanguageChange));
onBeforeUnmount(() => languageBridge?.removeListener?.(handleLanguageChange));

async function load(): Promise<void> {
    refreshLanguage();
    error.value = null;
    showingAllDirectors.value = false;
    failedPosters.value.clear();
    failedDirectorProfiles.value.clear();
    if (!session.authenticated) {
        dashboard.value = EMPTY_STATISTICS;
        return;
    }

    loading.value = true;
    try {
        dashboard.value = await dataSource.getDashboard();
    } catch (loadError) {
        error.value = loadError instanceof Error
            ? loadError.message
            : translate('common.error', 'Errore nel caricamento');
    } finally {
        loading.value = false;
    }
}

defineExpose({ load });
</script>

<template>
    <header
        class="page-header statistics-page-header"
        :class="{ 'statistics-page-header--directory': showingAllDirectors }"
    >
        <button
            v-if="showingAllDirectors"
            ref="directorDirectoryBackButton"
            type="button"
            class="statistics-directors-back-button"
            data-testid="director-directory-back"
            @click="closeDirectorDirectory"
        >
            <i class="fas fa-arrow-left" aria-hidden="true"></i>
            <span>{{ translate('stats.backToStatistics', 'Torna alle statistiche') }}</span>
        </button>
        <div>
            <h2>{{ showingAllDirectors ? translate('stats.allDirectorFilmographies', 'Filmografie dei registi') : translate('pages.stats.title', 'Statistiche') }}</h2>
            <p v-if="showingAllDirectors">{{ translate('stats.allDirectorFilmographiesSubtitle', 'Tutti i registi ordinati dalla filmografia più completata alla meno completata') }}</p>
        </div>
    </header>

    <div v-if="!session.authenticated" class="empty-state" data-testid="stats-auth-required">
        <i class="fas fa-chart-bar"></i>
        <h3>{{ translate('stats.authRequiredTitle', 'Accedi per vedere le tue statistiche') }}</h3>
        <p>{{ translate('stats.authRequiredText', 'Registrati o accedi per visualizzare le tue statistiche personali') }}</p>
    </div>

    <div v-else-if="loading" class="empty-state" data-testid="stats-loading">
        <i class="fas fa-spinner fa-spin"></i>
        <h3>{{ translate('common.loading', 'Caricamento...') }}</h3>
    </div>

    <div v-else-if="error" class="empty-state" data-testid="stats-error">
        <i class="fas fa-triangle-exclamation"></i>
        <h3>{{ translate('common.error', 'Errore nel caricamento') }}</h3>
        <p>{{ error }}</p>
    </div>

    <div v-else class="stats-layout statistics-dashboard" data-testid="stats-dashboard">
        <section v-if="!showingAllDirectors" class="statistics-overview" :aria-label="translate('stats.yourStatistics', 'Le tue statistiche')">
            <article class="stat-item">
                <i class="fas fa-eye" aria-hidden="true"></i>
                <div class="stat-info">
                    <div class="stat-item-heading">
                        <span class="stat-label">{{ translate('stats.moviesWatched', 'Film visti') }}</span>
                        <div class="statistics-inline-period" role="tablist" :aria-label="translate('stats.moviesWatchedPeriod', 'Periodo dei film visti')">
                            <button type="button" role="tab" data-testid="watched-period-all" :aria-selected="watchedPeriod === 'all'" :class="{ active: watchedPeriod === 'all' }" @click="watchedPeriod = 'all'">{{ translate('stats.allTime', 'Sempre') }}</button>
                            <button type="button" role="tab" data-testid="watched-period-year" :aria-selected="watchedPeriod === 'year'" :class="{ active: watchedPeriod === 'year' }" @click="watchedPeriod = 'year'">{{ currentYear }}</button>
                        </div>
                    </div>
                    <span id="total-watched" class="stat-number">{{ displayedWatched }}</span>
                </div>
            </article>
            <article class="stat-item">
                <i class="fas fa-clock" aria-hidden="true"></i>
                <div class="stat-info">
                    <div class="stat-item-heading">
                        <span class="stat-label">{{ translate('stats.totalTime', 'Tempo totale') }}</span>
                        <div class="statistics-inline-period" role="tablist" :aria-label="translate('stats.totalTimePeriod', 'Periodo del tempo totale')">
                            <button type="button" role="tab" data-testid="runtime-period-all" :aria-selected="runtimePeriod === 'all'" :class="{ active: runtimePeriod === 'all' }" @click="runtimePeriod = 'all'">{{ translate('stats.allTime', 'Sempre') }}</button>
                            <button type="button" role="tab" data-testid="runtime-period-year" :aria-selected="runtimePeriod === 'year'" :class="{ active: runtimePeriod === 'year' }" @click="runtimePeriod = 'year'">{{ currentYear }}</button>
                        </div>
                    </div>
                    <span id="total-runtime" class="stat-number">{{ formatRuntime(displayedRuntime) }}</span>
                </div>
            </article>
        </section>

        <button
            v-if="!showingAllDirectors && dashboard.overview.undatedWatched > 0"
            type="button"
            class="statistics-undated-notice"
            data-testid="undated-watched-notice"
            @click="emit('openUndatedWatched')"
        >
            <i class="fas fa-calendar-xmark" aria-hidden="true"></i>
            <span>
                <strong>{{ translate('stats.undatedMovies', `${dashboard.overview.undatedWatched} film senza data di visione`, { count: dashboard.overview.undatedWatched }) }}</strong>
                <small>{{ translate('stats.undatedExcluded', 'Esclusi dalle statistiche per anno e mese') }}</small>
            </span>
            <span class="statistics-undated-action">
                {{ translate('stats.completeViewingDates', 'Completa i dati') }}
                <i class="fas fa-arrow-right" aria-hidden="true"></i>
            </span>
        </button>

        <div v-if="!showingAllDirectors" class="statistics-primary-grid">
            <div class="statistics-analysis-stack">
                <section class="stats-card statistics-activity-card">
                    <div class="statistics-card-heading">
                        <div>
                            <h3><i class="fas fa-chart-column" aria-hidden="true"></i> {{ translate('stats.activityByMonths', 'Attività per mese') }}</h3>
                            <span class="statistics-activity-meta" data-testid="activity-summary">
                                <template v-if="activityPeriod === 'all'">
                                    {{ translate('stats.averagePerMonth', `Media · ${formatActivityValue(activityAveragePerMonth)} film/mese`, { value: formatActivityValue(activityAveragePerMonth) }) }}
                                    · {{ translate('stats.datedMovies', `${datedWatched} con data`, { count: datedWatched }) }}
                                </template>
                                <template v-else>
                                    {{ currentYearMovies }} {{ translate('stats.movies', 'film') }} · {{ formatRuntime(currentYearRuntime) }}
                                </template>
                            </span>
                        </div>
                        <div class="statistics-inline-period" role="tablist" :aria-label="translate('stats.activityPeriod', 'Periodo dell’attività mensile')">
                            <button type="button" role="tab" data-testid="activity-period-all" :aria-selected="activityPeriod === 'all'" :class="{ active: activityPeriod === 'all' }" @click="activityPeriod = 'all'">{{ translate('stats.allTime', 'Sempre') }}</button>
                            <button type="button" role="tab" data-testid="activity-period-year" :aria-selected="activityPeriod === 'year'" :class="{ active: activityPeriod === 'year' }" @click="activityPeriod = 'year'">{{ currentYear }}</button>
                        </div>
                    </div>
                    <div v-if="activityHasData" class="statistics-month-chart" role="img" :aria-label="translate('stats.monthlyActivity', 'Numero di film visti per mese')">
                        <div v-for="month in activityMonths" :key="month.key" class="statistics-month" :data-month="month.key">
                            <strong>{{ formatActivityValue(month.moviesWatched) }}</strong>
                            <span class="statistics-month-bar-wrap">
                                <span
                                    class="statistics-month-bar"
                                    :style="{ height: `${month.moviesWatched > 0 ? Math.max(5, (month.moviesWatched / maxMonthlyMovies) * 100) : 0}%` }"
                                ></span>
                            </span>
                            <small>{{ month.label }}</small>
                        </div>
                    </div>
                    <div v-else class="statistics-activity-empty" data-testid="activity-empty">
                        <i class="fas fa-calendar-xmark" aria-hidden="true"></i>
                        <p>{{ translate('stats.noDatedActivity', 'Nessun film con una data di visione per questo periodo') }}</p>
                    </div>
                </section>

                <section class="stats-card statistics-decades-card">
                    <div class="statistics-card-heading">
                        <h3><i class="fas fa-layer-group" aria-hidden="true"></i> {{ translate('stats.moviesByDecade', 'Film per decennio') }}</h3>
                        <div class="statistics-inline-period" role="tablist" :aria-label="translate('stats.decadesPeriod', 'Periodo dei film per decennio')">
                            <button type="button" role="tab" data-testid="decades-period-all" :aria-selected="decadesPeriod === 'all'" :class="{ active: decadesPeriod === 'all' }" @click="decadesPeriod = 'all'">{{ translate('stats.allTime', 'Sempre') }}</button>
                            <button type="button" role="tab" data-testid="decades-period-year" :aria-selected="decadesPeriod === 'year'" :class="{ active: decadesPeriod === 'year' }" @click="decadesPeriod = 'year'">{{ currentYear }}</button>
                        </div>
                    </div>
                    <div class="statistics-decades">
                        <div v-for="decade in decades" :key="decade.key" class="statistics-decade">
                            <strong>{{ decade.label }}</strong>
                            <span>{{ decade.count }} {{ translate('stats.movies', 'film') }}</span>
                        </div>
                    </div>
                </section>
            </div>

            <section class="stats-card top-movies-card statistics-ranking-card">
                <div class="statistics-card-heading">
                    <h3><i class="fas fa-trophy" aria-hidden="true"></i> {{ translate('stats.bestMovies', 'I tuoi film migliori') }}</h3>
                    <div class="statistics-ranking-tabs" role="tablist" :aria-label="translate('stats.rankingPeriod', 'Periodo della classifica')">
                        <button
                            type="button"
                            role="tab"
                            data-testid="ranking-period-all"
                            :aria-selected="activeRanking === 'all'"
                            :class="{ active: activeRanking === 'all' }"
                            @click="activeRanking = 'all'"
                        >{{ translate('stats.allTime', 'Sempre') }}</button>
                        <button
                            type="button"
                            role="tab"
                            data-testid="ranking-period-year"
                            :aria-selected="activeRanking === 'year'"
                            :class="{ active: activeRanking === 'year' }"
                            @click="activeRanking = 'year'"
                        >{{ currentYear }}</button>
                    </div>
                </div>

                <div id="top-year-movies" v-show="activeRanking === 'year'" class="top-movies-list">
                    <p v-if="visibleTopYear.length === 0" class="no-data">
                        {{ translate('stats.noRatedThisYear', 'Nessun film valutato quest’anno') }}
                    </p>
                    <div
                        v-for="(movie, index) in visibleTopYear"
                        v-else
                        :key="movie.tmdbId"
                        class="top-movie-item"
                        role="button"
                        tabindex="0"
                        :data-movie-id="movie.tmdbId"
                        @click="emit('openMovie', movie.tmdbId)"
                        @keydown.enter="emit('openMovie', movie.tmdbId)"
                    >
                        <div class="movie-rank">{{ index + 1 }}</div>
                        <div class="movie-poster-small">
                            <img v-if="posterUrl(movie)" :src="posterUrl(movie) ?? undefined" :alt="movie.title" @error="markPosterFailed(movie.tmdbId)">
                            <div v-else class="movie-poster-fallback">🎬</div>
                        </div>
                        <div class="movie-info">
                            <div class="movie-title">{{ movie.title }}</div>
                            <div class="movie-year">{{ movie.year ?? 'N/A' }}</div>
                        </div>
                        <div class="movie-user-rating"><i class="fas fa-star" aria-hidden="true"></i> {{ formatRating(movie.rating) }}</div>
                    </div>
                </div>

                <div id="top-all-movies" v-show="activeRanking === 'all'" class="top-movies-list">
                    <p v-if="visibleTopAll.length === 0" class="no-data">
                        {{ translate('stats.noRatedMovies', 'Nessun film valutato') }}
                    </p>
                    <div
                        v-for="(movie, index) in visibleTopAll"
                        v-else
                        :key="movie.tmdbId"
                        class="top-movie-item"
                        role="button"
                        tabindex="0"
                        :data-movie-id="movie.tmdbId"
                        @click="emit('openMovie', movie.tmdbId)"
                        @keydown.enter="emit('openMovie', movie.tmdbId)"
                    >
                        <div class="movie-rank">{{ index + 1 }}</div>
                        <div class="movie-poster-small">
                            <img v-if="posterUrl(movie)" :src="posterUrl(movie) ?? undefined" :alt="movie.title" @error="markPosterFailed(movie.tmdbId)">
                            <div v-else class="movie-poster-fallback">🎬</div>
                        </div>
                        <div class="movie-info">
                            <div class="movie-title">{{ movie.title }}</div>
                            <div class="movie-year">{{ movie.year ?? 'N/A' }}</div>
                        </div>
                        <div class="movie-user-rating"><i class="fas fa-star" aria-hidden="true"></i> {{ formatRating(movie.rating) }}</div>
                    </div>
                </div>
            </section>
        </div>

        <section
            class="stats-card statistics-filmographies-card"
            :class="{ 'statistics-filmographies-card--directory': showingAllDirectors }"
        >
            <div class="statistics-card-heading">
                <h3><i class="fas fa-clapperboard" aria-hidden="true"></i> {{ translate('stats.filmographyCompletion', 'Completamento filmografie') }}</h3>
                <span>{{ showingAllDirectors ? translate('stats.sortedByCompletion', 'Ordinati per percentuale di completamento') : translate('stats.directorsWithWatchedMovies', 'Registi di cui hai visto almeno un film') }}</span>
            </div>
            <div
                id="directors-stats"
                class="directors-list statistics-filmographies"
                :data-testid="showingAllDirectors ? 'director-directory' : 'director-summary'"
            >
                <p v-if="sortedDirectors.length === 0" class="no-data">
                    {{ translate('common.noDirectorsFound', 'Nessun regista trovato') }}
                </p>
                <div
                    v-for="director in displayedDirectors"
                    v-else
                    :key="director.director"
                    class="director-item clickable-director"
                    role="button"
                    tabindex="0"
                    :data-director-name="director.director"
                    @click="emit('openDirector', director.director)"
                    @keydown.enter="emit('openDirector', director.director)"
                >
                    <div class="director-main-info">
                        <div class="director-photo-container">
                            <img
                                v-if="directorProfileUrl(director)"
                                class="director-photo"
                                :src="directorProfileUrl(director) ?? undefined"
                                :alt="director.director"
                                @error="markDirectorProfileFailed(director.director)"
                            >
                            <div v-else class="director-photo-placeholder"><i class="fas fa-user" aria-hidden="true"></i></div>
                        </div>
                        <div class="director-info">
                            <div class="director-name">{{ director.director }}</div>
                            <div class="director-count">
                                {{ director.watchedCount }} / {{ director.filmographyCount ?? '—' }} {{ translate('stats.movies', 'film') }}
                            </div>
                        </div>
                    </div>
                    <div class="director-progress-section">
                        <div class="director-percentage-text">
                            {{ director.filmographyCount ? `${directorProgress(director)}%` : translate('stats.unavailable', 'Non disponibile') }}
                        </div>
                        <div
                            class="director-progress-bar"
                            role="progressbar"
                            :aria-label="`${director.director}: ${directorProgress(director)}%`"
                            :aria-valuenow="directorProgress(director)"
                            aria-valuemin="0"
                            aria-valuemax="100"
                        >
                            <div class="director-progress-fill" :style="{ width: `${directorProgress(director)}%` }"></div>
                        </div>
                    </div>
                </div>
            </div>
            <div v-if="!showingAllDirectors && additionalDirectorCount > 0" class="statistics-filmographies-footer">
                <button
                    ref="directorDirectoryTrigger"
                    type="button"
                    class="statistics-view-all-directors"
                    data-testid="view-all-directors"
                    :aria-label="`${translate('stats.viewAllFilmographies', 'Vedi tutto')}: ${translate('stats.additionalDirectors', `Altri ${additionalDirectorCount} registi`, { count: additionalDirectorCount })}`"
                    @click="openDirectorDirectory"
                >
                    <span>{{ translate('stats.viewAllFilmographies', 'Vedi tutto') }}</span>
                    <i class="fas fa-arrow-right" aria-hidden="true"></i>
                </button>
            </div>
        </section>

    </div>

    <p v-if="session.authenticated && !loading && !error && !hasData" class="sr-only">
        {{ translate('stats.empty', 'Nessuna statistica disponibile') }}
    </p>
</template>
