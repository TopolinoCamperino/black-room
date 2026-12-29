import type { CineClubFeatureController } from './cineclub/mount-cineclub';
import type { PersonalMovieListsFeatureController } from './personal-lists/mount-personal-movie-lists';
import type { StatisticsFeatureController } from './statistics/mount-statistics';
import type { FriendsFeatureController } from './friends/mount-friends';

export interface AppFeatureLoader {
    cineClub(): Promise<CineClubFeatureController | null>;
    personalMovieLists(): Promise<PersonalMovieListsFeatureController | null>;
    statistics(): Promise<StatisticsFeatureController | null>;
    friends(): Promise<FriendsFeatureController | null>;
}

function retryable<T>(
    current: Promise<T> | null,
    load: () => Promise<T>,
    reset: () => void
): Promise<T> {
    if (current) return current;
    const pending = load().then(value => {
        if (value === null) reset();
        return value;
    }).catch(error => {
        reset();
        throw error;
    });
    return pending;
}

let cineClubPromise: Promise<CineClubFeatureController | null> | null = null;
let personalListsPromise: Promise<PersonalMovieListsFeatureController | null> | null = null;
let statisticsPromise: Promise<StatisticsFeatureController | null> | null = null;
let friendsPromise: Promise<FriendsFeatureController | null> | null = null;

export const appFeatureLoader: AppFeatureLoader = {
    cineClub() {
        if (window.cineclubFeature) return Promise.resolve(window.cineclubFeature);
        cineClubPromise = retryable(
            cineClubPromise,
            async () => (await import('./cineclub/mount-cineclub')).mountCineClubFeature(),
            () => { cineClubPromise = null; }
        );
        return cineClubPromise;
    },

    personalMovieLists() {
        if (window.personalMovieListsFeature) {
            return Promise.resolve(window.personalMovieListsFeature);
        }
        personalListsPromise = retryable(
            personalListsPromise,
            async () => (
                await import('./personal-lists/mount-personal-movie-lists')
            ).mountPersonalMovieListsFeature(),
            () => { personalListsPromise = null; }
        );
        return personalListsPromise;
    },

    statistics() {
        if (window.statisticsFeature) return Promise.resolve(window.statisticsFeature);
        statisticsPromise = retryable(
            statisticsPromise,
            async () => (await import('./statistics/mount-statistics')).mountStatisticsFeature(),
            () => { statisticsPromise = null; }
        );
        return statisticsPromise;
    },

    friends() {
        if (window.friendsFeature) return Promise.resolve(window.friendsFeature);
        friendsPromise = retryable(
            friendsPromise,
            async () => (await import('./friends/mount-friends')).mountFriendsFeature(),
            () => { friendsPromise = null; }
        );
        return friendsPromise;
    }
};
