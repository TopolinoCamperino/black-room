import type { CachePolicy } from '../cache/cache.contract';

const policy = (ttlMs: number, version = 1): CachePolicy => ({
    ttlMs,
    scope: 'user',
    version
});

export const CACHE_POLICIES = Object.freeze({
    movieLists: policy(30_000),
    localizedMovieMetadata: policy(24 * 60 * 60_000, 2),
    movieStatus: policy(15_000),
    ratings: policy(30_000),
    profile: policy(5 * 60_000),
    friendships: policy(60_000, 2),
    cineClub: policy(30_000),
    statistics: policy(2 * 60_000)
});
