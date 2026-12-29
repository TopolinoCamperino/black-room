import { createUserCache } from '../cache/create-user-cache';
import type { UserScopedCache } from '../cache/cache.contract';
import type { DataGateway } from './contracts';
import { SupabaseDataGateway } from './supabase-data-gateway';
import { CineClubRepository } from './repositories/cineclub-repository';
import { FriendshipRepository } from './repositories/friendship-repository';
import { MovieRepository } from './repositories/movie-repository';
import { ProfileRepository } from './repositories/profile-repository';
import { RatingRepository } from './repositories/rating-repository';
import { StatisticsRepository } from './repositories/statistics-repository';
import { UserContext } from './user-context';
import type { NotificationsRepository } from './repositories/notifications-repository';

export class AppDataLayer {
    readonly movies: MovieRepository;
    readonly ratings: RatingRepository;
    readonly profile: ProfileRepository;
    readonly friendships: FriendshipRepository;
    readonly cineClub: CineClubRepository;
    readonly statistics: StatisticsRepository;
    private notificationsPromise: Promise<NotificationsRepository> | null = null;

    constructor(
        readonly gateway: DataGateway,
        readonly cache: UserScopedCache,
        readonly users = new UserContext()
    ) {
        this.movies = new MovieRepository(gateway, cache, users);
        this.ratings = new RatingRepository(gateway, cache, users);
        this.profile = new ProfileRepository(gateway, cache, users);
        this.friendships = new FriendshipRepository(gateway, cache, users);
        this.cineClub = new CineClubRepository(gateway, cache, users);
        this.statistics = new StatisticsRepository(gateway, cache, users);
    }

    setCurrentUser(userId: string | null): void {
        this.users.setUser(userId);
    }

    getNotifications(): Promise<NotificationsRepository> {
        this.notificationsPromise ??= import('./repositories/notifications-repository')
            .then(({ NotificationsRepository }) => new NotificationsRepository(this.gateway, this.cache, this.users))
            .catch(error => {
                this.notificationsPromise = null;
                throw error;
            });
        return this.notificationsPromise;
    }

    async clearUser(userId: string): Promise<void> {
        await this.cache.clearUser(userId);
    }

    async clearCurrentUser(): Promise<void> {
        const userId = this.users.current();
        if (userId) await this.clearUser(userId);
    }
}

const browserAuthProvider = {
    async getAccessToken(): Promise<string | null> {
        const manager = window.authManager as {
            getAccessToken?: () => Promise<string | null>;
        } | undefined;
        return manager?.getAccessToken ? manager.getAccessToken() : null;
    },
    async refreshAuthState(): Promise<unknown> {
        const manager = window.authManager as {
            refreshAuthState?: () => Promise<unknown>;
        } | undefined;
        return manager?.refreshAuthState?.();
    }
};

export const appDataLayer = new AppDataLayer(
    new SupabaseDataGateway({ auth: browserAuthProvider }),
    createUserCache()
);
