<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue';
import type { CineClubProposal } from '../../data/repositories/cineclub-repository';
import type { CineClubDataSource } from './cineclub.contract';
import { downloadCineClubFile } from './cineclub-format';
import { translate } from '../movies/movie-format';
import type { MovieSummary } from '../movies/movie.contract';
import CineClubMovieCollection from './CineClubMovieCollection.vue';
import CineClubVoteButtons from './CineClubVoteButtons.vue';
import { useCineClubI18n } from './use-cineclub-i18n';
import { CINECLUB_CALENDAR_CHANGED_EVENT } from '../../data/repositories/cineclub-calendar-types';
import { useScheduledMovies } from './use-scheduled-movies';
import { nextMovieScreening } from './cineclub-calendar-format';
import CineClubScheduleButton from './CineClubScheduleButton.vue';

const props = defineProps<{
    dataSource: CineClubDataSource;
    displayName?: string;
    searchQuery?: string;
}>();
const emit = defineEmits<{
    openMovie: [tmdbId: number];
    randomMovie: [tmdbId: number, origin?: DOMRectReadOnly];
    scheduleMovie: [film: CineClubProposal];
    openScreening: [id: string];
    'update:searchQuery': [query: string];
}>();
const t = useCineClubI18n();
const { events: scheduledEvents, loading: scheduleLoading, failed: scheduleFailed, load: loadSchedules } = useScheduledMovies(() => props.dataSource.calendar);

type ProposalSort = 'most-votes' | 'fewest-votes';
type ProposalView = 'grid' | 'list';

