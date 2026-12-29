<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { CINECLUB_CALENDAR_CHANGED_EVENT, type CineClubCalendarDataSource, type CineClubScreening, type CineClubScreeningResponse } from '../../data/repositories/cineclub-calendar-types';
import { legacyI18n } from '../movies/movie-format';
import { screeningDateParts } from './cineclub-calendar-format';
import { useCineClubI18n } from './use-cineclub-i18n';

const props = withDefaults(defineProps<{ source: CineClubCalendarDataSource; clubId: string; active?: boolean; initialScreeningId?: string | null; initialDate?: string | null; display?: 'full' | 'month' | 'agenda' }>(), { active: true, initialScreeningId: null, initialDate: null, display: 'full' });
const emit = defineEmits<{ edit: [event: CineClubScreening]; openDay: [date: string] }>();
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
const expanded = ref<string | null>(null);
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
const dayEvents = computed(() => screenings.value.filter(event => screeningDateParts(event.startsAt, event.timeZone).date === selected.value).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)));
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
const canRespond = (event: CineClubScreening) => props.active && event.status === 'scheduled' && Date.parse(event.startsAt) > Date.now();
const message = (cause: unknown, fallback: string) => cause instanceof Error && cause.message ? cause.message : fallback;
const dateLabel = (event: CineClubScreening) => new Date(event.startsAt).toLocaleString(locale.value, { timeZone: event.timeZone, dateStyle: 'medium', timeStyle: 'short' });

async function load(): Promise<void> {
    const version = ++request;
    const context = epoch;
    const source = props.source;
    const year = month.value.getFullYear();
    const index = month.value.getMonth();
    loading.value = true;
    error.value = '';
    try {
        const result = await source.getScreenings({ from: new Date(Date.UTC(year, index, 0)).toISOString(), to: new Date(Date.UTC(year, index + 1, 2)).toISOString() });
        if (disposed || context !== epoch || version !== request) return;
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
        expanded.value = event.id;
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
    screenings.value = []; pending.value = null; expanded.value = null; cancelId.value = null; highlighted.value = null;
    void load();
    if (props.initialScreeningId) void openScreening(props.initialScreeningId);
}, { immediate: true });
watch(() => props.initialScreeningId, id => { if (id) void openScreening(id); });
watch(() => props.initialDate, value => {
    const date = parseDate(value);
    if (!date) return;
    navigation++; selected.value = key(date); month.value = new Date(date.getFullYear(), date.getMonth(), 1);
    highlighted.value = null; expanded.value = null; cancelId.value = null;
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
                    :aria-label="`${day.date.toLocaleDateString(locale, { dateStyle: 'full' })}${day.count ? `, ${t('calendar.eventCount', '{count} proiezioni', { count: day.count })}` : ''}`"
                    @click="selectDay(day.id, day.count)" @keydown="dayKeydown($event, day.date)">
                    {{ day.number }}<span v-if="day.count" class="day-count" aria-hidden="true">{{ day.count }}</span>
                </button>
                <span v-else class="calendar-blank" aria-hidden="true"></span>
            </template>
        </div>
        <div v-if="error" class="calendar-error" role="alert"><p>{{ error }}</p><button type="button" @click="load">{{ t('calendar.retry', 'Riprova') }}</button></div>
        <p v-if="display === 'month' && loading" class="calendar-loading" role="status">{{ t('calendar.loading', 'Caricamento proiezioni…') }}</p>
        <div v-if="display !== 'month'" class="calendar-agenda" :aria-busy="loading">
            <h3>{{ new Date(`${selected}T12:00:00`).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }) }}</h3>
            <p v-if="loading" role="status">{{ t('calendar.loading', 'Caricamento proiezioni…') }}</p>
            <p v-else-if="!dayEvents.length && !error" class="calendar-empty">{{ t('calendar.empty', 'Nessuna proiezione in questo giorno. Scegli un film dalle proposte e organizza la prossima serata.') }}</p>
            <article v-for="event in dayEvents" :key="event.id" :data-screening-id="event.id" tabindex="-1" class="screening" :class="{ highlighted: highlighted === event.id }">
                <div class="screening-heading"><h4>{{ event.title }}</h4><span v-if="event.status === 'cancelled'" class="screening-status">{{ t('calendar.cancelled', 'Annullata') }}</span></div>
                <p class="screening-meta"><time :datetime="event.startsAt">{{ dateLabel(event) }}</time> · {{ event.timeZone }}</p>
                <p v-if="event.location" class="screening-location"><i class="fas fa-location-dot" aria-hidden="true"></i> {{ event.location }}</p>
                <p class="screening-response">{{ t('calendar.yourResponse', 'La tua risposta') }}: <strong>{{ responseLabel(event.myResponse, event.myRespondedAt) }}</strong></p>
                <div class="screening-actions" :aria-label="t('calendar.respond', 'Rispondi all’invito')">
                    <button v-for="response in responses" :key="response" type="button" :data-response="response"
                        :aria-pressed="event.myResponse === response && (response !== 'pending' || !!event.myRespondedAt)" :disabled="!canRespond(event) || !!pending" @click="mutate(event, response)">{{ responseLabel(response, 'explicit') }}</button>
                </div>
                <div class="screening-tools">
                    <button type="button" :aria-expanded="expanded === event.id" @click="expanded = expanded === event.id ? null : event.id">{{ t('calendar.participants', 'Invitati') }} ({{ event.participants.length }})</button>
                    <template v-if="event.canManage && canRespond(event)"><button type="button" :disabled="!!pending" @click="emit('edit', event)">{{ t('calendar.edit', 'Modifica') }}</button><button type="button" :disabled="!!pending" @click="cancelId = event.id">{{ t('calendar.cancelScreening', 'Annulla proiezione') }}</button></template>
                </div>
                <ul v-if="expanded === event.id" class="participant-list"><li v-for="person in event.participants" :key="person.userId"><span>{{ person.displayName }}</span><span>{{ responseLabel(person.response, person.respondedAt) }}</span></li></ul>
                <div v-if="cancelId === event.id" class="cancel-confirm" role="group" :aria-label="t('calendar.cancelQuestion', 'Annullare questa proiezione?')"><p>{{ t('calendar.cancelQuestion', 'Annullare questa proiezione?') }}</p><button type="button" :disabled="!!pending" @click="cancelId = null">{{ t('calendar.keep', 'Mantieni') }}</button><button type="button" :disabled="!!pending" @click="mutate(event)">{{ t('calendar.confirmCancel', 'Sì, annulla') }}</button></div>
            </article>
        </div>
    </section>
