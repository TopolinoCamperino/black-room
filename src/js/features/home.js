import { DirectorCard } from '../components/directorCard.js';
import { setSanitizedHtml } from '../utils/safe-dom.js';
import { renderHomeSpotlight } from '../../app/features/home/render-home-spotlight.ts';
import { homeFilterDefaults, mountHomeFilters } from '../../app/features/home/mount-home-filters.ts';
import { appDataLayer } from '../../app/data/app-data-layer.ts';

let homeWatchlistRequestId = 0;
const homeCineClubRequests = new WeakMap();

export async function refreshHomeCineClubStatuses(container, tmdbId) {
    if (!container) return;
    const cards = [...container.querySelectorAll('.movie-card[data-movie-id]:not([data-media-type="tv"])')]
        .filter(card => tmdbId == null || Number(card.dataset.movieId) === tmdbId);
    const request = {};
    for (const card of cards) homeCineClubRequests.set(card, request);

    const session = currentHomeSession();
    if (!session) {
        for (const card of cards) card.removeAttribute('data-cineclub-listed');
        return;
    }
    const ids = [...new Set(cards.map(card => Number(card.dataset.movieId)))]
        .filter(id => Number.isSafeInteger(id) && id > 0);
    if (!ids.length) return;

    try {
        const listed = await appDataLayer.cineClub.getListedMovieIds(ids);
        if (!isCurrentHomeSession(session)) return;
        for (const card of cards) {
            if (homeCineClubRequests.get(card) === request) {
                card.toggleAttribute('data-cineclub-listed', listed.has(Number(card.dataset.movieId)));
            }
        }
    } catch (error) {
        if (isCurrentHomeSession(session)) console.warn('CineClub status unavailable:', error);
    }
}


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
        this.setupHomeFilters();
        document.addEventListener('cineclubFilmChanged', event => {
            const tmdbId = Number(event.detail?.tmdbId);
            if (tmdbId > 0) void refreshHomeCineClubStatuses(document.getElementById('home-page'), tmdbId);
        });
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
            setSanitizedHtml(movieGrid, `<div class="tab-loading">${window.i18n.t('common.loading')}</div>`);
        }

        try {
            await this.ensureHomeTabContent(tabName);
            if (hasLoadedContent) void refreshHomeCineClubStatuses(movieGrid);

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
                    setSanitizedHtml(movieGrid, `<div class="error-state">${window.i18n.t('common.error')}</div>`);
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
                const moviesSort = this.homeFilters?.movies ?? homeFilterDefaults.movies;
                const recentMovies = await this.api.getRecentPopularMovies(moviesSort);
                this.renderMovieGrid('recent-movies', recentMovies);
                break;

            case 'cult':
                const cultMovies = await this.api.getCultMovies();
                this.renderMovieGrid('cult-movies', cultMovies);
                break;

            case 'trending':
                await this.renderMovieGrid('trending-movies', await this.api.getWeeklyTrendingMovies());
                break;

            case 'upcoming':
                await this.renderMovieGrid('upcoming-movies', await this.api.getUpcomingMovies());
                break;

            case 'top-directors':
                await this.loadTopDirectors();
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

        } catch (error) {
            console.error('Error loading top directors:', error);
            const container = document.getElementById('top-directors');
            container.innerHTML = `<div class="error-state">${window.i18n.t('common.error')}</div>`;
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

setupHomeFilters() {
        if (this.homeFilters) return;
        this.homeFilters = mountHomeFilters(
            value => void this.applyRecentMoviesSort(value),
            () => this.renderDirectorsWithFilters()
        );
        document.getElementById('directors-reset-filters')?.addEventListener('click', () => this.resetDirectorsFilters());
    },

resetDirectorsFilters() {
        if (this.homeFilters) {
            this.homeFilters.directors = homeFilterDefaults.directors;
            this.homeFilters.era = homeFilterDefaults.era;
        }
        this.renderDirectorsWithFilters();

        // Show feedback
        const message = window.i18n ? window.i18n.t('home.sections.topDirectors.filters.resetSuccess') : 'Filtri resettati';
        this.showNotification(message, 'success');
    },

renderDirectorsWithFilters() {
        if (!this.allDirectors) return;

        const { directors: sort, era } = this.homeFilters ?? homeFilterDefaults;
        const filtered = era === 'all' ? this.allDirectors : this.filterDirectorsByEra(this.allDirectors, era);
        const filteredDirectors = this.sortDirectors(filtered, sort);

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

async applyRecentMoviesSort(sort) {
        if (this.currentHomeTab !== 'recent') return;
        const request = (this.recentMoviesSortRequest ?? 0) + 1;
        this.recentMoviesSortRequest = request;
        this.showLoading(true);
        try {
            const movies = await this.api.getRecentPopularMovies(sort);
            if (request === this.recentMoviesSortRequest) {
                await this.renderMovieGrid('recent-movies', movies);
            }
        } catch (error) {
            console.error('Error sorting movies:', error);
        } finally {
            if (request === this.recentMoviesSortRequest) this.showLoading(false);
        }
    },

async loadHomeWatchlistSpotlight() {
        const requestId = ++homeWatchlistRequestId;
        const session = currentHomeSession();
        if (!session) {
            renderHomeSpotlight([], {
                onOpenMovie: () => {}
            });
            return;
        }
        try {
            const movies = await appDataLayer.movies.list('watchlist');
            if (requestId !== homeWatchlistRequestId || !isCurrentHomeSession(session)) return;
            renderHomeSpotlight(movies.map(toSpotlightMovie), {
                onOpenMovie: movieId => this.showMovieDetail(movieId),
                localizeMovies: (items, language) => appDataLayer.movies.localizeMetadata(items, language)
            });
        } catch (error) {
            if (requestId === homeWatchlistRequestId && isCurrentHomeSession(session)) {
                console.error('Error loading home watchlist spotlight:', error);
                renderHomeSpotlight([], {
                    onOpenMovie: () => {}
                });
            }
        }
    },

async loadHomePage() {
        try {
            void this.loadHomeWatchlistSpotlight();
            this.setupHomeFilters();
            // Load content for the current active tab
            await this.loadHomeTabContent(this.currentHomeTab);
            this.loadedHomeTabs ||= new Set();
            this.loadedHomeTabs.add(this.currentHomeTab);

        } catch (error) {
            console.error('Error loading home page:', error);
        }
    }
};
