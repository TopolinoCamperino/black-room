<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { CINECLUB_CALENDAR_CHANGED_EVENT, type CineClubCalendarDataSource, type CineClubScreening, type CineClubScreeningResponse } from '../../data/repositories/cineclub-calendar-types';
import { gridPosterUrl, legacyI18n } from '../movies/movie-format';
import { screeningDateParts } from './cineclub-calendar-format';
import { memberInitials } from './cineclub-format';
import { useCineClubI18n } from './use-cineclub-i18n';

const props = withDefaults(defineProps<{ source: CineClubCalendarDataSource; clubId: string; active?: boolean; initialScreeningId?: string | null; initialDate?: string | null; display?: 'full' | 'month' | 'agenda' }>(), { active: true, initialScreeningId: null, initialDate: null, display: 'full' });
const emit = defineEmits<{ edit: [event: CineClubScreening]; openDay: [date: string]; openMovie: [tmdbId: number] }>();
const t = useCineClubI18n();
const locale = computed(() => { t('calendar.today', 'Oggi'); return legacyI18n()?.getCurrentLanguage?.() === 'en' ? 'en-GB' : 'it-IT'; });
const key = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
function parseDate(value: string | null): Date | null {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T12:00:00`);
    return Number.isFinite(date.getTime()) && key(date) === value ? date : null;
}
const initialDate = parseDate(props.initialDate) ?? new Date();
const selected = ref(key(initialDate));
const month = ref(new Date(initialDate.getFullYear(), initialDate.getMonth(), 1));
const screenings = ref<CineClubScreening[]>([]);
const loading = ref(false);
const error = ref('');
const highlighted = ref<string | null>(null);
const cancelId = ref<string | null>(null);
const pending = ref<string | null>(null);
const root = ref<HTMLElement | null>(null);
let disposed = false;
let epoch = 0;
let request = 0;
let navigation = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const monthLabel = computed(() => month.value.toLocaleDateString(locale.value, { month: 'long', year: 'numeric' }));
const weekdays = computed(() => Array.from({ length: 7 }, (_, day) => new Date(2026, 0, 5 + day).toLocaleDateString(locale.value, { weekday: 'short' })));
const dayEvents = computed(() => screenings.value.filter(event => props.initialScreeningId
    ? event.id === props.initialScreeningId
    : screeningDateParts(event.startsAt, event.timeZone).date === selected.value).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)));
const days = computed(() => {
    const first = month.value;
    const offset = (first.getDay() + 6) % 7;
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, index) => {
        if (index < offset || index >= offset + count) return null;
        const date = new Date(first.getFullYear(), first.getMonth(), index - offset + 1);
        const id = key(date);
        return { id, date, number: date.getDate(), count: screenings.value.filter(event => screeningDateParts(event.startsAt, event.timeZone).date === id).length };
    });
});
const responses: CineClubScreeningResponse[] = ['accepted', 'pending', 'declined'];
const responseLabel = (response: CineClubScreeningResponse, respondedAt: string | null) => response === 'pending' && !respondedAt
    ? t('calendar.awaiting', 'In attesa') : t(`calendar.${response}`, { accepted: 'Partecipo', pending: 'Neutro', declined: 'Non partecipo' }[response]);
const responseIcons = { accepted: 'fa-check', pending: 'fa-question', declined: 'fa-times' };
function confirmedLabel(event: CineClubScreening): string {
    const count = event.participants.filter(person => person.response === 'accepted').length;
    return count === 1 ? t('calendar.confirmedOne', '1 confermato') : t('calendar.confirmedCount', '{count} confermati', { count });
}
function fallbackPoster(event: Event): void {
    const image = event.currentTarget as HTMLImageElement;
    const fallback = gridPosterUrl();
    if (image.getAttribute('src') !== fallback) image.src = fallback;
}
const canRespond = (event: CineClubScreening) => props.active && event.status === 'scheduled' && Date.parse(event.startsAt) > Date.now();
const message = (cause: unknown, fallback: string) => cause instanceof Error && cause.message ? cause.message : fallback;
const dateLabel = (event: CineClubScreening) => new Date(event.startsAt).toLocaleString(locale.value, { timeZone: event.timeZone, dateStyle: 'medium', timeStyle: 'short' });

function dayLabel(date: Date, count: number): string {
    const label = date.toLocaleDateString(locale.value, { dateStyle: 'full' });
    if (!count) return label;
    const screeningsLabel = count === 1 ? t('calendar.oneEvent', '1 proiezione') : t('calendar.eventCount', '{count} proiezioni', { count });
    return `${label}, ${screeningsLabel}`;
}

async function load(): Promise<void> {
    const version = ++request;
    const context = epoch;
    const source = props.source;
    const year = month.value.getFullYear();
    const index = month.value.getMonth();
    loading.value = true;
    error.value = '';
    try {
        const result = props.initialScreeningId
            ? [await source.getScreening(props.initialScreeningId)]
            : await source.getScreenings({ from: new Date(Date.UTC(year, index, 0)).toISOString(), to: new Date(Date.UTC(year, index + 1, 2)).toISOString() });
        if (disposed || context !== epoch || version !== request) return;
        if (props.initialScreeningId && result.some(event => event.clubId !== props.clubId || event.id !== props.initialScreeningId)) {
            throw new Error(t('calendar.unavailable', 'Questa proiezione non è disponibile nel CineClub.'));
        }
        screenings.value = result;
    } catch (cause) {
        if (!disposed && context === epoch && version === request) error.value = message(cause, t('calendar.loadError', 'Impossibile caricare le proiezioni. Riprova.'));
    } finally {
        if (!disposed && context === epoch && version === request) loading.value = false;
    }
}
function moveMonth(delta: number): void {
    navigation++;
    month.value = new Date(month.value.getFullYear(), month.value.getMonth() + delta, 1);
    selected.value = key(month.value);
    cancelId.value = null;
}
function today(): void {
    navigation++;
    const now = new Date();
    selected.value = key(now);
    if (month.value.getFullYear() !== now.getFullYear() || month.value.getMonth() !== now.getMonth()) month.value = new Date(now.getFullYear(), now.getMonth(), 1);
}
function selectDay(date: string, count: number): void {
    if (props.display === 'month' && (!count || loading.value || error.value)) return;
    navigation++; selected.value = date; cancelId.value = null;
    if (props.display === 'month') emit('openDay', date);
}
async function dayKeydown(event: KeyboardEvent, date: Date): Promise<void> {
    const deltas: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -(date.getDay() + 6) % 7, End: 6 - (date.getDay() + 6) % 7 };
    const delta = deltas[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    navigation++;
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta);
    selected.value = key(next);
    if (next.getMonth() !== month.value.getMonth() || next.getFullYear() !== month.value.getFullYear()) month.value = new Date(next.getFullYear(), next.getMonth(), 1);
    await nextTick();
    root.value?.querySelector<HTMLButtonElement>(`[data-day="${selected.value}"]`)?.focus();
}
async function openScreening(id: string): Promise<void> {
    const version = ++navigation;
    const context = epoch;
    error.value = '';
    try {
        const event = await props.source.getScreening(id);
        if (disposed || context !== epoch || version !== navigation) return;
        if (event.clubId !== props.clubId) throw new Error(t('calendar.unavailable', 'Questa proiezione non è disponibile nel CineClub.'));
        const date = screeningDateParts(event.startsAt, event.timeZone).date;
        const [year, index] = date.split('-').map(Number);
        selected.value = date;
        month.value = new Date(year, index - 1, 1);
        highlighted.value = event.id;
        await nextTick();
        if (disposed || context !== epoch || version !== navigation) return;
        screenings.value = [...screenings.value.filter(item => item.id !== event.id), event];
        await nextTick();
        Array.from(root.value?.querySelectorAll<HTMLElement>('[data-screening-id]') ?? []).find(item => item.dataset.screeningId === id)?.focus();
    } catch (cause) {
        if (!disposed && context === epoch && version === navigation) error.value = message(cause, t('calendar.openError', 'Impossibile aprire la proiezione. Potresti non essere tra gli invitati.'));
    }
}
defineExpose({ openScreening });
function changed(id: string): void {
    window.dispatchEvent(new CustomEvent(CINECLUB_CALENDAR_CHANGED_EVENT, { detail: { clubId: props.clubId, screeningId: id } }));
    window.dispatchEvent(new Event('movietracker:notifications-changed'));
}
async function mutate(event: CineClubScreening, response?: CineClubScreeningResponse): Promise<void> {
    if (pending.value || !canRespond(event) || (response === undefined && !event.canManage)) return;
    const context = epoch;
    pending.value = event.id;
    error.value = '';
    try {
        if (response) await props.source.respondToScreening(event.id, response);
        else await props.source.cancelScreening(event.id);
        if (disposed || context !== epoch) return;
        cancelId.value = null;
        changed(event.id);
        await load();
    } catch (cause) {
        if (!disposed && context === epoch) error.value = message(cause, t('calendar.saveError', 'La modifica non è stata salvata. Riprova.'));
    } finally {
        if (!disposed && context === epoch) pending.value = null;
    }
}
function onChanged(event: Event): void {
    if ((event as CustomEvent<{ clubId?: string }>).detail?.clubId === props.clubId && props.active && !pending.value) void load();
}
function polling(): void {
    clearInterval(timer);
    timer = undefined;
    if (props.active && document.visibilityState === 'visible') timer = setInterval(() => { if (!loading.value && !pending.value) void load(); }, 30000);
}
function visibility(): void { polling(); if (props.active && document.visibilityState === 'visible') void load(); }
watch(month, () => { screenings.value = []; void load(); });
watch(() => [props.source, props.clubId] as const, () => {
    epoch++; request++; navigation++;
    screenings.value = []; pending.value = null; cancelId.value = null; highlighted.value = null;
    void load();
}, { immediate: true });
watch(() => props.initialScreeningId, () => { screenings.value = []; cancelId.value = null; void load(); });
watch(() => props.initialDate, value => {
    const date = parseDate(value);
    if (!date) return;
    navigation++; selected.value = key(date); month.value = new Date(date.getFullYear(), date.getMonth(), 1);
    highlighted.value = null; cancelId.value = null;
});
watch(() => props.active, active => { polling(); if (active) void load(); else { navigation++; cancelId.value = null; } });
onMounted(() => { polling(); window.addEventListener(CINECLUB_CALENDAR_CHANGED_EVENT, onChanged); document.addEventListener('visibilitychange', visibility); });
onBeforeUnmount(() => { disposed = true; epoch++; clearInterval(timer); window.removeEventListener(CINECLUB_CALENDAR_CHANGED_EVENT, onChanged); document.removeEventListener('visibilitychange', visibility); });
</script>

<template>
    <section ref="root" class="club-calendar" :class="{ 'calendar-month-only': display === 'month' }" :aria-label="t('calendar.title', 'Calendario del CineClub')">
        <header v-if="display !== 'agenda'" class="calendar-header">
            <h2 aria-live="polite">{{ monthLabel }}</h2>
            <nav :aria-label="t('calendar.navigate', 'Naviga il calendario')">
                <button type="button" :aria-label="t('calendar.previous', 'Mese precedente')" @click="moveMonth(-1)"><i class="fas fa-chevron-left" aria-hidden="true"></i></button>
                <button v-if="display !== 'month'" type="button" @click="today">{{ t('calendar.today', 'Oggi') }}</button>
                <button type="button" :aria-label="t('calendar.next', 'Mese successivo')" @click="moveMonth(1)"><i class="fas fa-chevron-right" aria-hidden="true"></i></button>
            </nav>
        </header>
        <div v-if="display !== 'agenda'" class="calendar-grid" role="group" :aria-label="monthLabel" :aria-busy="loading">
            <span v-for="(day, index) in weekdays" :key="index" class="weekday" aria-hidden="true">{{ day }}</span>
            <template v-for="(day, index) in days" :key="day?.id ?? `blank-${index}`">
                <button v-if="day" type="button" class="calendar-day" :class="{ selected: display !== 'month' && selected === day.id, 'has-events': day.count > 0 }"
                    :data-day="day.id" :aria-pressed="display === 'month' ? undefined : selected === day.id" :aria-current="day.id === key(new Date()) ? 'date' : undefined"
                    :aria-haspopup="display === 'month' && day.count > 0 ? 'dialog' : undefined"
                    :aria-label="dayLabel(day.date, day.count)"
                    @click="selectDay(day.id, day.count)" @keydown="dayKeydown($event, day.date)">
                    {{ day.number }}
                    <span v-if="day.count && display === 'month'" class="calendar-ticket-mark" aria-hidden="true">
                        <i class="fas fa-clapperboard"></i><span v-if="day.count > 1">{{ day.count }}</span>
                    </span>
                    <span v-else-if="day.count" class="day-count" aria-hidden="true">{{ day.count }}</span>
                </button>
                <span v-else class="calendar-blank" aria-hidden="true"></span>
            </template>
        </div>
        <p v-if="display === 'month' && days.some(day => day && day.count > 0)" class="calendar-legend">
            <span class="calendar-legend-icon" aria-hidden="true"><i class="fas fa-clapperboard"></i></span>
            {{ t('calendar.scheduledLegend', 'Proiezioni in programma') }}
        </p>
        <div v-if="error" class="calendar-error" role="alert"><p>{{ error }}</p><button type="button" @click="load">{{ t('calendar.retry', 'Riprova') }}</button></div>
        <p v-if="display === 'month' && loading" class="calendar-loading" role="status">{{ t('calendar.loading', 'Caricamento proiezioni…') }}</p>
        <div v-if="display !== 'month'" class="calendar-agenda" :aria-busy="loading">
            <h3 v-if="!initialScreeningId">{{ new Date(`${selected}T12:00:00`).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }) }}</h3>
            <p v-if="loading && !dayEvents.length" role="status">{{ t('calendar.loading', 'Caricamento proiezioni…') }}</p>
            <p v-else-if="!initialScreeningId && !dayEvents.length && !error" class="calendar-empty">{{ t('calendar.empty', 'Nessuna proiezione in questo giorno. Scegli un film dalle proposte e organizza la prossima serata.') }}</p>
            <article v-for="event in dayEvents" :key="event.id" :data-screening-id="event.id" tabindex="-1" class="screening" :class="{ highlighted: (initialScreeningId ?? highlighted) === event.id }">
                <header class="screening-hero">
                    <button class="screening-poster" type="button" :aria-label="t('calendar.openFilm', 'Apri il dettaglio di {title}', { title: event.title })"
                        @click="emit('openMovie', event.tmdbId)">
                        <img :src="gridPosterUrl(event.posterPath)" alt="" width="87" height="130" @error="fallbackPoster" />
                    </button>
                    <div class="screening-heading">
                        <span v-if="event.status === 'cancelled'" class="screening-status">{{ t('calendar.cancelled', 'Annullata') }}</span>
                        <h4>{{ event.title }}</h4>
                        <p class="screening-meta"><i class="fas fa-calendar-alt" aria-hidden="true"></i><time :datetime="event.startsAt">{{ dateLabel(event) }}</time><span> · {{ event.timeZone }}</span></p>
                        <p v-if="event.location" class="screening-location"><i class="fas fa-location-dot" aria-hidden="true"></i> {{ event.location }}</p>
                    </div>
                </header>
                <div class="screening-rsvp">
                    <p class="screening-response" aria-live="polite">{{ t('calendar.yourResponse', 'La tua risposta') }}: <strong>{{ responseLabel(event.myResponse, event.myRespondedAt) }}</strong></p>
                    <div class="screening-actions" role="group" :aria-label="t('calendar.respond', 'Rispondi all’invito')">
                        <button v-for="response in responses" :key="response" type="button" :data-response="response"
                            :aria-pressed="event.myResponse === response && (response !== 'pending' || !!event.myRespondedAt)" :disabled="!canRespond(event) || !!pending"
                            @click="mutate(event, response)"><i class="fas" :class="responseIcons[response]" aria-hidden="true"></i>{{ responseLabel(response, 'explicit') }}</button>
                    </div>
                </div>
                <section class="screening-participants">
                    <div class="participant-heading">
                        <h5 :id="`screening-participants-${event.id}`"><i class="fas fa-users" aria-hidden="true"></i>{{ t('calendar.participants', 'Invitati') }} ({{ event.participants.length }})</h5>
                        <span>{{ confirmedLabel(event) }}</span>
                    </div>
                    <div class="participant-scroll" tabindex="0" role="region" :aria-labelledby="`screening-participants-${event.id}`">
                        <ul class="participant-list">
                            <li v-for="person in event.participants" :key="person.userId">
                                <span class="participant-name"><span class="participant-initials" aria-hidden="true">{{ memberInitials(person.displayName) }}</span>{{ person.displayName }}</span>
                                <span class="participant-status" :class="person.response">
                                    <i class="fas" :class="person.respondedAt || person.response !== 'pending' ? responseIcons[person.response] : 'fa-clock'" aria-hidden="true"></i>
                                    {{ responseLabel(person.response, person.respondedAt) }}
                                </span>
                            </li>
                        </ul>
                    </div>
                </section>
                <template v-if="event.canManage && canRespond(event)">
                    <div v-if="cancelId === event.id" class="cancel-confirm" role="group" :aria-label="t('calendar.cancelQuestion', 'Annullare questa proiezione?')">
                        <p>{{ t('calendar.cancelQuestion', 'Annullare questa proiezione?') }}</p>
                        <button type="button" :disabled="!!pending" @click="cancelId = null">{{ t('calendar.keep', 'Mantieni') }}</button>
                        <button type="button" class="screening-cancel" :disabled="!!pending" @click="mutate(event)">{{ t('calendar.confirmCancel', 'Sì, annulla') }}</button>
                    </div>
                    <footer class="screening-tools">
                        <button type="button" :disabled="!!pending" @click="emit('edit', event)"><i class="fas fa-edit" aria-hidden="true"></i>{{ t('calendar.edit', 'Modifica') }}</button>
                        <button type="button" class="screening-cancel" :disabled="!!pending" @click="cancelId = event.id"><i class="fas fa-calendar-xmark" aria-hidden="true"></i>{{ t('calendar.cancelScreening', 'Annulla proiezione') }}</button>
                    </footer>
                </template>
            </article>
        </div>
    </section>
</template>

<style scoped>
.club-calendar { min-width: 0; color: var(--text-primary); }
.calendar-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--sp-3); margin-bottom: var(--sp-4); }
.calendar-header h2 { margin: 0; font: 500 1.8rem/1.2 'Newsreader', Georgia, serif; text-transform: capitalize; }
.calendar-header nav { display: flex; gap: var(--sp-1); }
.club-calendar button { min-height: 44px; min-width: 44px; padding: var(--sp-2) var(--sp-3); border: 1px solid var(--border-color); border-radius: var(--r-sm); background: transparent; color: inherit; font: inherit; cursor: pointer; }
.club-calendar button:disabled { opacity: .5; cursor: default; }
.club-calendar button:focus-visible, .screening:focus-visible { outline: 2px solid var(--action-club-text); outline-offset: 2px; }
.club-calendar button:hover:not(:disabled) { background: var(--bg-3); }
.calendar-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; }
.weekday { padding: var(--sp-2) 0 var(--sp-2h); text-align: center; color: var(--text-secondary); font-size: var(--fs-sm); }
.club-calendar .calendar-day { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-width: 0; min-height: 56px; padding: var(--sp-1) 1px; border-color: transparent; font-variant-numeric: tabular-nums; }
.club-calendar .calendar-day.selected { background: var(--action-club-bg); border-color: var(--action-club-border); color: var(--action-club-text); font-weight: 800; }
.calendar-day[aria-current="date"] { border-color: var(--action-club-border); }
.day-count { min-width: 14px; height: 14px; font-size: var(--fs-xs); line-height: 14px; border-radius: 50%; background: var(--bg-3); color: var(--text-primary); }
.calendar-agenda { margin-top: var(--sp-5); }
.calendar-month-only .calendar-header { min-height: 44px; padding-right: 44px; margin-bottom: var(--sp-2); gap: var(--sp-1); flex-wrap: nowrap; }
.calendar-month-only .calendar-header h2 { min-width: 0; font-size: var(--fs-lg); }
.calendar-month-only .calendar-header nav { gap: 0; flex-shrink: 0; }
.calendar-month-only .calendar-header button { padding: var(--sp-2); }
.calendar-month-only .calendar-grid { gap: 2px; }
.club-calendar.calendar-month-only .calendar-day { min-height: 44px; font-size: var(--fs-base); gap: 2px; }
.calendar-month-only .calendar-day:not(.has-events) { cursor: default; }
.calendar-month-only .calendar-day.has-events, .calendar-legend-icon {
    border: 1px solid rgba(var(--sand-rgb), .65);
    background: color-mix(in srgb, var(--sand) 16%, var(--bg-3));
    color: var(--sand-soft);
}
.calendar-month-only .calendar-day[aria-current="date"] { border-color: var(--text-secondary); border-style: dashed; }
.calendar-month-only .calendar-day.has-events { font-weight: 800; }
.calendar-month-only .calendar-day.has-events:hover { background: color-mix(in srgb, var(--sand) 25%, var(--bg-3)); }
.calendar-ticket-mark { display: flex; align-items: center; gap: 3px; font-size: var(--fs-xs); line-height: 1; }
.calendar-legend { display: flex; align-items: center; gap: var(--sp-2); border-top: 1px solid var(--border-1); margin: var(--sp-3) 0 0; padding-top: var(--sp-2h); color: var(--text-secondary); font-size: var(--fs-sm); }
.calendar-legend-icon { display: grid; flex: 0 0 18px; height: 18px; place-items: center; border-radius: var(--r-xs); font-size: var(--fs-xs); }
.calendar-month-only .weekday { padding-bottom: var(--sp-2); font-size: var(--fs-xs); }
.calendar-loading { margin: var(--sp-2h) 0 0; color: var(--text-secondary); font-size: var(--fs-base); }
.calendar-agenda h3 { margin: 0 0 var(--sp-3); color: var(--text-secondary); font-size: var(--fs-base); text-transform: capitalize; }
.calendar-agenda:has(.screening) > h3 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.calendar-empty, .screening-meta, .screening-location { color: var(--text-secondary); line-height: 1.5; }
.screening { overflow-wrap: anywhere; }
.screening + .screening { margin-top: var(--sp-4h); padding-top: var(--sp-4h); border-top: 1px solid var(--border-2); }
.screening:focus-visible { outline-offset: -2px; }
.screening-hero { display: flex; align-items: center; gap: var(--sp-5); padding: var(--sp-1) var(--sp-6) var(--sp-4h) 0; }
.club-calendar .screening-poster { position: relative; flex: 0 0 87px; width: 87px; padding: 0; overflow: hidden; border: 0; }
.screening-poster img { display: block; width: 100%; height: auto; aspect-ratio: 2 / 3; object-fit: cover; transition: transform 230ms var(--ease-out); }
@media (hover: hover) { .screening-poster:hover img { transform: scale(1.05); } }
.screening-heading { min-width: 0; }
.screening h4 { margin: 0 0 var(--sp-2); font: 400 clamp(1.8rem, 5vw, 2.8rem)/1.02 'Newsreader', Georgia, serif; letter-spacing: -.025em; }
.screening-status { color: var(--text-secondary); font-size: var(--fs-base); }
.screening-meta, .screening-location { margin: var(--sp-2) 0 0; font-size: var(--fs-base); }
.screening-meta i, .screening-location i { margin-inline-end: var(--sp-2); color: var(--sand-soft); }
.screening-rsvp, .screening-participants { padding: var(--sp-4) 0; border-top: 1px solid var(--border-1); }
.screening-response { margin: 0 0 var(--sp-2); font-size: var(--fs-base); }
.screening-actions, .screening-tools { display: flex; flex-wrap: wrap; gap: var(--sp-2); }
.screening-actions button, .screening-tools button { display: inline-flex; align-items: center; justify-content: center; gap: var(--sp-2); font-size: var(--fs-base); }
.screening-actions button[aria-pressed="true"], .screening-actions button[aria-pressed="true"]:hover:not(:disabled) {
    border-color: var(--sand); background: var(--sand); color: var(--text-on-accent); font-weight: 800;
}
.screening-actions button:active i { transform: scale(.85); }
.screening-actions button i { transition: transform 150ms var(--ease-out); }
.participant-heading { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-2); margin-bottom: var(--sp-1); }
.participant-heading h5 { display: flex; align-items: center; gap: var(--sp-2); margin: 0; color: var(--sand-soft); font-size: var(--fs-base); }
.participant-heading > span { color: var(--text-secondary); font-size: var(--fs-sm); }
.participant-scroll { max-height: 11rem; overflow-y: auto; overscroll-behavior: contain; }
.participant-scroll:focus-visible { outline: 2px solid var(--sand); outline-offset: -2px; }
.participant-list { list-style: none; padding: 0; margin: 0; }
.participant-list li { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, auto); align-items: center; gap: var(--sp-2); min-height: 44px; padding: var(--sp-1) 3px; font-size: var(--fs-base); }
.participant-list li + li { border-top: 1px solid var(--border-1); }
.participant-name { display: flex; align-items: center; gap: var(--sp-2); min-width: 0; }
.participant-initials { display: grid; place-items: center; flex: 0 0 30px; height: 30px; border: 1px solid var(--border-2); border-radius: 50%; background: var(--bg-4); color: var(--text-secondary); font: 800 .6875rem/1 var(--font-body); }
.participant-status { color: var(--text-secondary); text-align: right; font-size: var(--fs-sm); }
.participant-status.accepted { color: var(--sand-soft); }
.screening-tools { justify-content: flex-end; gap: 2px; padding-top: var(--sp-2); border-top: 1px solid var(--border-1); }
.club-calendar .screening-tools button { border-color: transparent; color: var(--text-secondary); }
.club-calendar .screening-cancel, .club-calendar .screening-tools .screening-cancel { color: var(--danger); }
.calendar-error, .cancel-confirm { margin-top: var(--sp-4); padding: var(--sp-4); background: var(--bg-3); border-radius: var(--r-sm); }
.cancel-confirm button + button { margin-left: var(--sp-2); }
@media (max-width: 420px) { .calendar-grid { gap: 0; } .club-calendar .calendar-day { min-height: 48px; } .calendar-header h2 { font-size: var(--fs-xl); } .screening-hero { gap: var(--sp-3); padding-inline-end: 27px; } .club-calendar .screening-poster { flex-basis: 62px; width: 62px; } .screening-actions button { padding-inline: var(--sp-2); font-size: var(--fs-sm); } }
</style>