</template>

<style scoped>
.club-calendar { min-width: 0; color: var(--text-primary); }
.calendar-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 18px; }
.calendar-header h2 { margin: 0; font: 500 1.8rem/1.2 'Newsreader', Georgia, serif; text-transform: capitalize; }
.calendar-header nav { display: flex; gap: 4px; }
.club-calendar button { min-height: 44px; min-width: 44px; padding: 8px 12px; border: 1px solid var(--border-color); border-radius: 8px; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.club-calendar button:disabled { opacity: .5; cursor: default; }
.club-calendar button:focus-visible, .screening:focus-visible { outline: 2px solid var(--action-club-text); outline-offset: 2px; }
.club-calendar button:hover:not(:disabled) { background: var(--bg-3); }
.calendar-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; }
.weekday { padding: 6px 0 10px; text-align: center; color: var(--text-secondary); font-size: .8rem; }
.club-calendar .calendar-day { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-width: 0; min-height: 56px; padding: 5px 1px; border-color: transparent; font-variant-numeric: tabular-nums; }
.club-calendar .calendar-day.selected { background: var(--action-club-bg); border-color: var(--action-club-border); color: var(--action-club-text); font-weight: 800; }
.calendar-day[aria-current="date"] { border-color: var(--action-club-border); }
.day-count { min-width: 14px; height: 14px; font-size: .65rem; line-height: 14px; border-radius: 50%; background: var(--bg-3); color: var(--text-primary); }
.calendar-agenda { margin-top: 28px; }
.calendar-month-only .calendar-header { min-height: 44px; padding-right: 44px; margin-bottom: 8px; gap: 4px; flex-wrap: nowrap; }
.calendar-month-only .calendar-header h2 { min-width: 0; font-size: 1.125rem; }
.calendar-month-only .calendar-header nav { gap: 0; flex-shrink: 0; }
.calendar-month-only .calendar-header button { padding: 8px; }
.calendar-month-only .calendar-grid { gap: 2px; }
.club-calendar.calendar-month-only .calendar-day { min-height: 44px; font-size: .875rem; gap: 2px; }
.calendar-month-only .calendar-day:not(.has-events) { cursor: default; }
.calendar-month-only .has-events { color: var(--action-club-text); font-weight: 800; }
.calendar-month-only .day-count { width: 5px; min-width: 5px; height: 5px; font-size: 0; line-height: 5px; background: var(--action-club-text); }
.calendar-month-only .weekday { padding-bottom: 6px; font-size: .75rem; }
.calendar-loading { margin: 10px 0 0; color: var(--text-secondary); font-size: .875rem; }
.calendar-agenda h3 { margin: 0 0 16px; font-size: 1rem; text-transform: capitalize; }
.calendar-empty, .screening-meta, .screening-location { color: var(--text-secondary); line-height: 1.5; }
.screening { padding: 20px 0; border-top: 1px solid var(--border-color); overflow-wrap: anywhere; }
.screening.highlighted { border-top-color: var(--action-club-border); }
.screening-heading { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.screening h4 { margin: 0; font: 500 1.55rem/1.25 'Newsreader', Georgia, serif; }
.screening-status { font-size: .85rem; color: var(--text-secondary); }
.screening-meta, .screening-location { margin: 8px 0; font-size: .875rem; }
.screening-response { font-size: .875rem; margin: 16px 0 10px; }
.screening-actions, .screening-tools { display: flex; flex-wrap: wrap; gap: 6px; }
.screening-actions button[aria-pressed="true"] { border-color: var(--action-club-border); background: var(--action-club-bg); color: var(--action-club-text); }
.screening-tools { margin-top: 8px; }
.screening-tools button { border-color: transparent; text-decoration: underline; text-underline-offset: 4px; font-size: .85rem; }
.participant-list { list-style: none; padding: 12px 0 0; margin: 0; }
.participant-list li { display: flex; justify-content: space-between; gap: 16px; padding: 6px 0; font-size: .875rem; }
.participant-list li span:last-child { color: var(--text-secondary); }
.calendar-error, .cancel-confirm { margin-top: 14px; padding: 14px; background: var(--bg-3); border-radius: 8px; }
.cancel-confirm button + button { margin-left: 6px; }
@media (max-width: 420px) { .calendar-grid { gap: 0; } .club-calendar .calendar-day { min-height: 48px; } .calendar-header h2 { font-size: 1.55rem; } .screening-actions button { flex: 1; padding-inline: 6px; font-size: .8rem; } }
</style>
