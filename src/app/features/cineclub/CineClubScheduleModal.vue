<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { CINECLUB_CALENDAR_CHANGED_EVENT, type CineClubCalendarDataSource, type CineClubScreening } from '../../data/repositories/cineclub-calendar-types';
import type { CineClubUser } from '../../data/repositories/cineclub-repository';
import type { CineClubDataSource } from './cineclub.contract';
import { activateModalAccessibility, deactivateModalAccessibility, isTopModalAccessibility } from '../../../js/utils/modal-accessibility.js';
import { cineClubPosterUrl } from './cineclub-format';
import { screeningDateParts, screeningInstant } from './cineclub-calendar-format';
import { useCineClubI18n } from './use-cineclub-i18n';

const props = defineProps<{ source: CineClubCalendarDataSource; dataSource: CineClubDataSource; clubId: string; film: { tmdbId: number; title: string; posterPath: string | null }; screening?: CineClubScreening | null; currentUserId: string }>();
const emit = defineEmits<{ saved: [id: string]; cancel: [] }>();
const t = useCineClubI18n();
const dialog = ref<HTMLElement | null>(null);
const date = ref('');
const time = ref('');
const location = ref('');
const inviteAll = ref(true);
const participantIds = ref<string[]>([]);
const users = ref<CineClubUser[]>([]);
const usersLoading = ref(false);
const usersError = ref('');
const error = ref('');
const saving = ref(false);
const zone = ref(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
const creatorId = computed(() => props.screening?.createdBy ?? props.currentUserId);
const invitees = computed(() => users.value.filter(user => user.userId !== creatorId.value));
const selectedFilm = computed(() => props.screening ?? props.film);
const poster = computed(() => cineClubPosterUrl(selectedFilm.value.posterPath, 'w185'));
let disposed = false;
let closed = false;
let epoch = 0;
let userRequest = 0;
const readableError = (cause: unknown, fallback: string) => cause instanceof Error && cause.message ? cause.message : fallback;
function valid(context: number): boolean { return !disposed && !closed && context === epoch; }
async function loadUsers(): Promise<void> {
    const context = epoch;
    const request = ++userRequest;
    usersLoading.value = true;
    usersError.value = '';
    try {
        const result = await props.dataSource.getUsers();
        if (!valid(context) || request !== userRequest) return;
        users.value = result;
    } catch (cause) {
        if (valid(context) && request === userRequest) usersError.value = readableError(cause, t('calendar.membersError', 'Impossibile caricare i membri. Riprova.'));
    } finally { if (valid(context) && request === userRequest) usersLoading.value = false; }
}
function close(): void {
    if (saving.value || closed) return;
    closed = true;
    epoch++;
    emit('cancel');
}
function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && isTopModalAccessibility(dialog.value)) { event.preventDefault(); event.stopPropagation(); close(); }
}
function onBackdrop(event: MouseEvent): void { if (event.target === event.currentTarget) close(); }
async function showError(text: string): Promise<void> {
    error.value = text;
    await nextTick();
    dialog.value?.querySelector<HTMLElement>('[role="alert"]')?.focus();
}
async function save(): Promise<void> {
    if (saving.value || disposed || closed) return;
    error.value = '';
    if (props.screening && (!props.screening.canManage || props.screening.status !== 'scheduled' || Date.parse(props.screening.startsAt) <= Date.now())) {
        await showError(t('calendar.cannotEdit', 'Questa proiezione non può essere modificata.'));
        return;
    }
    if (!date.value || !time.value) { await showError(t('calendar.dateRequired', 'Scegli data e ora.')); return; }
    let instant: string | null = null;
    try { instant = screeningInstant(date.value, time.value, zone.value, props.screening?.startsAt); } catch { /* invalid zone/date */ }
    if (!instant) { await showError(t('calendar.invalidTime', 'Questa data o ora non esiste nel fuso orario indicato. Scegli un altro orario.')); return; }
    if (Date.parse(instant) <= Date.now()) { await showError(t('calendar.futureRequired', 'Scegli una data e un’ora future.')); return; }
    if (location.value.trim().length > 300) { await showError(t('calendar.locationLimit', 'Il luogo può contenere al massimo 300 caratteri.')); return; }
    const selected = [...new Set(participantIds.value)].filter(id => invitees.value.some(user => user.userId === id));
    if (!inviteAll.value && (usersLoading.value || usersError.value)) { await showError(t('calendar.membersRequired', 'Carica i membri prima di scegliere gli invitati.')); return; }
    if (!inviteAll.value && invitees.value.length && !selected.length) { await showError(t('calendar.selectRecipient', 'Seleziona almeno una persona da invitare.')); return; }
    const context = epoch;
    const clubId = props.clubId;
    saving.value = true;
    try {
        const id = await props.source.saveScreening({
            ...(props.screening ? { id: props.screening.id } : {}), tmdbId: selectedFilm.value.tmdbId,
            startsAt: instant, timeZone: zone.value, location: location.value.trim() || null,
            inviteAll: inviteAll.value, participantIds: inviteAll.value ? [] : selected
        });
        if (!valid(context)) return;
        window.dispatchEvent(new CustomEvent(CINECLUB_CALENDAR_CHANGED_EVENT, { detail: { clubId, screeningId: id } }));
        window.dispatchEvent(new Event('movietracker:notifications-changed'));
        closed = true;
        emit('saved', id);
    } catch (cause) {
        if (valid(context)) await showError(readableError(cause, t('calendar.saveError', 'La modifica non è stata salvata. Riprova.')));
    } finally { if (!disposed && context === epoch) saving.value = false; }
}
watch(() => [props.source, props.dataSource, props.clubId, props.currentUserId, props.screening, props.film.tmdbId] as const, () => {
    epoch++; closed = false; saving.value = false; error.value = ''; users.value = [];
    const event = props.screening;
    zone.value = event?.timeZone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    const initial = event ? screeningDateParts(event.startsAt, zone.value) : null;
    date.value = initial?.date ?? ''; time.value = initial?.time ?? ''; location.value = event?.location ?? '';
    inviteAll.value = event?.inviteAll ?? true;
    participantIds.value = event?.participants.filter(person => person.userId !== creatorId.value).map(person => person.userId) ?? [];
    void loadUsers();
}, { immediate: true });
onMounted(async () => { document.addEventListener('keydown', onKeydown); await nextTick(); if (!disposed) activateModalAccessibility(dialog.value, '#cineclub-screening-date'); });
onBeforeUnmount(() => { disposed = true; epoch++; document.removeEventListener('keydown', onKeydown); deactivateModalAccessibility(dialog.value); });
</script>

