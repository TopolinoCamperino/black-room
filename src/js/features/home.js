import { DirectorCard } from '../components/directorCard.js';
import { setSanitizedHtml } from '../utils/safe-dom.js';
import { renderHomeSpotlight } from '../../app/features/home/render-home-spotlight.ts';
import { appDataLayer } from '../../app/data/app-data-layer.ts';

let homeWatchlistRequestId = 0;

function currentHomeSession() {
    const manager = window.authManager;
    if (!manager?.isUserAuthenticated?.()) return null;
    const userId = manager.user?.id ?? appDataLayer.users.current();
    return userId ? { userId, user: manager.user } : null;
}

function isCurrentHomeSession(session) {
    const current = currentHomeSession();
    return Boolean(current && current.userId === session.userId && current.user === session.user);
}

function toSpotlightMovie(movie) {
    return {
        ...movie,
        id: Number(movie.id ?? movie.movieId),
        title: typeof movie.title === 'string' ? movie.title : 'Film sconosciuto',
        posterPath: typeof movie.posterPath === 'string' ? movie.posterPath : null,
        backdropPath: typeof movie.backdropPath === 'string' ? movie.backdropPath : null,
        releaseDate: typeof movie.releaseDate === 'string' ? movie.releaseDate : null,
        year: typeof movie.year === 'string' || typeof movie.year === 'number' ? movie.year : null,
        rating: typeof movie.rating === 'string' || typeof movie.rating === 'number' ? movie.rating : null,
        runtime: typeof movie.runtime === 'number' ? movie.runtime : null
    };
}

