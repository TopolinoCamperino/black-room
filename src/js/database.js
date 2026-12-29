import { appDataLayer } from '../app/data/app-data-layer.ts';

export class Database {
    constructor(dataLayer = appDataLayer) {
        this.dataLayer = dataLayer;

        // Auth token caching
        this.authTokenCache = {
            token: null,
            expires: null,
            isRefreshing: false
        };

        // Request deduplication
        this.pendingRequests = new Map();

        // Production logging control - safe fallback for Electron environment
        this.isProduction = this.detectProductionMode();

        // Data caching
        this.dataCache = new Map();
    }

    /**
     * Detect production mode safely across different environments
     */
    detectProductionMode() {
        try {
            // Check if process is defined and has NODE_ENV
            if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'production') {
                return true;
            }

            // Check if we're in a packaged Electron app
            if (typeof window !== 'undefined' && window.require) {
                try {
                    const { app } = window.require('electron').remote || window.require('@electron/remote') || {};
                    if (app && app.isPackaged) {
                        return true;
                    }
                } catch (e) {
                    // Ignore errors accessing electron
                }
            }

            // Default to development mode
            return false;
        } catch (error) {
            // If anything fails, default to development mode (more verbose logging)
            return false;
        }
    }

    /**
     * Conditional logging - only logs in development
     */
    debugLog(...args) {
        // OPTIMIZATION: Reduce logging in production
        if (!this.isProduction) {
            console.log('[Database]', ...args);
        }
    }

    /**
     * Conditional error logging - always logs errors but reduces detail in production
     */
    errorLog(...args) {
        if (this.isProduction) {
            console.error('Database error occurred');
        } else {
            console.error(...args);
        }
    }

    async getAuthToken() {
        try {
            // Check cache first
            if (this.authTokenCache.token && this.authTokenCache.expires > Date.now()) {
                return this.authTokenCache.token;
            }

            // If already refreshing, wait for it
            if (this.authTokenCache.isRefreshing) {
                return new Promise((resolve) => {
                    const checkInterval = setInterval(() => {
                        if (!this.authTokenCache.isRefreshing) {
                            clearInterval(checkInterval);
                            resolve(this.authTokenCache.token);
                        }
                    }, 50);
                });
            }

            this.authTokenCache.isRefreshing = true;

            let token = null;
            let tokenExpiry = null;

            // 1. Try to get from AuthManager (Primary Source)
            if (window.authManager) {
                token = await window.authManager.getAccessToken();
                if (token) {
                    // Estimate expiry (JWT tokens usually last 1 hour)
                    tokenExpiry = Date.now() + 50 * 60 * 1000; // 50 minutes for safety
                    console.log('✅ Token obtained from AuthManager');
                }
            }

            // 2. Fallback to Supabase session directly if AuthManager failed
            if (!token && window.supabaseClient) {
                try {
                    const { data: { session } } = await window.supabaseClient.auth.getSession();
                    if (session?.access_token) {
                        token = session.access_token;
                        tokenExpiry = session.expires_at ? session.expires_at * 1000 - 5 * 60 * 1000 : Date.now() + 50 * 60 * 1000;
                        console.log('✅ Token obtained from SupabaseClient');
                    }
                } catch (e) {
                    console.warn('Failed to get session from SupabaseClient:', e);
                }
            }

            // 3. Last Resort: Try to refresh if we have a client
            if (!token && window.supabaseClient) {
                try {
                    console.log('🔄 Attempting session refresh...');
                    const { data: { session }, error } = await window.supabaseClient.auth.refreshSession();
                    if (session?.access_token && !error) {
                        token = session.access_token;
                        tokenExpiry = session.expires_at ? session.expires_at * 1000 - 5 * 60 * 1000 : Date.now() + 50 * 60 * 1000;
                        console.log('✅ Token refreshed successfully');
                    }
                } catch (refreshError) {
                    console.log('⚠️ Token refresh failed');
                }
            }

            // REMOVED: Fallback to localStorage 'supabase_access_token'
            // This was causing issues with stale tokens being sent to the server
            // if (!token) {
            //     token = localStorage.getItem('supabase_access_token');
            //     tokenExpiry = Date.now() + 10 * 60 * 1000;
            // }

            // Update cache
            this.authTokenCache.token = token;
            this.authTokenCache.expires = tokenExpiry;
            this.authTokenCache.isRefreshing = false;

            if (!token) {
                console.debug('Nessuna sessione autenticata attiva');
                // Force re-authentication
                if (window.authManager) {
                    window.authManager.notifyListeners('token_expired', null);
                }
            }

            return token;
        } catch (error) {
            this.authTokenCache.isRefreshing = false;
            this.errorLog('Failed to get auth token:', error);
            return null;
        }
    }

    /**
     * Invalidate auth token cache (call when token expires or auth changes)
     */
    invalidateAuthCache() {
        this.authTokenCache.token = null;
        this.authTokenCache.expires = null;
        this.authTokenCache.isRefreshing = false;
    }

    /**
     * Set current user and invalidate caches
     */
    setCurrentUser(userId) {
        this.dataLayer.setCurrentUser(userId);

        // Invalidate auth token cache
        this.invalidateAuthCache();

        // Invalidate data cache as data belongs to previous user
        this.invalidateDataCache();

        // Clear pending requests
        this.pendingRequests.clear();
    }

    async init() {
        console.log('Supabase data layer initialized');
    }

    async makeRequest(endpoint, options = {}) {
        throw new Error(
            `Contratto legacy non disponibile senza Express: ${options.method || 'GET'} ${endpoint}`
        );
    }

    async updateMovieStatus(movieId, status, watchDate = null, platform = null, movieData = null) {
        const data = {
            movieId: parseInt(movieId),
            status: status,
            dateAdded: new Date().toISOString(),
            watchDate: watchDate,
            platform: platform,
            movieData: movieData
        };

        const result = await this.dataLayer.movies.updateStatus(data);

        // OPTIMIZATION: Invalidate ALL list caches after status change
        // We must invalidate all because we don't know which list the movie was removed from
        this.invalidateCacheEntry('watchlist_movies');
        this.invalidateCacheEntry('watched_movies');
        this.invalidateCacheEntry('favorite_movies');

        return result;
    }

    async getMovieStatus(movieId) {
        try {
            return await this.dataLayer.movies.getStatus(movieId);
        } catch (error) {
            return null;
        }
    }

    async getMovieStatuses(movieIds) {
        try {
            return await this.dataLayer.movies.getStatuses(movieIds);
        } catch (error) {
            return new Map(movieIds.map(movieId => [Number(movieId), null]));
        }
    }



    async getWatchlistMovies() {
        // OPTIMIZATION: Check cache first
        const cacheKey = 'watchlist_movies';
        const cacheExpiry = 30 * 1000; // 30 seconds cache

        if (this.dataCache.has(cacheKey)) {
            const cached = this.dataCache.get(cacheKey);
            if (Date.now() - cached.timestamp < cacheExpiry) {
                return cached.data;
            }
        }

        this.debugLog('getWatchlistMovies called');
        // Prevent browser caching with bustCache: true
        const movies = await this.dataLayer.movies.list('watchlist');

        // Cache the result
        this.dataCache.set(cacheKey, {
            data: movies,
            timestamp: Date.now()
        });

        this.debugLog('Watchlist movies count:', movies.length);
        return movies;
    }

    async getWatchedMovies() {
        // OPTIMIZATION: Check cache first
        const cacheKey = 'watched_movies';
        const cacheExpiry = 30 * 1000; // 30 seconds cache

        if (this.dataCache.has(cacheKey)) {
            const cached = this.dataCache.get(cacheKey);
            if (Date.now() - cached.timestamp < cacheExpiry) {
                return cached.data;
            }
        }

        this.debugLog('getWatchedMovies called');
        // Prevent browser caching with bustCache: true
        const movies = await this.dataLayer.movies.list('watched');

        // Cache the result
        this.dataCache.set(cacheKey, {
            data: movies,
            timestamp: Date.now()
        });

        this.debugLog('Watched movies count:', movies.length);
        return movies;
    }

    async getFavoriteMovies() {
        this.debugLog('getFavoriteMovies called');
        // Prevent browser caching with bustCache: true
        const movies = await this.dataLayer.movies.list('favorite');
        this.debugLog('Favorite movies count:', movies.length);
        return movies;
    }


    async addMovieRating(movieId, rating, review = null, watchDate = null, platform = null) {
        const data = {
            movieId: parseInt(movieId),
            rating: parseFloat(rating),
            review: review,
            watchDate: watchDate || new Date().toISOString(),
            platform: platform
        };

        return this.dataLayer.ratings.save(data);
    }

    async getMovieRating(movieId) {
        try {
            return await this.dataLayer.ratings.get(movieId);
        } catch (error) {
            return null;
        }
    }

    async getWatchedMovieDetails(movieId) {
        try {
            return await this.dataLayer.ratings.getWatchedDetails(movieId);
        } catch (error) {
            console.error('Error getting watched movie details:', error);
            return null;
        }
    }

    async removeFromList(movieId, listType) {
        const result = await this.dataLayer.movies.removeFromList(movieId, listType);

        // OPTIMIZATION: Invalidate relevant caches after removal
        if (listType === 'watchlist') {
            this.invalidateCacheEntry('watchlist_movies');
        } else if (listType === 'watched') {
            this.invalidateCacheEntry('watched_movies');
        }

        return result;
    }

    async removeFromAllLists(movieId) {
        try {
            const results = await this.dataLayer.movies.removeFromAllLists(movieId);

            // CRITICAL FIX: Invalidate ALL caches after removal from all lists
            this.invalidateCacheEntry('watchlist_movies');
            this.invalidateCacheEntry('watched_movies');
            this.invalidateCacheEntry('favorite_movies');

            return results;
        } catch (error) {
            console.error('ERROR: removeFromAllLists failed for movie:', movieId, error);
            throw error;
        }
    }

    async getStats() {
        try {
            const stats = await this.dataLayer.statistics.getOverview();
            return stats;
        } catch (error) {
            console.error('Database.getStats error:', error);
            throw error;
        }
    }

    async getUserLists() {
        const response = await this.makeRequest('/movies/lists');
        return response.lists || {};
    }

    async addCustomList(listName) {
        const data = { listName: listName };
        const result = await this.makeRequest('/movies/lists', {
            method: 'POST',
            body: JSON.stringify(data)
        });
        await this.invalidatePersistentCache();
        return result;
    }

    async addMovieToCustomList(movieId, listName) {
        const data = {
            movieId: parseInt(movieId),
            listName: listName
        };
        const result = await this.makeRequest('/movies/lists/add', {
            method: 'POST',
            body: JSON.stringify(data)
        });
        await this.invalidatePersistentCache();
        return result;
    }

    async getCustomListMovies(listName) {
        const response = await this.makeRequest(`/movies/lists/${encodeURIComponent(listName)}`);
        return response.movies || [];
    }

    async cacheMovie(movieData) {
        return this.dataLayer.movies.cacheMovie(movieData.movieId, movieData.movieData);
    }

    async getCachedMovie(movieId) {
        try {
            return await this.dataLayer.movies.getCachedMovie(movieId);
        } catch (error) {
            return null;
        }
    }

    async searchUserMovies(query) {
        const response = await this.makeRequest(`/movies/search?q=${encodeURIComponent(query)}`);
        return response.movies || [];
    }

    async getMoviesByGenre(genre) {
        const response = await this.makeRequest(`/movies/genre/${encodeURIComponent(genre)}`);
        return response.movies || [];
    }

    async getMoviesByYear(year) {
        const response = await this.makeRequest(`/movies/year/${year}`);
        return response.movies || [];
    }

    async getMoviesByRating(minRating) {
        const response = await this.makeRequest(`/movies/rating/${minRating}`);
        return response.movies || [];
    }

    async getRecentlyAdded(limit = 10) {
        const response = await this.makeRequest(`/movies/recent?limit=${limit}`);
        return response.movies || [];
    }

    async getTopRated(limit = 10) {
        const response = await this.makeRequest(`/movies/top-rated?limit=${limit}`);
        return response.movies || [];
    }

    async getWatchingStats() {
        return await this.dataLayer.statistics.getSection('watching');
    }

    async getGenreStats() {
        return await this.dataLayer.statistics.getSection('genres');
    }

    async getYearStats() {
        return await this.dataLayer.statistics.getSection('years');
    }

    async getPlatformStats() {
        return await this.dataLayer.statistics.getSection('platforms');
    }

    async exportData(format = 'json') {
        const response = await this.makeRequest(`/export?format=${format}`);
        return response.data;
    }

    async importData(data) {
        const result = await this.makeRequest('/import', {
            method: 'POST',
            body: JSON.stringify({ data: data })
        });
        await this.invalidatePersistentCache();
        return result;
    }

    async backup() {
        const response = await this.makeRequest('/backup');
        return response.backup;
    }

    async restore(backupData) {
        const result = await this.makeRequest('/restore', {
            method: 'POST',
            body: JSON.stringify({ backup: backupData })
        });
        await this.invalidatePersistentCache();
        return result;
    }

    formatMovieForStorage(movie) {
        return {
            id: movie.id,
            title: movie.title,
            originalTitle: movie.originalTitle,
            year: movie.year,
            runtime: movie.runtime,
            rating: movie.rating,
            posterPath: movie.posterPath,
            backdropPath: movie.backdropPath,
            overview: movie.overview,
            genres: movie.genres,
            director: movie.director,
            cast: movie.cast,
            releaseDate: movie.releaseDate
        };
    }

    async bulkUpdateMovies(movies) {
        const data = { movies: movies };
        const result = await this.makeRequest('/movies/bulk', {
            method: 'POST',
            body: JSON.stringify(data)
        });
        await this.invalidatePersistentCache();
        return result;
    }

    async getDirectorsStats() {
        return await this.dataLayer.statistics.getSection('directors');
    }

    async getTopYearMovies() {
        return await this.dataLayer.statistics.getSection('top-year');
    }

    async getTopAllMovies() {
        return await this.dataLayer.statistics.getSection('top-all');
    }

    async deleteAllUserData() {
        const result = await this.makeRequest('/movies/clear', {
            method: 'DELETE'
        });
        await this.invalidatePersistentCache();
        return result;
    }

    async getRecommendations(limit = 20) {
        const response = await this.makeRequest(`/recommendations?limit=${limit}`);
        return response.recommendations || [];
    }


    async addToWatchlist(movieId) {
        const data = { movieId: parseInt(movieId) };
        const result = await this.makeRequest('/movies/watchlist', {
            method: 'POST',
            body: JSON.stringify(data)
        });
        await this.invalidatePersistentCache();
        return result;
    }

    async addToWatchedWithDetails(movieId, details) {
        try {
            // Get movie data if available
            let movieData = null;
            try {
                movieData = await this.getCachedMovie(movieId);
            } catch (error) {
                // Continue without cached data
            }

            // Prima aggiorna lo status del film come "watched" con data e luogo
            const statusResult = await this.updateMovieStatus(movieId, 'watched', details.watchDate, details.watchLocation, movieData);

            // Poi aggiungi il rating e il commento se forniti
            if (details.rating !== null && details.rating !== undefined) {
                const ratingResult = await this.addMovieRating(movieId, details.rating, details.comment, details.watchDate, details.watchLocation);
            }

            return { success: true };
        } catch (error) {
            console.error('Error in addToWatchedWithDetails:', error);
            console.error('Error details:', error.message);
            console.error('Error stack:', error.stack);
            throw error;
        }
    }

    /**
     * Invalidate data cache (call when data changes)
     */
    invalidateDataCache() {
        this.dataCache.clear();
    }

    /**
     * Invalidate specific cache entry
     */
    invalidateCacheEntry(key) {
        this.dataCache.delete(key);
    }

    async invalidatePersistentCache() {
        this.invalidateDataCache();
        if (this.dataLayer.clearCurrentUser) {
            await this.dataLayer.clearCurrentUser();
        }
    }

    // ===== FRIENDSHIPS METHODS =====

    async getFriends() {
        return this.dataLayer.friendships.getFriends();
    }

    async getPendingRequests() {
        return this.dataLayer.friendships.getPending();
    }

    async sendFriendRequest(addresseeEmail) {
        return this.dataLayer.friendships.send(addresseeEmail);
    }

    async respondToFriendRequest(friendshipId, action) {
        return this.dataLayer.friendships.respond(friendshipId, action);
    }

    async removeFriend(friendshipId) {
        return this.dataLayer.friendships.remove(friendshipId);
    }

    async checkFriendship(userId) {
        return this.dataLayer.friendships.check(userId);
    }

    async getFriendMovies(friendId) {
        return this.dataLayer.friendships.getFriendMovies(friendId);
    }

}
