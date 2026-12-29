import { getMovieTracker } from '../../legacy/movie-tracker-bridge';
import { useSessionStore } from '../../stores/session';
import { appPinia } from '../../vue-runtime';
import type { AppNotification } from './notifications.contract';

export async function openNotification(notification: AppNotification): Promise<void> {
    const session = useSessionStore(appPinia);
    const userId = session.userId;
    const valid = () => !!userId && session.authenticated && session.userId === userId;
    if (!valid()) return;
    const loader = window.appFeatureLoader;
    if (!loader) throw new Error('Navigazione non disponibile');
    if (notification.kind === 'friend_request' || notification.kind === 'friend_accepted') {
        if (!window.shellFeature) throw new Error('Navigazione non disponibile');
        await window.shellFeature.navigate('friendlist');
        if (!valid()) return;
        const friends = await loader.friends();
        if (!valid()) return;
        if (!friends) throw new Error('Amici non disponibili');
        if (notification.kind === 'friend_request') friends.openRequests();
        else friends.openFriends();
        return;
    }
    if (!notification.clubId) throw new Error('CineClub non disponibile');
    const feature = await loader.cineClub();
    if (!valid()) return;
    if (!feature) throw new Error('CineClub non disponibile');
    if (notification.kind === 'club_screening_rating_request') {
        if (!notification.movieId) throw new Error('Film non disponibile');
        await feature.openActivity(notification.clubId, 'visti');
        if (!valid()) return;
        const tracker = await getMovieTracker();
        if (!valid()) return;
        await tracker.ensureCoreMovieFeatures?.();
        if (!valid()) return;
        if (!tracker.showWatchedDateEditor) throw new Error('Modulo di valutazione non disponibile');
        await tracker.showWatchedDateEditor(notification.movieId, notification.clubId);
    } else if (notification.kind.startsWith('club_screening_')) {
        await feature.openActivity(notification.clubId, 'calendario', notification.screeningId ?? undefined);
    } else {
        await feature.openActivity(notification.clubId,
            notification.kind === 'club_member_joined' ? 'utenti'
                : notification.kind === 'club_proposal' ? 'da-vedere' : 'visti');
    }
}
