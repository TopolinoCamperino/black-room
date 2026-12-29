export type CineClubScreeningResponse = 'accepted' | 'pending' | 'declined';

export interface CineClubScreeningParticipant {
    userId: string;
    displayName: string;
    response: CineClubScreeningResponse;
    respondedAt: string | null;
}

export interface CineClubScreening {
    id: string;
    clubId: string;
    tmdbId: number;
    title: string;
    posterPath: string | null;
    createdBy: string;
    creatorName: string;
    startsAt: string;
    timeZone: string;
    location: string | null;
    inviteAll: boolean;
    status: 'scheduled' | 'cancelled';
    revision: number;
    createdAt: string;
    updatedAt: string;
    myResponse: CineClubScreeningResponse;
    myRespondedAt: string | null;
    canManage: boolean;
    participants: CineClubScreeningParticipant[];
}

export interface CineClubScreeningInput {
    id?: string;
    tmdbId: number;
    startsAt: string;
    timeZone: string;
    location: string | null;
    inviteAll: boolean;
    participantIds: string[];
}

export interface CineClubCalendarDataSource {
    getUpcomingScreenings(tmdbIds?: number[]): Promise<CineClubScreening[]>;
    getScreenings(range: { from: string; to: string }): Promise<CineClubScreening[]>;
    getScreening(id: string): Promise<CineClubScreening>;
    saveScreening(input: CineClubScreeningInput): Promise<string>;
    respondToScreening(id: string, response: CineClubScreeningResponse): Promise<void>;
    cancelScreening(id: string): Promise<void>;
}

export const CINECLUB_CALENDAR_CHANGED_EVENT = 'movietracker:cineclub-calendar-changed';
