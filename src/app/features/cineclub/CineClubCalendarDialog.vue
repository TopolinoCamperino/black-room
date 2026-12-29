<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import type { CineClubCalendarDataSource, CineClubScreening } from '../../data/repositories/cineclub-calendar-types';
import { activateModalAccessibility, deactivateModalAccessibility, isTopModalAccessibility } from '../../../js/utils/modal-accessibility.js';
import CineClubCalendar from './CineClubCalendar.vue';
import { useCineClubI18n } from './use-cineclub-i18n';

defineProps<{ source: CineClubCalendarDataSource; clubId: string; initialScreeningId?: string | null; initialDate?: string | null }>();
const emit = defineEmits<{ close: []; edit: [screening: CineClubScreening] }>();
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
                <header class="calendar-popup-header">
                    <h2 id="club-calendar-heading">{{ t('calendar.dayTitle', 'Visioni del CineClub') }}</h2>
                    <button type="button" class="calendar-popup-close" :aria-label="t('calendar.close', 'Chiudi')" @click="close"><i class="fas fa-xmark" aria-hidden="true"></i></button>
                </header>
                <div class="calendar-popup-body">
                    <CineClubCalendar :source="source" :club-id="clubId" :initial-screening-id="initialScreeningId" :initial-date="initialDate" display="agenda" @edit="emit('edit', $event)" />
                </div>
            </section>
        </div>
    </Teleport>
</template>

<style scoped>
.cineclub-calendar-overlay { position: fixed; inset: 0; z-index: var(--z-modal); display: grid; place-items: center; padding: 24px; background: rgb(0 0 0 / .72); }
.cineclub-calendar-dialog { display: flex; flex-direction: column; width: min(100%, 680px); min-width: 0; max-height: calc(100dvh - 48px); overflow: hidden; color: var(--text-primary); background: var(--bg-3); border: 1px solid var(--border-color); border-radius: 16px; box-shadow: var(--shadow-3); }
.calendar-popup-header { display: flex; flex-shrink: 0; align-items: center; justify-content: space-between; gap: 16px; padding: 16px 18px 8px 24px; }
.calendar-popup-header h2 { margin: 0; min-width: 0; overflow-wrap: anywhere; font: 500 1.6rem/1.2 'Newsreader', Georgia, serif; }
.calendar-popup-close { display: grid; place-items: center; flex-shrink: 0; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 0; color: var(--text-secondary); background: transparent; font-size: 1.15rem; cursor: pointer; }
.calendar-popup-close:hover { color: var(--text-primary); background: transparent; }
.calendar-popup-close:focus-visible { outline: 2px solid var(--action-club-text); outline-offset: 2px; }
.calendar-popup-body { min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 8px 24px 24px; }
.calendar-popup-body :deep(.club-calendar) { margin: 0; min-width: 0; }
.calendar-popup-body :deep(.calendar-agenda) { margin-top: 0; }
@media (max-width: 540px) {
    .cineclub-calendar-overlay { padding: 12px; }
    .cineclub-calendar-dialog { max-height: calc(100dvh - 24px); border-radius: 12px; }
    .calendar-popup-header { gap: 8px; padding: 12px 8px 4px 16px; }
    .calendar-popup-header h2 { font-size: 1.35rem; }
    .calendar-popup-body { padding: 8px 16px 16px; }
}
</style>
