<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, type CSSProperties } from 'vue';
import type { CineClubCalendarDataSource } from '../../data/repositories/cineclub-calendar-types';
import CineClubCalendar from './CineClubCalendar.vue';
import { useCineClubI18n } from './use-cineclub-i18n';

defineProps<{ source: CineClubCalendarDataSource; clubId: string }>();
const emit = defineEmits<{ close: []; openDay: [date: string] }>();
const t = useCineClubI18n();
const panel = ref<HTMLElement | null>(null);
const position = ref<CSSProperties>({ left: '12px', top: '12px', maxHeight: 'calc(100dvh - 24px)' });
let anchor: HTMLElement | null = null;
let opener: HTMLElement | null = null;
let observer: ResizeObserver | undefined;
let closed = false;
let disposed = false;
let restoreFocus = true;

function close(restore = true): void {
    if (closed) return;
    closed = true;
    restoreFocus = restore;
    emit('close');
}
function openDay(date: string): void {
    if (closed) return;
    closed = true;
    restoreFocus = true;
    emit('openDay', date);
}
function place(): void {
    if (disposed || closed || !anchor || !panel.value) return;
    const rect = anchor.getBoundingClientRect();
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (!anchor.isConnected || rect.bottom <= 0 || rect.top >= height || rect.right <= 0 || rect.left >= width) {
        close(false);
        return;
    }
    const gutter = 12;
    const gap = 8;
    const panelWidth = Math.min(360, Math.max(0, width - gutter * 2));
    const below = Math.max(0, height - gutter - rect.bottom - gap);
    const above = Math.max(0, rect.top - gap - gutter);
    const naturalHeight = panel.value.scrollHeight || panel.value.getBoundingClientRect().height;
    const flip = naturalHeight > below && above > below;
    const available = flip ? above : below;
    const panelHeight = Math.min(naturalHeight, available);
    position.value = {
        left: `${Math.max(gutter, Math.min(rect.right - panelWidth, width - panelWidth - gutter))}px`,
        top: `${Math.max(gutter, flip ? rect.top - gap - panelHeight : rect.bottom + gap)}px`,
        maxHeight: `${available}px`
    };
}
function onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || closed) return;
    event.preventDefault();
    event.stopPropagation();
    close();
}
function outside(event: Event): void {
    const target = event.target;
    if (!(target instanceof Node) || panel.value?.contains(target) || anchor?.contains(target)) return;
    close(false);
}
onMounted(async () => {
    anchor = document.querySelector<HTMLElement>('#club-calendar-tab');
    opener = anchor ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    await nextTick();
    if (disposed) return;
    if (!anchor) { close(false); return; }
    place();
    await nextTick();
    if (disposed || closed) return;
    panel.value?.querySelector<HTMLButtonElement>('.calendar-popover-close')?.focus({ preventScroll: true });
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(place);
        observer.observe(anchor);
        if (panel.value) observer.observe(panel.value);
    }
});
onBeforeUnmount(() => {
    disposed = true;
    document.removeEventListener('keydown', onKeydown);
    document.removeEventListener('pointerdown', outside);
    document.removeEventListener('focusin', outside);
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
    observer?.disconnect();
    if (restoreFocus && opener?.isConnected) opener.focus();
});
</script>

<template>
    <Teleport to="body">
        <Transition name="anchored-popover" appear>
            <section id="club-calendar-popover" ref="panel" class="cineclub-calendar-popover anchored-popover" role="dialog" aria-labelledby="club-calendar-popover-heading" :style="position">
                <h2 id="club-calendar-popover-heading" class="calendar-popover-label">{{ t('calendar.tab', 'Calendario') }}</h2>
                <button type="button" class="calendar-popover-close" :aria-label="t('calendar.close', 'Chiudi')" @click="close()"><i class="fas fa-times" aria-hidden="true"></i></button>
                <CineClubCalendar class="anchored-popover__body" :source="source" :club-id="clubId" display="month" @open-day="openDay" />
            </section>
        </Transition>
    </Teleport>
</template>

<style scoped>
.cineclub-calendar-popover { position: fixed; z-index: var(--z-modal); box-sizing: border-box; width: min(360px, calc(100vw - 24px)); overflow: auto; overscroll-behavior: contain; padding: var(--sp-4); color: var(--text-primary); background: var(--bg-3); border: 1px solid var(--border-color); border-radius: var(--r-md); box-shadow: var(--shadow-2); }
.calendar-popover-label { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
.calendar-popover-close { position: absolute; top: 8px; right: 8px; display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 0; color: var(--text-secondary); background: transparent; font-size: var(--fs-md); cursor: pointer; }
.calendar-popover-close:hover { background: transparent; color: var(--text-primary); }
.calendar-popover-close:focus-visible { outline: 2px solid var(--action-club-text); outline-offset: -2px; }
.cineclub-calendar-popover :deep(.club-calendar) { min-width: 0; margin: 0; }
</style>
