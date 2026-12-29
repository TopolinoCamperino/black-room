import { API } from './api.js';
import { Database } from './database.js';
import { DirectorCard } from './components/directorCard.js';
import { authManager } from './utils/auth.js';
import { i18n } from './utils/i18n.js';
import { performanceManager } from './utils/performance.js';
import { PagedCollection } from './utils/pagedCollection.js';
import './config/supabase.js'; // Load Supabase configuration
import { applicationRuntimeMethods } from './features/application-runtime.js';

class MovieTracker {
    constructor() {
        this.api = new API();
        this.database = new Database();
        this.i18n = i18n;
        this.movieDetail = null;

        this.currentPage = 'home';
        this.currentMovies = [];
        this.coreEventListenersSetup = false;
        this.movieActionEventListenersSetup = false;
        this.currentHomeTab = 'recent';
        this.loadedHomeTabs = new Set();
        this.homeTabLoadPromises = new Map();
        this.homeTabTransitionId = 0;
        this.topRatedPager = new PagedCollection(48);

        // Event delegation cache
        this.eventDelegationHandlers = new Map();

        // Initialize components
        DirectorCard.init();

        // Modal management singleton
        this.modalManager = this.createModalManager();

        // API response cache
        this.apiCache = this.createApiCache();

        // ULTRA-OPTIMIZATION: Local button state cache
        this.buttonStateCache = new Map();
        this.pendingButtonUpdates = new Set();
        this.cineClubProposalsLoaded = false;
        this.isInitialized = false;
        this.coreMovieFeaturesPromise = null;
        this.friendsFeaturePromise = null;
        this.peopleFeaturePromise = null;
        this.feedbackFeaturePromise = null;

        // OPTIMIZATION: Movie details cache to avoid redundant API calls
        this.movieDetailsCache = new Map();
        this.movieDetailsCacheExpiry = 5 * 60 * 1000; // 5 minutes

        this.ready = this.init();
    }

    async init() {
        try {
            await this.i18n.init();
            const hasTranslations =
                this.i18n.translations &&
                Object.keys(this.i18n.translations.it || {}).length > 0;
            if (hasTranslations) {
                this.i18n.updatePageContent();
            }

            this.showLoading(true);

            // Initialize the lightweight persistent performance profile.
            try {
                await performanceManager.init();
                this.apiCache.maxSize = performanceManager.getSettings().cacheSize;
            } catch (error) {
                console.error('Performance management failed, continuing without:', error);
            }

            // Initialize authentication first (but don't let it break the app)
            try {
                await authManager.init();

                // Make authManager globally available for database.js
                window.authManager = authManager;

                window.performanceManager = performanceManager;

                // Setup auth state listener to handle database initialization
                authManager.addListener((event, user) => this.handleAuthChange(event, user));
            } catch (error) {
                console.error('Auth initialization failed, continuing without auth:', error);
                // Continue without auth features
            }

            await this.database.init();

            // authManager puo aver ripristinato la sessione prima che il listener
            // fosse registrato: allinea sempre il data layer all'utente corrente.
            if (authManager.user?.id) {
                this.database.setCurrentUser(authManager.user.id);
            }
            await window.authFeature?.synchronize();

            // Make database globally available
            window.database = this.database;

            if (authManager.user) {
                await this.ensureCoreMovieFeatures();
                this.setupEventListeners();
            }

            this.setupCacheCleanup();

            // Le Edge Function dei metadata richiedono un JWT valido. Quando
            // l'auth gate e visibile non carichiamo dati che l'utente non puo
            // ancora usare; handleAuthChange aggiornera la pagina dopo il login.
            if (authManager.user) {
                await this.loadHomePage();
            }

            this.isInitialized = true;
            this.showLoading(false);
        } catch (error) {
            console.error('Initialization error:', error);
            this.showLoading(false);
        }
    }

