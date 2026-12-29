<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import type { CineClubCalendarDataSource, CineClubScreening } from '../../data/repositories/cineclub-calendar-types';
import { activateModalAccessibility, deactivateModalAccessibility, isTopModalAccessibility } from '../../../js/utils/modal-accessibility.js';
import CineClubCalendar from './CineClubCalendar.vue';
import { useCineClubI18n } from './use-cineclub-i18n';

defineProps<{ source: CineClubCalendarDataSource; clubId: string; initialScreeningId?: string | null; initialDate?: string | null }>();
const emit = defineEmits<{ close: []; edit: [screening: CineClubScreening]; openMovie: [tmdbId: number] }>();
const t = useCineClubI18n();
const dialog = ref<HTMLElement | null>(null);
let previousOverflow = '';
let closed = false;

function close(): void {
    if (closed) return;
    closed = true;
    emit('close');
}
function onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !isTopModalAccessibility(dialog.value)) return;
    event.preventDefault();
    event.stopPropagation();
    close();
}
function onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget && isTopModalAccessibility(dialog.value)) close();
}
onMounted(() => {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeydown);
    activateModalAccessibility(dialog.value, '.calendar-popup-close');
});
onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKeydown);
    deactivateModalAccessibility(dialog.value);
    document.body.style.overflow = previousOverflow;
});
</script>

<template>
    <Teleport to="body">
        <div class="cineclub-calendar-overlay" @click="onBackdrop">
            <section id="club-calendar-panel" ref="dialog" class="cineclub-calendar-dialog" role="dialog" aria-modal="true" aria-labelledby="club-calendar-heading" tabindex="-1">
                <h2 id="club-calendar-heading">{{ initialScreeningId ? t('calendar.eventTitle', 'Dettaglio proiezione') : t('calendar.dayTitle', 'Visioni del CineClub') }}</h2>
                <button type="button" class="calendar-popup-close" :aria-label="t('calendar.close', 'Chiudi')" @click="close"><i class="fas fa-times" aria-hidden="true"></i></button>
                <div class="calendar-popup-body">
                    <CineClubCalendar :source="source" :club-id="clubId" :initial-screening-id="initialScreeningId" :initial-date="initialDate" display="agenda"
                        @edit="emit('edit', $event)" @open-movie="emit('openMovie', $event)" />
                </div>
            </section>
        </div>
    </Teleport>
</template>

<style scoped>
.cineclub-calendar-overlay { position: fixed; inset: 0; z-index: var(--z-modal); display: grid; place-items: center; padding: var(--sp-5); background: rgb(0 0 0 / .72); }
.cineclub-calendar-dialog { position: relative; display: flex; flex-direction: column; width: min(100%, 680px); min-width: 0; max-height: calc(100dvh - 48px); overflow: hidden; color: var(--text-primary); background: var(--bg-3); border: 1px solid var(--border-color); border-radius: var(--r-lg); box-shadow: var(--shadow-3); animation: screening-detail-in 360ms cubic-bezier(.22, 1, .36, 1) both; }
@keyframes screening-detail-in { from { opacity: 0; transform: translateY(-10px) scale(.96); } to { opacity: 1; transform: none; } }
#club-calendar-heading { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); }
.calendar-popup-close { position: absolute; z-index: 1; top: 10px; right: 12px; display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: var(--r-sm); color: var(--text-secondary); background: var(--bg-3); font-size: var(--fs-lg); cursor: pointer; }
.calendar-popup-close:hover { color: var(--text-primary); background: transparent; }
.calendar-popup-close:focus-visible { outline: 2px solid var(--action-club-text); outline-offset: 2px; }
.calendar-popup-body { min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: var(--sp-4h) var(--sp-5) var(--sp-3); }
.calendar-popup-body:not(:has(.screening)) { padding-right: 60px; }
.calendar-popup-body :deep(.club-calendar) { margin: 0; min-width: 0; }
.calendar-popup-body :deep(.calendar-agenda) { margin-top: 0; }
@media (max-width: 600px) {
    .cineclub-calendar-overlay { padding: var(--sp-3); }
    .cineclub-calendar-dialog { max-height: calc(100dvh - 24px); border-radius: var(--r-md); }
    .calendar-popup-close { top: 5px; right: 5px; }
    .calendar-popup-body { padding: var(--sp-4) var(--sp-4) var(--sp-2); }
}
@media (prefers-reduced-motion: reduce) { .cineclub-calendar-dialog { animation: none; } }
</style>
