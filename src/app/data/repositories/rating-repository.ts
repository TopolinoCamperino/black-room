import { CACHE_POLICIES } from '../cache-policies';
import { RepositoryBase } from './repository-base';

export interface RatingInput {
    movieId: number;
    rating: number;
    review?: string | null;
    watchDate?: string | null;
    platform?: string | null;
}

export class RatingRepository extends RepositoryBase {
    async get(movieId: number | string): Promise<number | null> {
        return this.cached('ratings', String(movieId), CACHE_POLICIES.ratings, async () => {
            const userId = this.users.require();
            const rows = await this.gateway.execute(client => client
                .from('user_movies')
                .select('rating')
                .eq('user_id', userId)
                .eq('movie_id', Number(movieId))
                .not('rating', 'is', null)
                .limit(1));
            return rows[0]?.rating ?? null;
        });
    }

    async getWatchedDetails(movieId: number | string): Promise<unknown | null> {
        const userId = this.users.require();
        const rows = await this.gateway.execute(client => client
            .from('user_movies')
            .select('rating, review, watch_date, platform, notes, status')
            .eq('user_id', userId)
            .eq('movie_id', Number(movieId))
            .limit(1));
        const row = rows[0];
        if (!row) return null;
        return {
            rating: row.rating,
            review: row.review,
            watchDate: row.watch_date,
            platform: row.platform,
            notes: row.notes,
            currentStatus: row.status
        };
    }

    async save(input: RatingInput): Promise<unknown> {
        if (!Number.isFinite(input.rating) || input.rating < 0 || input.rating > 10) {
            throw new Error('La valutazione deve essere compresa tra 0 e 10');
        }
        const result = await this.gateway.execute(client => client.rpc('save_movie_rating', {
            movie_id_param: input.movieId,
            rating_param: input.rating,
            ...(input.review ? { review_param: input.review } : {}),
            ...(input.watchDate ? { watch_date_param: input.watchDate } : {}),
            ...(input.platform ? { platform_param: input.platform } : {})
        }));
        await this.invalidate('ratings', 'movies', 'statistics');
        return result;
    }
}
