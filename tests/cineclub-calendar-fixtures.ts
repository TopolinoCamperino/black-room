import { vi } from 'vitest';
import type { CineClubCalendarDataSource, CineClubScreening } from '../src/app/data/repositories/cineclub-calendar-types';

export function screening(overrides: Partial<CineClubScreening> = {}): CineClubScreening {
    return { id: 'screening-1', clubId: 'club-1', tmdbId: 101, title: 'Arrival', posterPath: null, createdBy: 'me', creatorName: 'Luca', startsAt: '2030-06-15T18:30:00Z', timeZone: 'Europe/Rome', location: 'Cinema', inviteAll: true, status: 'scheduled', revision: 1, createdAt: '2030-06-01T10:00:00Z', updatedAt: '2030-06-01T10:00:00Z', myResponse: 'pending', myRespondedAt: null, canManage: true, participants: [{ userId: 'me', displayName: 'Luca', response: 'accepted', respondedAt: '2030-06-01T10:00:00Z' }, { userId: 'friend', displayName: 'Ada', response: 'pending', respondedAt: null }], ...overrides };
}
export function calendarSource(event: CineClubScreening = screening()): CineClubCalendarDataSource {
    return { getUpcomingScreenings: vi.fn().mockResolvedValue([event]), getScreenings: vi.fn().mockResolvedValue([event]), getScreening: vi.fn().mockResolvedValue(event), saveScreening: vi.fn().mockResolvedValue(event.id), respondToScreening: vi.fn().mockResolvedValue(undefined), cancelScreening: vi.fn().mockResolvedValue(undefined) };
}