    // Lazy loading methods for components
    async getMovieDetail() {
        if (!this.movieDetail) {
            const { MovieDetailController } = await import(
                '../app/features/movies/mount-movie-detail.ts'
            );
            this.movieDetail = new MovieDetailController({
                loadCineClubStatuses: movieId => this.database.dataLayer.cineClub.getMovieStatuses(movieId),
                loadRecommendations: movieId => this.api.getMovieRecommendations(Number(movieId)),
                loadVideos: async (movieId) => {
                    const videos = await this.api.tmdbService.getMovieVideos(Number(movieId));
                    return Array.isArray(videos) ? videos : [];
                }
            });
            this.movieDetail.init();
        }
        return this.movieDetail;
    }

    async handleAuthChange(event, user) {
        try {
            if (event === 'login') {
                this.cineClubProposalsLoaded = false;
                await this.ensureCoreMovieFeatures();
                this.setupEventListeners();
                // User logged in - set user in database
                if (this.database && this.database.setCurrentUser) {
                    this.database.setCurrentUser(user.id);
                }
                // Durante il ripristino iniziale la Home viene caricata una volta
                // dal bootstrap. I login successivi aggiornano la vista una sola volta.
                if (this.isInitialized) await this.refreshCurrentPage();

            } else if (event === 'logout') {
                this.movieDetail?.hide();
                this.cineClubProposalsLoaded = false;
                // User logged out - clear user from database
                if (this.database && this.database.setCurrentUser) {
                    this.database.setCurrentUser(null);
                }
                window.cineclubFeature?.reset();
                window.personalMovieListsFeature?.reset();
                window.friendsFeature?.reset();
            }
        } catch (error) {
            console.error('Auth change handling failed:', error);
            // Don't break the app
        }
    }

    setupEventListeners() {
        if (this.coreEventListenersSetup) return;
        this.coreEventListenersSetup = true;

        // Setup home tabs functionality
        this.setupHomeTabs();

        // Mantiene al massimo 48 card Top Rated nel DOM in ogni momento.
        this.setupTopRatedPagination();

        window.addEventListener('resize', () => this.handleResize());

        // Search results and the Vue movie-detail modal communicate with the
        // legacy coordinator through window events. Register that bridge as
        // part of core startup instead of waiting for a movie grid to render.
        this.ensureMovieActionEventListeners();
    }

    async ensureCoreMovieFeatures() {
        if (!this.coreMovieFeaturesPromise) {
            this.coreMovieFeaturesPromise = Promise.all([
                import('./features/home.js'),
                import('./features/movie-actions.js')
            ]).then(([home, movieActions]) => {
                Object.assign(
                    MovieTracker.prototype,
                    home.homeFeatureMethods,
                    movieActions.movieActionFeatureMethods
                );
            }).catch(error => {
                this.coreMovieFeaturesPromise = null;
                throw error;
            });
        }
        return this.coreMovieFeaturesPromise;
    }

    async loadFriendlistPage(...args) {
        if (!this.friendsFeaturePromise) {
            this.friendsFeaturePromise = import('./features/friends.js').then(module => {
                Object.assign(MovieTracker.prototype, module.friendsFeatureMethods);
                this.initGlobalTooltip();
                return module.friendsFeatureMethods;
            }).catch(error => {
                this.friendsFeaturePromise = null;
                throw error;
            });
        }
        const methods = await this.friendsFeaturePromise;
        return methods.loadFriendlistPage.apply(this, args);
    }

    async loadPeopleFeature() {
        if (!this.peopleFeaturePromise) {
            this.peopleFeaturePromise = import('./features/people.js').then(module => {
                Object.assign(MovieTracker.prototype, module.peopleFeatureMethods);
                this.setupGlobalEventDelegation();
                return module.peopleFeatureMethods;
            }).catch(error => {
                this.peopleFeaturePromise = null;
                throw error;
            });
        }
        return this.peopleFeaturePromise;
    }

    async showPersonDetail(...args) {
        const methods = await this.loadPeopleFeature();
        return methods.showPersonDetail.apply(this, args);
    }

