<script setup lang="ts">
import { inject, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue';
import type { CineClubSummary } from '../../data/repositories/cineclub-repository';
import { useCineClubI18n } from './use-cineclub-i18n';
import { useSessionStore } from '../../stores/session';
import CineClubDashboard from './CineClubDashboard.vue';
import CineClubLobby from './CineClubLobby.vue';
import CineClubProposals from './CineClubProposals.vue';
import CineClubRatingModal from './CineClubRatingModal.vue';
import CineClubUsers from './CineClubUsers.vue';
import CineClubWatched from './CineClubWatched.vue';
import { CINECLUB_DATA_SOURCE, type CineClubActionContext, type CineClubDataSource, type CineClubSection } from './cineclub.contract';
import CineClubProposalPicker from './CineClubProposalPicker.vue';
import CineClubInvitePopover from './CineClubInvitePopover.vue';
import CineClubMembersPopover from './CineClubMembersPopover.vue';
import CineClubScheduleModal from './CineClubScheduleModal.vue';
import CineClubCalendarDialog from './CineClubCalendarDialog.vue';
import CineClubCalendarPopover from './CineClubCalendarPopover.vue';
import type { CineClubScreening } from '../../data/repositories/cineclub-calendar-types';

const emit = defineEmits<{
    enter: []; exit: []; sectionChange: [section: CineClubSection]; clubChange: [club: CineClubSummary | null];
    openMovie: [tmdbId: number]; randomMovie: [tmdbId: number, origin?: DOMRectReadOnly];
}>();
const directory = inject(CINECLUB_DATA_SOURCE);
if (!directory) throw new Error('CineClubDataSource non configurato');
const session = useSessionStore();
const clubs = ref<CineClubSummary[]>([]);
const activeClub = shallowRef<CineClubSummary | null>(null);
const dataSource = shallowRef<CineClubDataSource | null>(null);
const checked = ref(false);
const loading = ref(false);
const loadError = ref<string | null>(null);
const busy = ref<'create' | 'join' | null>(null);
const createError = ref<string | null>(null);
const joinError = ref<string | null>(null);
const entered = ref(false);
const activeSection = ref<CineClubSection>('dashboard');
const selectedRatingsMovie = ref<number | null>(null);
const displayName = ref('');
const t = useCineClubI18n();
const searchQuery = ref('');
const sectionBackButton = ref<HTMLButtonElement | null>(null);
const clubHeading = ref<HTMLElement | null>(null);
const calendarOpen = ref(false);
const membersOpen = ref(false);
const calendarDayOpen = ref(false);
const calendarDate = ref<string | null>(null);
const schedulingFilm = shallowRef<{ tmdbId: number; title: string; posterPath: string | null } | null>(null);
const editingScreening = shallowRef<CineClubScreening | null>(null);
const calendarScreeningId = ref<string | null>(null);
const pickerOpen = ref(false);
const pickerLikedClubIds = ref<string[]>([]);
const pickerConfirming = ref(false);
const pickerMovieTitle = ref('');
const scrollPositions: Partial<Record<CineClubSection, number>> = {};
let dashboardTrigger: HTMLElement | null = null;
let modalTransition = 0;
let generation = 0;
let listRequest = 0;
let pendingProposal: ((context: CineClubActionContext | null) => void) | null = null;

function settleProposal(context: CineClubActionContext | null): void {
    const resolve = pendingProposal;
    pendingProposal = null;
    pickerOpen.value = false;
    pickerConfirming.value = false;
    resolve?.(context);
}

function chooseProposalClub(movie: { tmdbId: number; title: string; likedClubIds?: string[] }): Promise<CineClubActionContext | null> {
    if (!session.authenticated || pendingProposal || !clubs.value.length) return Promise.resolve(null);
    pickerMovieTitle.value = movie.title;
    pickerLikedClubIds.value = movie.likedClubIds ?? [];
    pickerOpen.value = true;
    return new Promise(resolve => { pendingProposal = resolve; });
}

async function confirmProposalClub(clubId: string): Promise<void> {
    if (!pendingProposal || pickerConfirming.value) return;
    const request = pendingProposal;
    const requestEpoch = generation;
    const requestUserId = session.userId;
    pickerConfirming.value = true;
    await initialize();
    if (pendingProposal !== request || generation !== requestEpoch || session.userId !== requestUserId) return;
    const club = clubs.value.find(item => item.id === clubId);
    if (loadError.value || !session.authenticated || !club) {
        pickerConfirming.value = false;
        return;
    }
    const epoch = generation;
    const dataSource = directory.forClub(club.id);
    settleProposal({
        clubId: club.id,
        clubName: club.name,
        dataSource,
        isValid: () => session.authenticated && session.userId === requestUserId && generation === epoch
            && clubs.value.some(item => item.id === club.id)
    });
}

function resetView(): void {
    activeSection.value = 'dashboard'; selectedRatingsMovie.value = null;
    searchQuery.value = ''; dashboardTrigger = null; closeMembers();
    ++modalTransition; calendarOpen.value = false; calendarDayOpen.value = false; calendarDate.value = null;
    schedulingFilm.value = null; editingScreening.value = null; calendarScreeningId.value = null;
    for (const section of Object.keys(scrollPositions) as CineClubSection[]) delete scrollPositions[section];
    emit('sectionChange', 'dashboard');
}

async function initialize(): Promise<void> {
    displayName.value = window.authManager?.getDisplayName?.()?.trim() || t('you', 'Tu');
    if (!session.authenticated) { reset(); return; }
    const request = ++listRequest;
    const epoch = generation;
    loading.value = true; loadError.value = null;
    try {
        const result = await directory.listClubs();
        if (epoch !== generation || request !== listRequest) return;
        clubs.value = result; checked.value = true;
        if (activeClub.value && !result.some(club => club.id === activeClub.value?.id)) showLobby();
    } catch {
        if (epoch === generation && request === listRequest) loadError.value = t('clubsError', 'Impossibile caricare i tuoi club.');
    } finally {
        if (epoch === generation && request === listRequest) loading.value = false;
    }
}

async function open(): Promise<void> {
    if (!session.authenticated) return;
    entered.value = true; emit('enter'); emit('sectionChange', activeSection.value);
    if (!checked.value && !loading.value) await initialize();
}
async function openActivity(clubId: string, section: CineClubSection, screeningId?: string): Promise<void> {
    const userId = session.userId;
    const epoch = generation;
    const valid = () => !!userId && session.authenticated && session.userId === userId && generation === epoch;
    if (!valid()) return;
    // Revalidate membership before opening persisted notification context.
    await initialize();
    if (!valid()) return;
    const club = clubs.value.find(item => item.id === clubId);
    if (loadError.value || !club) throw new Error('CineClub non disponibile');
    await open();
    if (!valid()) return;
    await selectClub(club);
    if (valid()) { calendarScreeningId.value = screeningId ?? null; await navigateTo(section); }
}
function enter(): void { void open(); }
function exit(): void {
    closeCalendar(); closeMembers(); entered.value = false; selectedRatingsMovie.value = null;
    schedulingFilm.value = null; editingScreening.value = null;
}

async function selectClub(club: CineClubSummary): Promise<void> {
    dataSource.value = directory.forClub(club.id); activeClub.value = club;
    resetView(); emit('clubChange', club);
    await nextTick();
    clubHeading.value?.focus({ preventScroll: true });
    const content = document.querySelector<HTMLElement>('.page-content');
    if (content) content.scrollTop = 0;
}
function showLobby(): void {
    activeClub.value = null; dataSource.value = null; resetView(); emit('clubChange', null);
    void nextTick(() => document.getElementById('club-lobby-title')?.focus({ preventScroll: true }));
}

async function submit(kind: 'create' | 'join', value: string): Promise<void> {
    if (busy.value || !session.authenticated) return;
    const text = value.trim();
    const error = kind === 'create' ? createError : joinError;
    error.value = null;
    if (kind === 'create' && (Array.from(text).length < 2 || Array.from(text).length > 80)) {
        error.value = t('clubNameInvalid', 'Inserisci un nome da 2 a 80 caratteri.'); return;
    }
    if (kind === 'join' && (!text || text.length > 128)) {
        error.value = t('inviteRequired', 'Inserisci un codice'); return;
    }
    const epoch = generation;
    busy.value = kind;
    try {
        const club = kind === 'create' ? await directory.createClub(text) : await directory.join(text);
        if (epoch !== generation) return;
        // Non permettere a una lista precedente alla scrittura di sovrascrivere il nuovo club.
        ++listRequest; loading.value = false; loadError.value = null;
        clubs.value = [...clubs.value.filter(item => item.id !== club.id), club]; checked.value = true;
        await selectClub(club);
    } catch {
        if (epoch === generation) error.value = kind === 'create'
            ? t('createClubError', 'Impossibile creare il club. Riprova.')
            : t('joinClubError', 'Impossibile entrare. Controlla il codice e riprova.');
    } finally { if (epoch === generation) busy.value = null; }
}

async function navigateTo(section: CineClubSection): Promise<void> {
    if (!activeClub.value) return;
    closeMembers();
    // Keep notification and legacy navigation links opening the calendar in a popup.
    if (section === 'calendario') {
        if (calendarScreeningId.value) await openCalendarDay(null, calendarScreeningId.value);
        else openCalendar();
        return;
    }
    closeCalendar();
    if (section === activeSection.value) return;
    const content = document.querySelector<HTMLElement>('.page-content');
    scrollPositions[activeSection.value] = content?.scrollTop ?? 0;
    if (activeSection.value === 'dashboard') dashboardTrigger = document.activeElement as HTMLElement | null;
    activeSection.value = section; selectedRatingsMovie.value = null; emit('sectionChange', section);
    await nextTick();
    const focusTarget = section === 'dashboard'
        ? (dashboardTrigger?.isConnected ? dashboardTrigger : clubHeading.value)
        : sectionBackButton.value;
    focusTarget?.focus({ preventScroll: true });
    if (content) content.scrollTop = scrollPositions[section] ?? 0;
}
function openCalendar(): void {
    if (!entered.value || !dataSource.value?.calendar || schedulingFilm.value) return;
    closeMembers(); closeCalendar(); calendarOpen.value = true;
}
function openMembers(): void {
    if (!entered.value || !dataSource.value || schedulingFilm.value) return;
    closeCalendar(); membersOpen.value = true;
}
function closeMembers(): void { membersOpen.value = false; }
async function openCalendarDay(date: string | null = null, screeningId: string | null = null): Promise<void> {
    const source = dataSource.value;
    if (!source?.calendar || !entered.value || schedulingFilm.value) return;
    closeMembers(); closeCalendar();
    const version = modalTransition;
    // Close the small calendar before taking focus in the day's event window.
    await nextTick();
    if (version !== modalTransition || source !== dataSource.value || !entered.value) return;
    calendarDate.value = date; calendarScreeningId.value = screeningId; calendarDayOpen.value = true;
}
function closeCalendar(): void {
    ++modalTransition; calendarOpen.value = false; calendarDayOpen.value = false;
    calendarDate.value = null; calendarScreeningId.value = null;
}
async function openScreeningMovie(tmdbId: number): Promise<void> {
    const source = dataSource.value;
    closeCalendar();
    const version = modalTransition;
    await nextTick();
    if (version === modalTransition && source === dataSource.value && entered.value) emit('openMovie', tmdbId);
}
async function scheduleMovie(film: { tmdbId: number; title: string; posterPath: string | null }, screening: CineClubScreening | null = null): Promise<void> {
    const source = dataSource.value;
    if (!source?.calendar) return;
    closeMembers(); closeCalendar();
    const version = modalTransition;
    // Release the calendar's focus and scroll lock before opening the edit form.
    await nextTick();
    if (version !== modalTransition || source !== dataSource.value || !entered.value) return;
    editingScreening.value = screening; schedulingFilm.value = film;
}
function editScreening(screening: CineClubScreening): void {
    if (screening.canManage) void scheduleMovie(screening, screening);
}
async function finishScheduling(id: string | null): Promise<void> {
    const source = dataSource.value;
    const version = ++modalTransition;
    schedulingFilm.value = null; editingScreening.value = null;
    await nextTick();
    if (id && version === modalTransition && source === dataSource.value && entered.value) await openCalendarDay(null, id);
}
function reset(): void {
    settleProposal(null);
    ++generation; ++listRequest;
    clubs.value = []; checked.value = false; loading.value = false; loadError.value = null;
    busy.value = null; createError.value = null; joinError.value = null; entered.value = false;
    showLobby();
}
onBeforeUnmount(() => { ++modalTransition; settleProposal(null); });
defineExpose({ initialize, open, openActivity, enter, exit, navigateTo, reset,
    get isMember() { return activeClub.value !== null; },
    get activeClub() { return activeClub.value; },
    get dataSource() { return dataSource.value; },
    get clubs() { return clubs.value; },
    get hasClubs() { return clubs.value.length > 0; },
    contextForClub(clubId: string) {
        const club = clubs.value.find(item => item.id === clubId);
        if (!club || !session.authenticated) return null;
        const epoch = generation;
        const userId = session.userId;
        return { clubId: club.id, clubName: club.name, dataSource: directory.forClub(club.id),
            isValid: () => session.authenticated && session.userId === userId && generation === epoch && clubs.value.some(item => item.id === club.id) };
    },
    chooseProposalClub
});
</script>

<template>
    <CineClubProposalPicker v-if="pickerOpen" :clubs="clubs" :active-club-id="activeClub?.id ?? null"
        :loading="loading" :error="loadError" :confirming="pickerConfirming" :movie-title="pickerMovieTitle" :liked-club-ids="pickerLikedClubIds"
        @confirm="confirmProposalClub" @cancel="settleProposal(null)" @retry="initialize" />
    <div v-if="entered" data-testid="cineclub-feature">
        <CineClubLobby v-if="!activeClub" :clubs="clubs" :loading="loading" :error="loadError" :busy="busy"
            :create-error="createError" :join-error="joinError" @select="selectClub" @create="submit('create', $event)"
            @join="submit('join', $event)" @retry="initialize" />
        <div v-else-if="dataSource" :key="activeClub.id" class="club-workspace"
            :class="{ 'club-workspace--home': activeSection === 'dashboard' }" :data-active-club="activeClub.id">
            <header class="club-identity">
                <nav class="cineclub-navigation club-navigation" :aria-label="t('navigation', 'Navigazione CineClub')">
                    <button id="cineclub-back-button" class="btn-secondary cineclub-back-button" type="button" @click="showLobby">
                        <i class="fas fa-arrow-left" aria-hidden="true"></i>
                        {{ t('myClubs', 'I tuoi club') }}
                    </button>
                </nav>
                <div class="club-identity-name">
                    <h1 ref="clubHeading" tabindex="-1">{{ activeClub.name }}</h1>
                    <span v-if="activeClub.role === 'admin'" class="cineclub-admin-badge club-role">{{ t('admin', 'Admin') }}</span>
                </div>
                <div class="club-header-actions">
                    <button v-if="dataSource.calendar" id="club-calendar-tab" class="club-header-action club-calendar-button" type="button"
                        :aria-label="t('calendar.title', 'Calendario del CineClub')" :title="t('calendar.title', 'Calendario del CineClub')"
                        :aria-expanded="calendarOpen" aria-haspopup="dialog" aria-controls="club-calendar-popover" @click="calendarOpen ? closeCalendar() : openCalendar()">
                        <i class="fas fa-calendar-alt" aria-hidden="true"></i>
                    </button>
                    <button id="cineclub-members-button" class="club-header-action" type="button"
                        :aria-label="t('clubMembers', 'Membri del club')" :title="t('clubMembers', 'Membri del club')"
                        :aria-expanded="membersOpen" aria-haspopup="dialog" aria-controls="cineclub-members-panel" @click="membersOpen ? closeMembers() : openMembers()">
                        <i class="fas fa-users" aria-hidden="true"></i>
                    </button>
                </div>
            </header>
            <div v-if="activeSection !== 'dashboard'" class="club-navigation club-section-navigation">
                <button id="cineclub-section-back-button" ref="sectionBackButton" class="btn-secondary cineclub-back-button" type="button" @click="navigateTo('dashboard')">
                    <i class="fas fa-arrow-left" aria-hidden="true"></i>{{ t('homeCarousel.home', 'Home') }}
                </button>
            </div>
            <CineClubDashboard v-show="activeSection === 'dashboard' || activeSection === 'statistiche'"
                :id="activeSection === 'statistiche' ? 'cineclub-statistiche-page' : undefined"
                :show-statistics="activeSection === 'statistiche'" :data-source="dataSource"
                :active="(activeSection === 'dashboard' || activeSection === 'statistiche') && !calendarOpen && !calendarDayOpen && !membersOpen"
                @navigate="navigateTo" @open-movie="emit('openMovie', $event)" @open-ratings="selectedRatingsMovie = $event"
                @schedule-movie="scheduleMovie" @open-screening="openCalendarDay(null, $event)" />
            <section v-show="activeSection !== 'dashboard' && activeSection !== 'statistiche'" :id="activeSection === 'dashboard' || activeSection === 'statistiche' ? undefined : `cineclub-${activeSection}-page`" class="cineclub-page">
                <KeepAlive :include="['CineClubProposals', 'CineClubWatched']">
                    <CineClubProposals v-if="activeSection === 'da-vedere'" :data-source="dataSource" :display-name="displayName" v-model:search-query="searchQuery"
                        @open-movie="emit('openMovie', $event)" @random-movie="(...args) => emit('randomMovie', ...args)" @schedule-movie="scheduleMovie" @open-screening="openCalendarDay(null, $event)" />
                    <CineClubWatched v-else-if="activeSection === 'visti'" :data-source="dataSource" v-model:search-query="searchQuery" @open-movie="emit('openMovie', $event)" @open-ratings="selectedRatingsMovie = $event" />
                    <CineClubUsers v-else-if="activeSection === 'utenti'" :data-source="dataSource" @open-ratings="selectedRatingsMovie = $event" />
                </KeepAlive>
            </section>
            <CineClubRatingModal v-if="selectedRatingsMovie !== null" :data-source="dataSource" :tmdb-id="selectedRatingsMovie" @close="selectedRatingsMovie = null" />
            <CineClubMembersPopover v-if="membersOpen" :source="dataSource" @close="closeMembers" @view-all="navigateTo('utenti')">
                <CineClubInvitePopover :club="activeClub" />
            </CineClubMembersPopover>
            <CineClubCalendarPopover v-if="calendarOpen && dataSource.calendar" :source="dataSource.calendar" :club-id="activeClub.id"
                @close="closeCalendar" @open-day="openCalendarDay" />
            <CineClubCalendarDialog v-if="calendarDayOpen && dataSource.calendar" :source="dataSource.calendar" :club-id="activeClub.id"
                :initial-screening-id="calendarScreeningId" :initial-date="calendarDate" @close="closeCalendar" @edit="editScreening" @open-movie="openScreeningMovie" />
            <CineClubScheduleModal v-if="schedulingFilm && dataSource.calendar" :source="dataSource.calendar" :data-source="dataSource"
                :club-id="activeClub.id" :film="schedulingFilm" :screening="editingScreening" :current-user-id="session.userId ?? ''"
                @saved="finishScheduling" @cancel="finishScheduling(editingScreening?.id ?? null)" />
        </div>
    </div>
</template>

<style scoped>
.club-workspace { width: 100%; max-width: 1320px; min-width: 0; margin-inline: auto; }
.club-workspace--home { max-width: 1440px; }
.club-navigation { width: auto; min-width: 0; margin: 0; }
.club-navigation .cineclub-back-button { background: transparent; border-color: transparent; box-shadow: none; padding-inline: 0; color: var(--text-secondary); }
.club-navigation .cineclub-back-button:hover { background: transparent; color: var(--text-primary); }
.club-section-navigation { flex-shrink: 0; margin-bottom: 12px; }
.club-identity { display: grid; flex-shrink: 0; grid-template-columns: 160px minmax(0, 1fr) 160px; align-items: center; gap: 16px; min-height: 80px; padding: 8px 0; border-bottom: 1px solid var(--border-color); margin-bottom: 18px; }
.club-identity-name { grid-column: 2; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; }
.club-identity h1 { font: 400 clamp(2rem, 3.5vw, 2.8rem)/1.12 var(--font-editorial); letter-spacing: -.02em; margin: 0; overflow-wrap: anywhere; }
.club-header-actions { grid-column: 3; justify-self: end; display: flex; gap: 4px; }
.club-header-action { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--action-club-text); font-size: 20px; cursor: pointer; }
.club-header-action[aria-expanded="true"] { border-color: var(--action-club-border); background: var(--action-club-bg); }
.club-header-action:focus-visible { outline: 2px solid var(--sand); outline-offset: 3px; }
@media (hover: hover) and (pointer: fine) { .club-header-action:hover { background: var(--action-club-hover); } }
@media (max-width: 680px) { .club-identity { grid-template-columns: minmax(0, 1fr) auto; gap: 6px; padding-block: 8px; } .club-identity-name { grid-column: 1 / -1; grid-row: 2; } .club-header-actions { grid-column: 2; grid-row: 1; } }
</style>
