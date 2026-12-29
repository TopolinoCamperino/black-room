<script setup lang="ts">
import { computed } from 'vue';
import type { CineClubScreening } from '../../data/repositories/cineclub-calendar-types';
import type { CineClubProposal } from '../../data/repositories/cineclub-repository';
import { legacyI18n } from '../movies/movie-format';
import { useCineClubI18n } from './use-cineclub-i18n';

const props = withDefaults(defineProps<{
    film: CineClubProposal; event?: CineClubScreening | null; iconOnly?: boolean; loading?: boolean; failed?: boolean;
}>(), { event: null, iconOnly: false, loading: false, failed: false });
const emit = defineEmits<{ schedule: [film: CineClubProposal]; openScreening: [id: string] }>();
const t = useCineClubI18n();
const label = computed(() => props.event ? t('calendar.scheduled', 'Calendarizzato') : t('calendar.schedule', 'Calendarizza'));
const date = computed(() => {
    // Subscribe to the same language changes as the visible label.
    t('calendar.scheduled', 'Calendarizzato');
    return props.event ? new Date(props.event.startsAt).toLocaleString(legacyI18n()?.getCurrentLanguage?.() === 'en' ? 'en-GB' : 'it-IT', {
        timeZone: props.event.timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
        hour: '2-digit', minute: '2-digit', timeZoneName: 'short'
    }) : '';
});
const title = computed(() => props.event ? t('calendar.scheduledOn', 'Calendarizzato per {date}', { date: date.value })
    : props.failed ? t('calendar.loadError', 'Impossibile caricare le proiezioni. Riprova.') : label.value);
function activate(): void {
    if (props.event) emit('openScreening', props.event.id);
    else emit('schedule', props.film);
}
</script>

<template>
    <button type="button" :class="{ 'is-scheduled': !!event }" :disabled="!event && (loading || failed)"
        :data-scheduled-screening="event?.id" :title="title"
        :aria-label="event ? `${t('calendar.openEventFor', 'Apri evento: {title}', { title: film.title })} · ${date}` : title"
        @click.stop="activate">
        <i :class="event ? 'fas fa-calendar-check' : 'fas fa-calendar-plus'" aria-hidden="true"></i>
        <span v-if="!iconOnly">{{ label }}</span>
    </button>
</template>
