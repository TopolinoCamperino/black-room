<script setup lang="ts">
import { computed, onActivated, onMounted, ref, watch } from 'vue';
import type { CineClubWatchedFilm } from '../../data/repositories/cineclub-repository';
import type { CineClubDataSource } from './cineclub.contract';
import {
    downloadCineClubFile,
    formatCineClubDate,
    formatCineClubRating
} from './cineclub-format';
import { useCineClubI18n } from './use-cineclub-i18n';
import { translate } from '../movies/movie-format';
import type { MovieSummary } from '../movies/movie.contract';
import CineClubMovieCollection from './CineClubMovieCollection.vue';

const props = defineProps<{ dataSource: CineClubDataSource; searchQuery?: string }>();
const emit = defineEmits<{ openRatings: [tmdbId: number]; openMovie: [tmdbId: number]; 'update:searchQuery': [query: string] }>();
const t = useCineClubI18n();

type WatchedSort = 'rating-desc' | 'rating-asc' | 'date-desc' | 'date-asc';
type WatchedView = 'grid' | 'list';

const films = ref<CineClubWatchedFilm[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const search = ref(props.searchQuery ?? '');
watch(() => props.searchQuery, value => { if (value !== undefined) search.value = value; });
watch(search, value => emit('update:searchQuery', value));
const sort = ref<WatchedSort>('date-desc');
const view = ref<WatchedView>(readView());
const filteredIds = ref<number[]>([]);
const collectionFilms = computed<MovieSummary[]>(() => visibleFilms.value.map(film => ({ id: film.tmdbId, title: film.title, posterPath: film.posterPath, watchDate: film.watchDate })));
function watchedFor(movie: MovieSummary): CineClubWatchedFilm { return films.value.find(film => film.tmdbId === Number(movie.id))!; }

function readView(): WatchedView {
    try {
        return localStorage.getItem('cineclub-visti-view') === 'list' ? 'list' : 'grid';
    } catch {
        return 'grid';
    }
}

const visibleFilms = computed(() => {
    return [...films.value].sort((a, b) => {
        switch (sort.value) {
            case 'rating-desc':
                return compareNullableRatings(a.avgRating, b.avgRating, false);
            case 'rating-asc':
                return compareNullableRatings(a.avgRating, b.avgRating, true);
            case 'date-asc':
                return Date.parse(a.watchDate) - Date.parse(b.watchDate);
            default:
                return Date.parse(b.watchDate) - Date.parse(a.watchDate);
        }
    });
});

function compareNullableRatings(a: number | null, b: number | null, ascending: boolean): number {
    if (a === null && b === null) return 0;
    if (a === null) return ascending ? -1 : 1;
    if (b === null) return ascending ? 1 : -1;
    return ascending ? a - b : b - a;
}

function setView(nextView: WatchedView): void {
    view.value = nextView;
    try {
        localStorage.setItem('cineclub-visti-view', nextView);
    } catch {
        // La preferenza di visualizzazione e facoltativa.
    }
}

async function load(silent = false): Promise<void> {
    if (!silent) loading.value = true;
    error.value = null;
    try {
        films.value = await props.dataSource.getWatchedFilms();
    } catch (loadError) {
        error.value = loadError instanceof Error ? loadError.message : t('unknownError', 'Errore sconosciuto');
    } finally {
        loading.value = false;
    }
}

function exportFilms(format: 'csv' | 'json'): void {
    const rows = visibleFilms.value.filter(film => filteredIds.value.includes(film.tmdbId));
    if (rows.length === 0) return;
    if (format === 'csv') {
        const header = 'Titolo,Data Visione,Voto Medio\n';
        const body = rows.map(film =>
            `"${film.title.replace(/"/g, '""')}","${formatCineClubDate(film.watchDate)}","${film.avgRating === null ? '' : formatCineClubRating(film.avgRating)}"`
        ).join('\n');
        downloadCineClubFile(`\uFEFF${header}${body}`, 'cineclub-visti.csv', 'text/csv;charset=utf-8;');
        return;
    }
    downloadCineClubFile(JSON.stringify(rows.map(film => ({
        titolo: film.title,
        dataVisione: film.watchDate,
        votoMedio: film.avgRating
    })), null, 2), 'cineclub-visti.json', 'application/json');
}

defineExpose({ load });
onMounted(() => void load());
onActivated(() => { if (!loading.value) void load(true); });
</script>

<template>
    <div data-testid="cineclub-watched" class="cineclub-visti-container">
        <CineClubMovieCollection :films="collectionFilms" :title="translate('pages.watched.title', 'Film Visti')" prefix="cineclub-visti" search-id="cineclub-watched-search" list-type="watched"
            :loading="loading" :error="error" v-model:search-query="search" :view="view" v-model:sort="sort"
            :sort-options="[{ value: 'rating-desc', label: t('mostVoted', 'Più votati') }, { value: 'rating-asc', label: t('leastVoted', 'Meno votati') }, { value: 'date-desc', label: t('newestWatchDate', 'Data di visione (più recente)') }, { value: 'date-asc', label: t('oldestWatchDate', 'Data di visione (meno recente)') }]"
            :empty-text="t('noWatchedFilms', 'Nessun film ancora visto insieme. Il primo film guardato comparirà qui!')"
            @update:view="setView" @open="emit('openMovie', $event)" @retry="load()" @filtered-ids="filteredIds = $event">
            <template #row-meta="{ movie }"><p class="collection-row-personal-rating">{{ t('averageRating', 'Voto medio') }} <strong>{{ formatCineClubRating(watchedFor(movie).avgRating) }}{{ watchedFor(movie).avgRating === null ? '' : '/10' }}</strong></p></template>
            <template #rating="{ movie }"><div class="collection-inspector-personal-rating"><span>{{ t('averageRating', 'Voto medio') }}</span><strong v-if="watchedFor(movie).avgRating !== null">{{ formatCineClubRating(watchedFor(movie).avgRating) }}<small>/10</small></strong><span v-else class="collection-inspector-unrated">{{ t('notRated', 'Ancora da valutare') }}</span><span>{{ t('ratingCount', '{count} voti', { count: watchedFor(movie).ratingCount }) }}</span></div></template>
            <template #actions="{ movie }"><button class="collection-inspector-primary" type="button" aria-haspopup="dialog" @click="emit('openRatings', Number(movie.id))"><i class="fas fa-users" aria-hidden="true"></i><span>{{ t('screeningParticipants', 'Partecipanti') }}</span></button><p class="collection-row-genres">{{ formatCineClubDate(watchedFor(movie).watchDate) }}</p></template>
            <template #grid-rating="{ movie }"><div class="movie-rating movie-rating--personal club-average-rating"><span class="movie-rating-value">{{ formatCineClubRating(watchedFor(movie).avgRating) }}</span><span class="movie-rating-caption">{{ t('averageRating', 'Voto medio') }}</span></div></template>
            <template #grid-poster-actions="{ movie }">
                <button class="club-participants-button" type="button" aria-haspopup="dialog"
                    :aria-label="t('screeningParticipantsFor', 'Partecipanti · {title}', { title: movie.title })"
                    :title="t('screeningParticipants', 'Partecipanti')" @click.stop="emit('openRatings', Number(movie.id))">
                    <i class="fas fa-users" aria-hidden="true"></i>
                </button>
            </template>
            <template #row-actions="{ movie }">
                <button class="collection-inspector-action club-row-participants" type="button" aria-haspopup="dialog" @click.stop="emit('openRatings', Number(movie.id))">
                    <i class="fas fa-users" aria-hidden="true"></i>{{ t('screeningParticipants', 'Partecipanti') }}
                </button>
            </template>
            <template #exports><div class="cineclub-export-group"><button class="cineclub-export-btn" type="button" @click="exportFilms('csv')">CSV</button><button class="cineclub-export-btn" type="button" @click="exportFilms('json')">JSON</button></div></template>
        </CineClubMovieCollection>
    </div>
</template>

<style scoped>
.club-participants-button { position: absolute; z-index: 3; inset-block-start: 4px; inset-inline-start: 4px; display: grid; place-items: center; min-width: 44px; min-height: 44px; border: 1px solid var(--border-2); border-radius: var(--r-sm); background: var(--bg-2); color: var(--sand-soft); }
.club-participants-button:hover { background: var(--bg-4); color: var(--text-primary); }
.club-participants-button:focus-visible { outline: 2px solid var(--sand-soft); outline-offset: 2px; }
.club-average-rating { inset-inline: auto 4px; pointer-events: none; }
.club-row-participants { display: none; }
@media (max-width: 1180px) {
    .club-row-participants { display: inline-flex; width: auto; gap: var(--sp-2); min-height: 36px; align-items: center; }
}
</style>
