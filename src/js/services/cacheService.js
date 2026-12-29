import { logger } from './loggerService.js';

export class CacheService {
    constructor() {
        this.entries = new Map();
    }

    async isCacheValid(cacheKey, ttl) {
        const cached = await this.get(cacheKey);
        return !!cached;
    }

    async get(cacheKey) {
        const entry = this.entries.get(cacheKey);
        if (!entry) return null;
        if (entry.expiresAt <= Date.now()) {
            this.entries.delete(cacheKey);
            return null;
        }
        return entry.data;
    }

    async set(cacheKey, data, ttl) {
        this.entries.set(cacheKey, {
            data,
            expiresAt: Date.now() + Math.max(0, Number(ttl) || 0)
        });
    }

    clear() {
        this.entries.clear();
    }

    getStats() {
        return { size: this.entries.size, entries: [...this.entries.keys()] };
    }
}

export class DirectorsCache extends CacheService {
    constructor() {
        super();
        this.directorsCacheTTL = 60 * 60 * 1000; // 1 hour
        this.detailsCacheTTL = 30 * 60 * 1000;   // 30 min
    }

    async getDirectorsList(fetchFn) {
        const cacheKey = 'directors_list';

        const cachedData = await this.get(cacheKey);
        if (cachedData) {
            logger.info('🎯 DirectorsCache: List loaded from session cache');
            return cachedData;
        }

        const directors = await fetchFn();
        await this.set(cacheKey, directors, this.directorsCacheTTL);
        return directors;
    }

    async getDirectorDetails(personId, quality, fetchFn) {
        const cacheKey = `director_details_${personId}_${quality}`;

        const cachedData = await this.get(cacheKey);
        if (cachedData) {
            logger.info(`🎯 DirectorsCache: Details for ${personId} loaded from SQLite cache`);
            return cachedData;
        }

        const details = await fetchFn();
        await this.set(cacheKey, details, this.detailsCacheTTL);
        return details;
    }
}