<template>
    <Teleport to="body">
        <div class="schedule-backdrop" @click="onBackdrop">
            <section ref="dialog" class="schedule-modal" role="dialog" aria-modal="true" aria-labelledby="screening-modal-title" tabindex="-1">
                <header><h2 id="screening-modal-title">{{ screening ? t('calendar.editTitle', 'Modifica proiezione') : t('calendar.scheduleTitle', 'Organizza una proiezione') }}</h2><button type="button" class="schedule-close" :aria-label="t('calendar.close', 'Chiudi')" :disabled="saving" @click="close"><i class="fas fa-times" aria-hidden="true"></i></button></header>
                <div class="schedule-film"><img v-if="poster" :src="poster" alt="" width="44" height="66"><strong>{{ selectedFilm.title }}</strong></div>
                <form novalidate :aria-busy="saving" @submit.prevent="save">
                    <div v-if="error" class="schedule-error" role="alert" tabindex="-1">{{ error }}</div>
                    <div class="schedule-datetime"><label for="cineclub-screening-date">{{ t('calendar.date', 'Data') }}<input id="cineclub-screening-date" v-model="date" type="date" required :disabled="saving" aria-describedby="screening-timezone"></label><label for="cineclub-screening-time">{{ t('calendar.time', 'Ora') }}<input id="cineclub-screening-time" v-model="time" type="time" required :disabled="saving" aria-describedby="screening-timezone"></label></div>
                    <p id="screening-timezone" class="schedule-hint">{{ t('calendar.timezone', 'Fuso orario') }}: {{ zone }}</p>
                    <label for="cineclub-screening-location">{{ t('calendar.location', 'Luogo (facoltativo)') }}<input id="cineclub-screening-location" v-model="location" type="text" maxlength="300" :disabled="saving" :placeholder="t('calendar.locationPlaceholder', 'Es. a casa di…')"></label>
                    <fieldset :disabled="saving"><legend>{{ t('calendar.recipients', 'Chi inviti?') }}</legend><label class="schedule-choice"><input v-model="inviteAll" type="radio" name="screening-audience" :value="true">{{ t('calendar.allMembers', 'Tutti i membri') }}</label><label class="schedule-choice"><input v-model="inviteAll" type="radio" name="screening-audience" :value="false">{{ t('calendar.choosePeople', 'Scegli persone') }}</label>
                        <template v-if="!inviteAll"><p v-if="usersLoading" role="status">{{ t('calendar.membersLoading', 'Caricamento membri…') }}</p><div v-else-if="usersError" role="alert"><p>{{ usersError }}</p><button type="button" @click="loadUsers">{{ t('calendar.retry', 'Riprova') }}</button></div><div v-else class="schedule-members"><p v-if="!invitees.length" class="schedule-hint">{{ t('calendar.onlyYou', 'Per ora sei l’unico membro del CineClub.') }}</p><label v-for="user in invitees" :key="user.userId" class="schedule-choice"><input v-model="participantIds" type="checkbox" :value="user.userId">{{ user.displayName }}</label></div></template>
                    </fieldset>
                    <p class="schedule-hint">{{ t('calendar.creatorIncluded', 'Chi organizza è sempre incluso.') }}</p>
                    <p v-if="screening" class="schedule-hint">{{ t('calendar.resetHint', 'Cambiare data, ora o luogo azzera le conferme degli altri invitati.') }}</p>
                    <footer><button type="button" :disabled="saving" @click="close">{{ t('calendar.dismiss', 'Indietro') }}</button><button type="submit" class="schedule-submit" :disabled="saving">{{ saving ? t('calendar.saving', 'Salvataggio…') : t('calendar.save', 'Salva proiezione') }}</button></footer>
                </form>
            </section>
        </div>
    </Teleport>
