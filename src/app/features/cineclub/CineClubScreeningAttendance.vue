<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { CineClubFilmParticipant, CineClubFilmScreening } from '../../data/repositories/cineclub-repository';
import { legacyI18n } from '../movies/movie-format';
import type { CineClubDataSource } from './cineclub.contract';
import { formatCineClubRating, memberInitials } from './cineclub-format';
import { useCineClubI18n } from './use-cineclub-i18n';

const props = defineProps<{ dataSource: CineClubDataSource; tmdbId: number; participants: CineClubFilmParticipant[] }>();
const t = useCineClubI18n();
const screenings = ref<CineClubFilmScreening[] | null>([]);
const loading = ref(true);
const loadError = ref(false);
const groups = computed(() => {
    const scheduled = (screenings.value ?? []).map(screening => ({
        id: screening.id, date: screening.startsAt, title: dateLabel(screening), attendees: screening.attendees
    }));
    const scheduledIds = new Set(scheduled.flatMap(screening => screening.attendees.map(person => person.userId)));
    const otherAttendees = props.participants.filter(person => !scheduledIds.has(person.userId));
    if (otherAttendees.length) scheduled.push({
        id: 'manual', date: '', title: t('otherSharedWatches', 'Visioni senza una proiezione associata'), attendees: otherAttendees
    });
    return scheduled;
});

function dateLabel(screening: CineClubFilmScreening): string {
    return new Date(screening.startsAt).toLocaleString(legacyI18n()?.getCurrentLanguage?.() === 'en' ? 'en-GB' : 'it-IT', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: screening.timeZone
    });
}

async function load(): Promise<void> {
    loadError.value = false;
    try {
        screenings.value = await props.dataSource.getFilmScreenings?.(props.tmdbId) ?? null;
    } catch {
        loadError.value = true;
    } finally {
        loading.value = false;
    }
}

onMounted(load);
</script>

<template>
    <section class="screening-attendance" aria-labelledby="cineclub-attendance-heading">
        <h3 id="cineclub-attendance-heading" class="cineclub-visti-modal-ratings-title">{{ t('screeningAttendance', 'Presenze e voti') }}</h3>
        <p v-if="loading" class="cineclub-visti-no-ratings" role="status">{{ t('loading', 'Caricamento…') }}</p>
        <div v-else-if="loadError">
            <p class="cineclub-visti-no-ratings" role="alert">{{ t('attendanceLoadError', 'Impossibile aggiornare le presenze.') }}</p>
            <button type="button" class="btn-secondary" @click="load">{{ t('retry', 'Riprova') }}</button>
        </div>
        <p v-else-if="!groups.length" class="cineclub-visti-no-ratings">{{ t('noScreeningHistory', 'Nessuna partecipazione registrata per questo film.') }}</p>
        <details v-for="(screening, index) in groups" v-else :key="screening.id" :open="index === 0" class="screening-attendance-event">
            <summary>
                <i class="fas fa-calendar-alt" aria-hidden="true"></i>
                <time v-if="screening.date" :datetime="screening.date">{{ screening.title }}</time>
                <span v-else>{{ screening.title }}</span>
                <span class="screening-attendance-count">{{ screening.attendees.length === 1 ? t('attendanceOne', '1 presente') : t('attendanceCount', '{count} presenti', { count: screening.attendees.length }) }}</span>
            </summary>
            <ul v-if="screening.attendees.length" class="screening-attendance-list">
                <li v-for="attendee in screening.attendees" :key="attendee.userId">
                    <span class="cineclub-visti-rating-avatar" aria-hidden="true">{{ memberInitials(attendee.displayName ?? '') }}</span>
                    <div class="screening-attendance-name">
                        <strong>{{ attendee.displayName || t('attendanceMember', 'Membro') }}</strong>
                        <p v-if="attendee.review" class="cineclub-visti-rating-review">“{{ attendee.review }}”</p>
                    </div>
                    <span v-if="attendee.rating !== null" class="cineclub-visti-rating-score"><i class="fas fa-star" aria-hidden="true"></i>{{ formatCineClubRating(attendee.rating) }}/10</span>
                    <span v-else class="cineclub-visti-no-ratings">{{ t('attendanceUnrated', 'Senza voto') }}</span>
                </li>
            </ul>
            <p v-else class="cineclub-visti-no-ratings screening-attendance-message">{{ t('attendanceEmpty', 'Nessuna presenza confermata.') }}</p>
        </details>
    </section>
</template>

<style scoped>
.screening-attendance { margin-bottom: var(--sp-5); }
.screening-attendance-event { border-block-start: 1px solid var(--border-1); }
.screening-attendance-event:last-child { border-block-end: 1px solid var(--border-1); }
.screening-attendance-event summary { min-height: 44px; padding: var(--sp-2h) var(--sp-1); cursor: pointer; }
.screening-attendance-event summary i { margin-inline: var(--sp-1); color: var(--sand-soft); }
.screening-attendance-count { display: inline-block; margin-inline-start: var(--sp-2); color: var(--text-2); font-size: var(--fs-sm); }
.screening-attendance-list { list-style: none; margin: 0; padding: 0 var(--sp-1); }
.screening-attendance-list li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: start; gap: var(--sp-2); padding-block: var(--sp-2); }
.screening-attendance-list strong { overflow-wrap: anywhere; }
.screening-attendance-list li > :not(.cineclub-visti-rating-avatar) { margin-top: var(--sp-2); }
.screening-attendance-list .cineclub-visti-rating-score { font-variant-numeric: tabular-nums; }
.screening-attendance-message { margin: 0; padding: var(--sp-1) var(--sp-1) var(--sp-2h); }
</style>