    async showDirectorFilmography(...args) {
        const methods = await this.loadPeopleFeature();
        return methods.showDirectorFilmography.apply(this, args);
    }

    async reloadMovieContent(...args) {
        const methods = await this.loadPeopleFeature();
        return methods.reloadMovieContent.apply(this, args);
    }

    async showBugReportModal(...args) {
        if (!this.feedbackFeaturePromise) {
            this.feedbackFeaturePromise = import('./features/feedback.js').then(module => {
                Object.assign(MovieTracker.prototype, module.feedbackFeatureMethods);
                this.setupBugReport();
                return module.feedbackFeatureMethods;
            }).catch(error => {
                this.feedbackFeaturePromise = null;
                throw error;
            });
        }
        const methods = await this.feedbackFeaturePromise;
        return methods.showBugReportModal.apply(this, args);
    }

    async navigateToPage(page) {
        if (window.shellFeature) {
            return window.shellFeature.navigate(page);
        }
        this.currentPage = page;
        return this.loadPageContent(page);
    }

    async loadPageContent(page) {
        this.showLoading(true);

        try {
            await this.ensureCoreMovieFeatures();
            switch (page) {
                case 'home':
                    await this.loadHomePage();
                    break;
                case 'watchlist':
                    await this.loadWatchlistPage();
                    break;
                case 'watched':
                    await this.loadWatchedPage();
                    break;
                case 'stats':
                    await this.loadStatsPage();
                    break;
                case 'friendlist':
                    await this.loadFriendlistPage();
                    break;
                case 'profile':
                    await window.authFeature?.loadProfile();
                    break;
            }
        } catch (error) {
            console.error(`Error loading ${page} page:`, error);
        }

        this.showLoading(false);
    }

    async loadWatchlistPage() {
        const cineClub = window.cineclubFeature
            || await window.appFeatureLoader?.cineClub();
        await cineClub?.initialize();
        const personalLists = window.personalMovieListsFeature
            || await window.appFeatureLoader?.personalMovieLists();
        if (!personalLists) {
            console.warn('Feature Vue Da Vedere non ancora montata');
            return;
        }
        await this.loadMyProposals(true);
        await personalLists.load('watchlist');
    }

    async loadWatchedPage() {
        const cineClub = window.cineclubFeature
            || await window.appFeatureLoader?.cineClub();
        await cineClub?.initialize();
        const personalLists = window.personalMovieListsFeature
            || await window.appFeatureLoader?.personalMovieLists();
        if (!personalLists) {
            console.warn('Feature Vue Film Visti non ancora montata');
            return;
        }
        await personalLists.load('watched');
    }

    async loadStatsPage() {
        const statistics = window.statisticsFeature
            || await window.appFeatureLoader?.statistics();
        if (!statistics) {
            console.warn('Feature Vue Statistiche non ancora montata');
            return;
        }
        await statistics.load();
    }

    async refreshCurrentPage() {
        this.showLoading(true);

        try {
            switch (this.currentPage) {
                case 'home':
                    await this.loadHomePage();
                    break;
                case 'watchlist':
                    await this.loadWatchlistPage();
                    break;
                case 'watched':
                    await this.loadWatchedPage();
                    break;
                case 'stats':
                    await this.loadStatsPage();
                    break;
                case 'friendlist':
                    await this.loadFriendlistPage();
                    break;
            }
        } catch (error) {
            console.error(`Error refreshing ${this.currentPage} page:`, error);
        }

        this.showLoading(false);
    }

    async updateAllCounters() {
        await window.personalMovieListsFeature?.refresh();
        await window.shellFeature?.refreshCounts();
    }


}

Object.assign(
    MovieTracker.prototype,
    applicationRuntimeMethods
);

document.addEventListener('DOMContentLoaded', () => {
    const tracker = new MovieTracker();
    window.movieTracker = tracker;
    window.movieTrackerReady = tracker.ready.then(() => tracker);
});