</template>

<style scoped>
.schedule-backdrop { position: fixed; inset: 0; z-index: var(--z-modal); display: grid; place-items: center; padding: var(--sp-4h); background: rgb(0 0 0 / .72); }
.schedule-modal { width: min(100%, 520px); max-height: calc(100dvh - 40px); overflow: auto; overflow-wrap: anywhere; padding: var(--sp-5); color: var(--text-primary); background: var(--bg-3); border-radius: var(--r-md); box-shadow: 0 18px 56px rgb(0 0 0 / .45); }
.schedule-modal header { display: flex; align-items: start; gap: var(--sp-3); justify-content: space-between; }
.schedule-modal h2 { margin: 0; padding-top: var(--sp-2); font: var(--title-dialog); }
.schedule-modal button { min-height: 44px; min-width: 44px; padding: var(--sp-2h) var(--sp-4); color: inherit; background: transparent; border: 1px solid var(--border-color); border-radius: var(--r-sm); font: inherit; cursor: pointer; }
.schedule-modal .schedule-close { flex-shrink: 0; border: 0; padding: var(--sp-2h); }
.schedule-modal button:disabled { opacity: .5; cursor: default; }
.schedule-modal button:hover:not(:disabled) { background: var(--bg-2); }
.schedule-modal .schedule-close:hover:not(:disabled) { background: transparent; }
.schedule-modal button:focus-visible, .schedule-modal input:focus-visible { outline: 2px solid var(--action-club-text); outline-offset: 3px; }
.schedule-film { display: flex; align-items: center; gap: var(--sp-3); margin: var(--sp-4) 0 var(--sp-5); }
.schedule-film img { width: 44px; height: 66px; object-fit: cover; border-radius: var(--r-xs); }
.schedule-modal label { display: grid; gap: var(--sp-2); font-size: var(--fs-base); font-weight: 700; }
.schedule-modal input[type="date"], .schedule-modal input[type="time"], .schedule-modal input[type="text"] { width: 100%; min-width: 0; min-height: 44px; padding: var(--sp-2h); color: inherit; background: var(--bg-2); border: 1px solid var(--border-color); border-radius: var(--r-sm); font: inherit; color-scheme: dark; box-sizing: border-box; }
.schedule-datetime { display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-3); }
.schedule-hint { margin: var(--sp-2) 0 var(--sp-4); font-size: var(--fs-sm); line-height: 1.5; color: var(--text-secondary); }
.schedule-modal fieldset { border: 0; padding: 0; margin: var(--sp-5) 0 0; min-width: 0; }
.schedule-modal legend { font-weight: 700; margin-bottom: var(--sp-2); }
.schedule-modal .schedule-choice { display: flex; align-items: center; gap: var(--sp-2h); min-height: 44px; font-weight: 500; cursor: pointer; }
.schedule-choice input { width: 18px; height: 18px; flex-shrink: 0; accent-color: var(--action-club-text); }
.schedule-members { max-height: 190px; overflow: auto; margin-top: var(--sp-2); padding-left: var(--sp-2h); }
.schedule-modal footer { display: flex; justify-content: flex-end; gap: var(--sp-2h); margin-top: var(--sp-5); }
.schedule-modal .schedule-submit { background: var(--action-club-bg); color: var(--action-club-text); border-color: var(--action-club-border); font-weight: 800; }
.schedule-modal .schedule-submit:hover:not(:disabled) { background: var(--action-club-hover); }
.schedule-error { margin-bottom: var(--sp-4); padding: var(--sp-3); border: 1px solid var(--border-color); border-radius: var(--r-sm); line-height: 1.5; }
@media (max-width: 420px) { .schedule-backdrop { padding: var(--sp-3); } .schedule-modal { padding: var(--sp-4); max-height: calc(100dvh - 24px); } .schedule-modal h2 { font-size: var(--fs-xl); } .schedule-modal footer button { flex: 1; } .schedule-datetime { gap: var(--sp-2); } }
</style>