export const homeFeatureMethods = {
setupHomeTabs() {
        const homeTabs = document.querySelectorAll('.home-tab');

        homeTabs.forEach(tab => {
            tab.addEventListener('click', (e) => {
                e.preventDefault();
                const tabName = tab.getAttribute('data-tab');
                this.switchHomeTab(tabName);
            });
        });
    },

async switchHomeTab(tabName) {
        const tabButton = document.querySelector(`[data-tab="${tabName}"]`);
        const newTab = document.getElementById(`${tabName}-tab`);
        if (!tabButton || !newTab) return;
        if (this.currentHomeTab === tabName && newTab.classList.contains('active')) return;

        const transitionId = (this.homeTabTransitionId || 0) + 1;
        this.homeTabTransitionId = transitionId;
        this.currentHomeTab = tabName;

        // Update active tab button
        document.querySelectorAll('.home-tab').forEach(tab => {
            tab.classList.remove('active');
        });
        tabButton.classList.add('active');

        // Fade out current content
        const currentTab = document.querySelector('.home-tab-content.active');
        if (currentTab) {
            currentTab.style.opacity = '0';
            currentTab.style.transform = 'translateY(10px)';
        }

        await new Promise(resolve => setTimeout(resolve, 150));
        if (transitionId !== this.homeTabTransitionId) return;

        // Update active tab content
        document.querySelectorAll('.home-tab-content').forEach(content => {
            content.classList.remove('active');
        });
        newTab.classList.add('active');

        const movieGrid = newTab.querySelector('.movie-grid');
        const hasLoadedContent = this.loadedHomeTabs?.has(tabName) === true;

        // Non sostituire mai una collezione Vue gia montata con innerHTML: al
        // ritorno sulla tab conserviamo le card e lo stato di paginazione.
        if (movieGrid && !hasLoadedContent && movieGrid.childElementCount === 0) {
            movieGrid.style.opacity = '0.5';
            movieGrid.setAttribute('aria-busy', 'true');
            setSanitizedHtml(movieGrid, '<div class="tab-loading">Caricamento...</div>');
        }

        try {
            await this.ensureHomeTabContent(tabName);

            if (movieGrid) {
                movieGrid.style.opacity = '1';
                movieGrid.removeAttribute('aria-busy');
            }
            if (transitionId !== this.homeTabTransitionId) return;

            newTab.style.opacity = '1';
            newTab.style.transform = 'translateY(0)';
        } catch (error) {
            console.error(`Error loading ${tabName} tab:`, error);
            if (movieGrid) {
                movieGrid.style.opacity = '1';
                movieGrid.removeAttribute('aria-busy');
                if (!hasLoadedContent) {
                    setSanitizedHtml(movieGrid, '<div class="error-state">Errore nel caricamento</div>');
                }
            }
        }
    },

async ensureHomeTabContent(tabName) {
        this.loadedHomeTabs ||= new Set();
        this.homeTabLoadPromises ||= new Map();

        if (this.loadedHomeTabs.has(tabName)) return;

        const pendingLoad = this.homeTabLoadPromises.get(tabName);
        if (pendingLoad) return pendingLoad;

        const loadPromise = this.loadHomeTabContent(tabName)
            .then(() => {
                this.loadedHomeTabs.add(tabName);
            })
            .finally(() => {
                this.homeTabLoadPromises.delete(tabName);
            });

        this.homeTabLoadPromises.set(tabName, loadPromise);
        return loadPromise;
    },

async loadHomeTabContent(tabName) {
        switch (tabName) {
            case 'recent':
                const moviesSort = document.getElementById('movies-sort')?.value || 'popularity.desc';
                const recentMovies = await this.api.getRecentPopularMovies(moviesSort);
                this.renderMovieGrid('recent-movies', recentMovies);
                break;

            case 'cult':
                const cultMovies = await this.api.getCultMovies();
                this.renderMovieGrid('cult-movies', cultMovies);
                break;

            case 'top-rated':
                const topRatedMovies = await this.api.getTopRatedMovies();
                console.log('🎬 Top Rated Movies loaded:', topRatedMovies.length);
                this.setTopRatedMovies(topRatedMovies);
                break;

            case 'top-directors':
                await this.loadTopDirectors();
                // Initialize directors filters after loading
                if (window.i18n) {
                    window.i18n.updateDirectorsFilters();
                }
                break;
        }
    },

async loadTopDirectors() {
        try {
            const container = document.getElementById('top-directors');

            // Show skeleton loading immediately
            setSanitizedHtml(container, DirectorCard.renderSkeleton(20));

            // Load all directors from JSON database
            const directors = await this.api.getTopDirectors();

            if (!directors || directors.length === 0) {
                setSanitizedHtml(container, this.getEmptyDirectorsState());
                return;
            }

            console.log(`Loaded ${directors.length} directors from database`);

            // Store directors for filtering
            this.allDirectors = directors;

            // Render directors with current filters
            this.renderDirectorsWithFilters();

            // Setup filter listeners
            this.setupDirectorsFilters();

            // Initialize filters with current language
            if (window.i18n) {
                window.i18n.updateDirectorsFilters();
            }

        } catch (error) {
            console.error('Error loading top directors:', error);
            const container = document.getElementById('top-directors');
            container.innerHTML = '<div class="error-state">Errore nel caricamento dei registi</div>';
        }
    },

setupDirectorCardListeners(container) {
        if (!container || container._directorCardClickHandler) return;

        container._directorCardClickHandler = (event) => {
            const card = event.target.closest('.director-card');
            if (!card || !container.contains(card)) return;
            const directorId = card.getAttribute('data-director-id');
            if (directorId) this.showPersonDetail(directorId);
        };
        container.addEventListener('click', container._directorCardClickHandler);
    },

getEmptyDirectorsState() {
        return `
            <div class="empty-state">
                <i class="fas fa-video"></i>
                <h3>${window.i18n.t('common.noDirectorsFound') || 'Nessun regista trovato'}</h3>
                <p>${window.i18n.t('common.tryAgainLater') || 'Riprova più tardi'}</p>
            </div>
        `;
    },

setupDirectorsFilters() {
        const sortSelect = document.getElementById('directors-sort');
        const eraSelect = document.getElementById('directors-era');
        const resetBtn = document.getElementById('directors-reset-filters');

        if (sortSelect && !sortSelect._directorsFilterHandler) {
            sortSelect._directorsFilterHandler = () => {
                this.renderDirectorsWithFilters();
            };
            sortSelect.addEventListener('change', sortSelect._directorsFilterHandler);
        }

        if (eraSelect && !eraSelect._directorsFilterHandler) {
            eraSelect._directorsFilterHandler = () => {
                this.renderDirectorsWithFilters();
            };
            eraSelect.addEventListener('change', eraSelect._directorsFilterHandler);
        }

        if (resetBtn && !resetBtn._directorsFilterHandler) {
            resetBtn._directorsFilterHandler = () => {
                this.resetDirectorsFilters();
            };
            resetBtn.addEventListener('click', resetBtn._directorsFilterHandler);
        }
    },

resetDirectorsFilters() {
        const sortSelect = document.getElementById('directors-sort');
        const eraSelect = document.getElementById('directors-era');

        if (sortSelect) {
            sortSelect.value = 'alphabetical';
        }

        if (eraSelect) {
            eraSelect.value = 'all';
        }

        // Re-render with default filters
        this.renderDirectorsWithFilters();

        // Show feedback
        const message = window.i18n ? window.i18n.t('home.sections.topDirectors.filters.resetSuccess') : 'Filtri resettati';
        this.showNotification(message, 'success');
    },

renderDirectorsWithFilters() {
        if (!this.allDirectors) return;

        const sortSelect = document.getElementById('directors-sort');
        const eraSelect = document.getElementById('directors-era');

        let filteredDirectors = [...this.allDirectors];

        // Apply era filter
        if (eraSelect && eraSelect.value !== 'all') {
            filteredDirectors = this.filterDirectorsByEra(filteredDirectors, eraSelect.value);
        }

        // Apply sort filter
        if (sortSelect) {
            filteredDirectors = this.sortDirectors(filteredDirectors, sortSelect.value);
        }

        // Render filtered directors
        const container = document.getElementById('top-directors');
        if (filteredDirectors.length === 0) {
            setSanitizedHtml(container, this.getEmptyDirectorsState());
        } else {
            setSanitizedHtml(container, filteredDirectors.map((director, index) =>
                DirectorCard.render(director, index)
            ).join(''));

            // Re-setup click listeners
            this.setupDirectorCardListeners(container);
        }

        console.log(`Rendered ${filteredDirectors.length} directors with filters`);
    },

filterDirectorsByEra(directors, era) {
        const currentYear = new Date().getFullYear();

        return directors.filter(director => {
            const birthYear = director.birthday ? new Date(director.birthday).getFullYear() : null;
            const deathYear = director.deathday ? new Date(director.deathday).getFullYear() : null;
            const activeYear = deathYear || currentYear;

            switch (era) {
                case 'silent':
                    return birthYear >= 1890 && birthYear <= 1930;
                case 'golden':
                    return birthYear >= 1900 && birthYear <= 1960;
                case 'new-wave':
                    return birthYear >= 1920 && birthYear <= 1980;
                case 'modern':
                    return birthYear >= 1940 && birthYear <= 2000;
                case 'contemporary':
                    return birthYear >= 1960 && birthYear <= currentYear;
                default:
                    return true;
            }
        });
    },

sortDirectors(directors, sortBy) {
        const sorted = [...directors];

        switch (sortBy) {
            case 'alphabetical':
                return sorted.sort((a, b) => a.name.localeCompare(b.name));
            case 'recent':
                return sorted.sort((a, b) => {
                    const aYear = a.birthday ? new Date(a.birthday).getFullYear() : 0;
                    const bYear = b.birthday ? new Date(b.birthday).getFullYear() : 0;
                    return bYear - aYear; // Most recent first
                });
            case 'classic':
                return sorted.sort((a, b) => {
                    const aYear = a.birthday ? new Date(a.birthday).getFullYear() : 9999;
                    const bYear = b.birthday ? new Date(b.birthday).getFullYear() : 9999;
                    return aYear - bYear; // Oldest first
                });
            case 'popularity':
                return sorted.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
            default:
                return sorted.sort((a, b) => a.name.localeCompare(b.name));
        }
    },

setupSortListeners() {
        const moviesSort = document.getElementById('movies-sort');
        const topRatedSort = document.getElementById('top-rated-sort');

        if (moviesSort && !moviesSort.hasAttribute('data-listener-added')) {
            moviesSort.addEventListener('change', async () => {
                // Only reload if we're on the recent movies tab
                if (this.currentHomeTab === 'recent') {
                    this.showLoading(true);
                    try {
                        const movies = await this.api.getRecentPopularMovies(moviesSort.value);
                        this.renderMovieGrid('recent-movies', movies);
                    } catch (error) {
                        console.error('Error sorting movies:', error);
                    }
                    this.showLoading(false);
                }
            });
            moviesSort.setAttribute('data-listener-added', 'true');
        }

        if (topRatedSort && !topRatedSort.hasAttribute('data-listener-added')) {
            topRatedSort.addEventListener('change', async () => {
                // Only reload if we're on the top-rated tab
                if (this.currentHomeTab === 'top-rated') {
                    this.showLoading(true);
                    try {
                        const movies = await this.api.getTopRatedMovies(topRatedSort.value);
                        this.setTopRatedMovies(movies);
                    } catch (error) {
                        console.error('Error sorting top-rated movies:', error);
                    }
                    this.showLoading(false);
                }
            });
            topRatedSort.setAttribute('data-listener-added', 'true');
        }
    },

setupTopRatedPagination() {
        const previousButton = document.getElementById('top-rated-prev');
        const nextButton = document.getElementById('top-rated-next');
        if (!previousButton || !nextButton || previousButton.dataset.listenerAdded) return;

        previousButton.addEventListener('click', () => {
            if (!this.topRatedPager.state.hasPrevious) return;
            this.topRatedPager.previous();
            this.renderTopRatedPage({ scrollToTop: true });
        });

        nextButton.addEventListener('click', () => {
            if (!this.topRatedPager.state.hasNext) return;
            this.topRatedPager.next();
            this.renderTopRatedPage({ scrollToTop: true });
        });

        previousButton.dataset.listenerAdded = 'true';
        nextButton.dataset.listenerAdded = 'true';
        this.updateTopRatedPagination();
    },

setTopRatedMovies(movies) {
        this.topRatedPager.setItems(movies);
        this.renderTopRatedPage();
    },

renderTopRatedPage({ scrollToTop = false } = {}) {
        this.renderMovieGrid('top-rated-movies', this.topRatedPager.pageItems, true);
        this.updateTopRatedPagination();

        if (scrollToTop) {
            const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            requestAnimationFrame(() => {
                document.querySelector('#top-rated-tab .section-header')?.scrollIntoView({
                    behavior: reduceMotion ? 'auto' : 'smooth',
                    block: 'start'
                });
            });
        }
    },

updateTopRatedPagination() {
        const pagination = document.getElementById('top-rated-pagination');
        const previousButton = document.getElementById('top-rated-prev');
        const nextButton = document.getElementById('top-rated-next');
        const status = document.getElementById('top-rated-page-status');
        if (!pagination || !previousButton || !nextButton || !status) return;

        const state = this.topRatedPager.state;
        pagination.hidden = state.totalItems === 0 || state.totalPages <= 1;
        previousButton.disabled = !state.hasPrevious;
        nextButton.disabled = !state.hasNext;

        const translator = window.i18n || this.i18n;
        status.textContent = translator.t('home.pagination.status', {
            page: state.page,
            total: state.totalPages
        });
    },

async loadHomeWatchlistSpotlight() {
        const requestId = ++homeWatchlistRequestId;
        const session = currentHomeSession();
        if (!session) {
            renderHomeSpotlight([], {
                onOpenMovie: () => {}, onMarkWatched: () => {}
            });
            return;
        }
        try {
            const movies = await appDataLayer.movies.list('watchlist');
            if (requestId !== homeWatchlistRequestId || !isCurrentHomeSession(session)) return;
            renderHomeSpotlight(movies.map(toSpotlightMovie), {
            onOpenMovie: movieId => this.showMovieDetail(movieId),
                onMarkWatched: movie => this.handleWatchedActionForMovie(movie),
                localizeMovies: (items, language) => appDataLayer.movies.localizeMetadata(items, language)
            });
        } catch (error) {
            if (requestId === homeWatchlistRequestId && isCurrentHomeSession(session)) {
                console.error('Error loading home watchlist spotlight:', error);
                renderHomeSpotlight([], {
                    onOpenMovie: () => {}, onMarkWatched: () => {}
                });
            }
        }
    },

async loadHomePage() {
        try {
            void this.loadHomeWatchlistSpotlight();
            // Load content for the current active tab
            await this.loadHomeTabContent(this.currentHomeTab);
            this.loadedHomeTabs ||= new Set();
            this.loadedHomeTabs.add(this.currentHomeTab);

            // Setup sort listeners if not already set
            this.setupSortListeners();

            // Initialize directors filters if they exist
            if (window.i18n) {
                window.i18n.updateDirectorsFilters();
            }
        } catch (error) {
            console.error('Error loading home page:', error);
        }
    }
};
