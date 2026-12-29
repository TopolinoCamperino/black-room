// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openNotification } from '../src/app/features/notifications/open-notification';
import type { AppNotification } from '../src/app/features/notifications/notifications.contract';
import { useSessionStore } from '../src/app/stores/session';
import { appPinia } from '../src/app/vue-runtime';

const session = useSessionStore(appPinia);
const friends = { openRequests: vi.fn(), openFriends: vi.fn() };
const club = { openActivity: vi.fn().mockResolvedValue(undefined) };
const navigate = vi.fn().mockResolvedValue(undefined);

function notification(kind: AppNotification['kind']): AppNotification {
    return { id: 1, kind, actorId: 'other', actorName: 'Ada', clubId: 'club-b', clubName: 'Cinema',
        movieId: 550, movieTitle: 'Fight Club', friendshipId: null, createdAt: '2026-10-26T10:00:00Z', readAt: null };
}

beforeEach(() => {
    vi.clearAllMocks();
    session.setSession(true, 'user-1');
    window.shellFeature = { navigate } as unknown as NonNullable<Window['shellFeature']>;
    window.appFeatureLoader = {
        friends: vi.fn().mockResolvedValue(friends), cineClub: vi.fn().mockResolvedValue(club)
    } as unknown as NonNullable<Window['appFeatureLoader']>;
});
afterEach(() => {
    session.setSession(false);
    delete window.shellFeature;
    delete window.appFeatureLoader;
});

describe('notification navigation', () => {
    it.each(['club_screening_invite', 'club_screening_updated', 'club_screening_cancelled', 'club_screening_response'] as const)('opens the exact screening for %s', async kind => {
        await openNotification({ ...notification(kind), screeningId: 'screening-42', screeningResponse: kind === 'club_screening_response' ? 'accepted' : null });
        expect(club.openActivity).toHaveBeenCalledWith('club-b', 'calendario', 'screening-42');
    });
    it.each(['friend_request', 'friend_accepted'] as const)('opens the right friends tab for %s', async kind => {
        await openNotification(notification(kind));
        expect(navigate).toHaveBeenCalledWith('friendlist');
        expect(kind === 'friend_request' ? friends.openRequests : friends.openFriends).toHaveBeenCalledOnce();
        expect(club.openActivity).not.toHaveBeenCalled();
    });
    it.each([
        ['club_member_joined', 'utenti'], ['club_proposal', 'da-vedere'],
        ['club_watched', 'visti'], ['club_review', 'visti']
    ] as const)('opens the notified club and section for %s', async (kind, section) => {
        await openNotification(notification(kind));
        expect(club.openActivity).toHaveBeenCalledWith('club-b', section);
        expect(navigate).not.toHaveBeenCalled();
    });
    it('opens the rating form for the notified movie and club', async () => {
        const showWatchedDateEditor = vi.fn();
        const ensureCoreMovieFeatures = vi.fn();
        window.movieTracker = { showWatchedDateEditor, ensureCoreMovieFeatures };
        try {
            await openNotification(notification('club_screening_rating_request'));
            expect(club.openActivity).toHaveBeenCalledWith('club-b', 'visti');
            expect(ensureCoreMovieFeatures).toHaveBeenCalledOnce();
            expect(showWatchedDateEditor).toHaveBeenCalledWith(550, 'club-b');
        } finally {
            delete window.movieTracker;
        }
    });
    it('does not navigate a pending notification after switching account', async () => {
        vi.mocked(window.appFeatureLoader!.cineClub).mockImplementationOnce(async () => {
            session.setSession(true, 'user-2');
            return club as unknown as Awaited<ReturnType<NonNullable<Window['appFeatureLoader']>['cineClub']>>;
        });
        await openNotification(notification('club_review'));
        expect(club.openActivity).not.toHaveBeenCalled();
    });
    it('does not load features while logged out', async () => {
        session.setSession(false);
        await openNotification(notification('friend_request'));
        expect(navigate).not.toHaveBeenCalled();
    });
    it('reports unavailable club context without opening another club', async () => {
        await expect(openNotification({ ...notification('club_review'), clubId: null })).rejects.toThrow();
        expect(club.openActivity).not.toHaveBeenCalled();
    });
});
