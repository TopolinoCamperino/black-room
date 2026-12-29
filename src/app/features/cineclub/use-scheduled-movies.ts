import { onBeforeUnmount, ref } from 'vue';
import type { CineClubCalendarDataSource, CineClubScreening } from '../../data/repositories/cineclub-calendar-types';

/** Shares scheduled-button state without tying it to the Home's six event slides. */
export function useScheduledMovies(source: () => CineClubCalendarDataSource | null | undefined) {
    const events = ref<CineClubScreening[]>([]);
    const loading = ref(false);
    const failed = ref(false);
    let generation = 0;
    let disposed = false;
    async function load(movieIds: number[]): Promise<void> {
        if (disposed) return;
        const request = ++generation;
        const calendar = source();
        if (!calendar || !movieIds.length) {
            events.value = []; loading.value = false; failed.value = false;
            return;
        }
        loading.value = true;
        try {
            const next = await calendar.getUpcomingScreenings(movieIds);
            if (disposed || request !== generation) return;
            events.value = next;
            failed.value = false;
        } catch {
            if (!disposed && request === generation) failed.value = true;
        } finally {
            if (!disposed && request === generation) loading.value = false;
        }
    }
    onBeforeUnmount(() => { disposed = true; generation += 1; });
    return { events, loading, failed, load };
}
