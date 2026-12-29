import type { CineClubScreening } from '../../data/repositories/cineclub-calendar-types';

/** Nearest future event that the calendar source has authorized the user to see. */
export function nextMovieScreening(events: CineClubScreening[], tmdbId: number, now = Date.now()): CineClubScreening | null {
    return events.filter(event => event.tmdbId === tmdbId && event.status === 'scheduled' && Date.parse(event.startsAt) > now)
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id))[0] ?? null;
}

/** Civil date in the screening's own timezone, independent of the viewer's zone. */
export function screeningDateParts(value: string | Date, timeZone: string): { date: string; time: string } {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date(value));
    const part = (name: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === name)?.value ?? '';
    return { date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` };
}

/** Reject nonexistent DST times. On overlaps, preserve an unchanged instant or choose the earlier one. */
export function screeningInstant(date: string, time: string, timeZone: string, original?: string): string | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
    if (original) {
        const initial = screeningDateParts(original, timeZone);
        if (initial.date === date && initial.time === time) return original;
    }
    const civil = Date.parse(`${date}T${time}:00Z`);
    if (!Number.isFinite(civil)) return null;
    const offsets = new Set<number>();
    for (const delta of [-36, -12, 0, 12, 36]) {
        const sample = civil + delta * 3600000;
        const local = screeningDateParts(new Date(sample), timeZone);
        offsets.add(Date.parse(`${local.date}T${local.time}:00Z`) - sample);
    }
    const matches = [...offsets].map(offset => civil - offset).filter(value => {
        const result = screeningDateParts(new Date(value), timeZone);
        return result.date === date && result.time === time;
    }).sort((a, b) => a - b);
    return matches.length ? new Date(matches[0]).toISOString() : null;
}