const proposals = ref<CineClubProposal[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const search = ref(props.searchQuery ?? '');
watch(() => props.searchQuery, value => { if (value !== undefined) search.value = value; });
watch(search, value => emit('update:searchQuery', value));
const sort = ref<ProposalSort>('most-votes');
const view = ref<ProposalView>(readView());
const pendingVote = ref<string | null>(null);
const filteredIds = ref<number[]>([]);
const collectionFilms = computed<MovieSummary[]>(() => visibleProposals.value.map(film => ({ id: film.tmdbId, title: film.title, posterPath: film.posterPath })));
function proposalFor(movie: MovieSummary): CineClubProposal { return proposals.value.find(film => film.tmdbId === Number(movie.id))!; }
let pollTimer: ReturnType<typeof setInterval> | null = null;

function readView(): ProposalView {
    try {
        return localStorage.getItem('cineclub-da-vedere-view') === 'list' ? 'list' : 'grid';
    } catch {
        return 'grid';
    }
}

const visibleProposals = computed(() => {
    return [...proposals.value].sort((a, b) => {
        const difference = sort.value === 'fewest-votes'
            ? a.votes.like - b.votes.like
            : b.votes.like - a.votes.like;
        return difference || a.title.localeCompare(b.title, 'it');
    });
});

function setView(nextView: ProposalView): void {
    view.value = nextView;
    try {
        localStorage.setItem('cineclub-da-vedere-view', nextView);
    } catch {
        // La preferenza di visualizzazione e facoltativa.
    }
}

async function load(silent = false): Promise<void> {
    if (silent && document.hidden) return;
    if (!silent) loading.value = true;
    if (!silent) error.value = null;
    try {
        proposals.value = await props.dataSource.getProposals();
        await loadSchedules(proposals.value.map(film => film.tmdbId));
    } catch (loadError) {
        if (!silent) {
            error.value = loadError instanceof Error ? loadError.message : t('unknownError', 'Errore sconosciuto');
        }
    } finally {
        if (!silent) loading.value = false;
    }
}

function refreshWhenVisible(): void {
    if (!document.hidden) void load(true);
}

function updateVoteLocally(
    proposal: CineClubProposal,
    nextVote: 'like' | null
): void {
    const previousVote = proposal.myVote;
    const name = props.displayName?.trim() || 'Tu';
    if (previousVote === 'like') {
        proposal.votes.like = Math.max(0, proposal.votes.like - 1);
        proposal.voters.like = proposal.voters.like.filter(voter => voter !== name);
    }
    if (nextVote) {
        proposal.votes[nextVote] += 1;
        if (!proposal.voters[nextVote].includes(name)) proposal.voters[nextVote].push(name);
    }
    proposal.myVote = nextVote;
}

async function toggleVote(proposal: CineClubProposal): Promise<void> {
    if (pendingVote.value) return;
    pendingVote.value = proposal.id;
    error.value = null;
    try {
        if (proposal.myVote === 'like') {
            await props.dataSource.removeVote(proposal.id);
            updateVoteLocally(proposal, null);
            if (proposal.votes.like === 0) {
                proposals.value = proposals.value.filter(film => film.id !== proposal.id);
            }
        } else {
            await props.dataSource.vote({ proposal_id: proposal.id, vote_type: 'like' });
            updateVoteLocally(proposal, 'like');
        }
        void window.cineclubMembership?.refreshProposalLikes?.().catch(console.warn);
    } catch (voteError) {
        error.value = t('voteError', 'Impossibile salvare il voto. Riprova.');
    } finally {
        pendingVote.value = null;
    }
}

function showRandomProposal(...origin: [DOMRectReadOnly?]): void {
    if (proposals.value.length < 2) return;
    const proposal = proposals.value[Math.floor(Math.random() * proposals.value.length)];
    emit('randomMovie', proposal.tmdbId, ...origin);
}

function exportProposals(format: 'csv' | 'json'): void {
    const rows = visibleProposals.value.filter(film => filteredIds.value.includes(film.tmdbId));
    if (rows.length === 0) return;
    if (format === 'csv') {
        const header = 'Titolo,Preferenze\n';
        const body = rows.map(proposal =>
            `"${proposal.title.replace(/"/g, '""')}",${proposal.votes.like}`
        ).join('\n');
        downloadCineClubFile(`\uFEFF${header}${body}`, 'cineclub-da-vedere.csv', 'text/csv;charset=utf-8;');
        return;
    }
    downloadCineClubFile(JSON.stringify(rows.map(proposal => ({
        titolo: proposal.title,
        preferenze: proposal.votes.like
    })), null, 2), 'cineclub-da-vedere.json', 'application/json');
}

defineExpose({ load });
function stopPolling(): void {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
    document.removeEventListener('visibilitychange', refreshWhenVisible);
    document.removeEventListener('cineclubFilmChanged', refreshWhenVisible);
    window.removeEventListener(CINECLUB_CALENDAR_CHANGED_EVENT, refreshWhenVisible);
}
function startPolling(): void {
    if (pollTimer) return;
    pollTimer = setInterval(() => void load(true), 30_000);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    document.addEventListener('cineclubFilmChanged', refreshWhenVisible);
    window.addEventListener(CINECLUB_CALENDAR_CHANGED_EVENT, refreshWhenVisible);
}
onMounted(() => {
    void load();
    startPolling();
});
onActivated(() => { if (!pollTimer) void load(true); startPolling(); });
onDeactivated(stopPolling);
onBeforeUnmount(stopPolling);
</script>

<template>
    <div data-testid="cineclub-proposals" class="cineclub-da-vedere-container">
        <CineClubMovieCollection :films="collectionFilms" :title="translate('pages.watchlist.title', 'Da Vedere')" prefix="cineclub-da-vedere" search-id="cineclub-proposals-search" list-type="watchlist"
            :loading="loading" :error="error" v-model:search-query="search" :view="view" v-model:sort="sort" :random="true"
            :sort-options="[{ value: 'most-votes', label: t('mostPreferences', 'Più preferenze') }, { value: 'fewest-votes', label: t('fewestPreferences', 'Meno preferenze') }]"
            :empty-text="t('noProposals', 'Nessun film proposto ancora. Sii il primo a proporre un film!')"
            @update:view="setView" @open="emit('openMovie', $event)" @random="showRandomProposal" @retry="load()" @filtered-ids="filteredIds = $event">
            <template #row-meta="{ movie }"><p class="collection-row-genres">{{ t('preferences', '{count} preferenze', { count: proposalFor(movie).votes.like }) }}</p></template>
            <template #actions="{ movie }">
                <CineClubVoteButtons :film="proposalFor(movie)" :pending="pendingVote !== null" @vote="toggleVote" />
                <CineClubScheduleButton v-if="dataSource.calendar" class="collection-inspector-action" :film="proposalFor(movie)"
                    :event="nextMovieScreening(scheduledEvents, Number(movie.id))" :loading="scheduleLoading" :failed="scheduleFailed"
                    @schedule="emit('scheduleMovie', $event)" @open-screening="emit('openScreening', $event)" />
            </template>
            <template #grid-actions="{ movie }"><div class="card-actions"><div class="movie-actions">
                <CineClubVoteButtons :film="proposalFor(movie)" :pending="pendingVote !== null" @vote="toggleVote" />
                <CineClubScheduleButton v-if="dataSource.calendar" class="action-btn cineclub-schedule-btn" :film="proposalFor(movie)" icon-only
                    :event="nextMovieScreening(scheduledEvents, Number(movie.id))" :loading="scheduleLoading" :failed="scheduleFailed"
                    @schedule="emit('scheduleMovie', $event)" @open-screening="emit('openScreening', $event)" />
            </div></div></template>
            <template #exports><div class="cineclub-export-group"><button class="cineclub-export-btn" type="button" @click="exportProposals('csv')">CSV</button><button class="cineclub-export-btn" type="button" @click="exportProposals('json')">JSON</button></div></template>
        </CineClubMovieCollection>
    </div>
</template>
