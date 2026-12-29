import { setSanitizedHtml } from '../utils/safe-dom.js';
import { activateModalAccessibility, deactivateModalAccessibility } from '../utils/modal-accessibility.js';

export class DirectorCard {
    static render(director, index = 0) {
        const profileUrl = this.getThumbnailImage(director.profilePath) || this.getPlaceholderImage();
        const moviesCount = Number.isInteger(director.directedMovieCount)
            ? director.directedMovieCount
            : (director.directedMovies?.length || 0);
        const tvCount = Number.isInteger(director.directedTVCount)
            ? director.directedTVCount
            : (director.directedTV?.length || 0);
        const totalWorks = moviesCount + tvCount;
        const popularity = director.popularity ? parseFloat(director.popularity).toFixed(1) : 'N/A';

        return `
            <div class="director-card" data-director-id="${director.id}" style="animation-delay: ${Math.min(index, 8) * 0.05}s">
                <div class="director-photo">
                    <img src="${profileUrl}" alt="${director.name}" loading="lazy">
                </div>
                
                <div class="director-info">
                    <h3 class="director-name" title="${director.name}">${director.name}</h3>
                    
                    <div class="director-stats">
                        <div class="director-movies-count">
                            <i class="fas fa-film"></i>
                            <span>${totalWorks} ${window.i18n ? window.i18n.t('common.works') || 'works' : 'opere'}</span>
                        </div>
                    </div>
                    
                </div>
            </div>
        `;
    }

    static getPlaceholderImage() {
        return 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjMwMCIgdmlld0JveD0iMCAwIDIwMCAzMDAiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxyZWN0IHdpZHRoPSIyMDAiIGhlaWdodD0iMzAwIiBmaWxsPSIjMkQyRDNBIi8+Cjx0ZXh0IHg9IjEwMCIgeT0iMTUwIiBmaWxsPSIjOEI4QjhEIiBmb250LWZhbWlseT0iQXJpYWwsIHNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTYiIHRleHQtYW5jaG9yPSJtaWRkbGUiPk5vIFBob3RvPC90ZXh0Pgo8L3N2Zz4K';
    }

    static getThumbnailImage(imageUrl) {
        return String(imageUrl || '').replace(/\/t\/p\/(?:w\d+|original)\//, '/t/p/w185/');
    }

    static renderSkeleton(count = 20) {
        return Array.from({ length: count }, (_, index) => `
            <div class="director-card-skeleton" style="animation-delay: ${Math.min(index, 8) * 0.05}s">
                <div class="skeleton-director-photo skeleton"></div>
                <div class="director-info">
                    <div class="skeleton-director-name skeleton"></div>
                    <div class="skeleton-director-stats">
                        <div class="skeleton-stat skeleton"></div>
                        <div class="skeleton-stat skeleton"></div>
                    </div>
                    <div class="skeleton-director-department skeleton"></div>
                </div>
            </div>
        `).join('');
    }

    static addSkeletonStyles() {
        const style = document.createElement('style');
        style.textContent = `
            .director-card-skeleton {
                background: var(--glass-bg);
                backdrop-filter: var(--glass-blur);
                border: 1px solid var(--glass-border-light);
                border-radius: 16px;
                overflow: hidden;
                opacity: 0;
                transform: translateY(20px);
                animation: fadeInUp 0.6s ease forwards;
            }

            .skeleton-director-photo {
                height: 240px;
                background: var(--bg-dark-secondary);
            }

            .skeleton-director-name {
                height: 1.3rem;
                width: 80%;
                margin-bottom: 0.5rem;
                border-radius: 4px;
            }

            .skeleton-director-stats {
                display: flex;
                justify-content: space-between;
                margin-bottom: 0.8rem;
            }

            .skeleton-stat {
                height: 1rem;
                width: 40%;
                border-radius: 4px;
            }

            .skeleton-director-department {
                height: 1.5rem;
                width: 60%;
                border-radius: 12px;
            }

            .skeleton {
                background: linear-gradient(90deg, 
                    var(--bg-dark-secondary) 25%, 
                    var(--bg-dark-tertiary) 50%, 
                    var(--bg-dark-secondary) 75%);
                background-size: 200% 100%;
                animation: skeleton-loading 1.5s infinite;
            }

            @keyframes skeleton-loading {
                0% { background-position: 200% 0; }
                100% { background-position: -200% 0; }
            }
        `;
        document.head.appendChild(style);
    }

    static init() {
        this.addSkeletonStyles();
    }

    static showDirectorModal(directorDetails) {
        const modal = document.getElementById('director-modal');
        if (!modal) return;

        // Populate modal content
        document.getElementById('director-modal-name').textContent = directorDetails.name;
        document.getElementById('director-modal-photo').src = directorDetails.profilePath || this.getPlaceholderImage();
        document.getElementById('director-modal-photo').alt = directorDetails.name;
        document.getElementById('director-modal-movies-count').textContent = directorDetails.directedMovies?.length || 0;
        document.getElementById('director-modal-filmography-count').textContent = directorDetails.directedMovies?.length || 0;

        // Handle optional fields
        const birthdayEl = document.getElementById('director-modal-birthday');
        if (directorDetails.birthday) {
            birthdayEl.style.display = 'block';
            birthdayEl.querySelector('span').textContent = directorDetails.birthday;
        } else {
            birthdayEl.style.display = 'none';
        }

        const placeEl = document.getElementById('director-modal-place');
        if (directorDetails.placeOfBirth) {
            placeEl.style.display = 'block';
            placeEl.querySelector('span').textContent = directorDetails.placeOfBirth;
        } else {
            placeEl.style.display = 'none';
        }

        const bioEl = document.getElementById('director-modal-bio');
        if (directorDetails.biography) {
            bioEl.style.display = 'block';
            bioEl.querySelector('p').textContent = directorDetails.biography.substring(0, 300) + (directorDetails.biography.length > 300 ? '...' : '');
        } else {
            bioEl.style.display = 'none';
        }

        // Populate movies grid
        const moviesGrid = document.getElementById('director-modal-movies-grid');
        setSanitizedHtml(moviesGrid, this.renderDirectorMovies(directorDetails.directedMovies || []));

        // Show modal
        modal.classList.add('show');
        activateModalAccessibility(modal, '.modal-close');
        document.body.style.overflow = 'hidden';

        // Setup event listeners (only once)
        this.setupDirectorModalEventListeners();
    }

    static renderDirectorMovies(movies) {
        if (!movies || movies.length === 0) {
            return '<p class="no-movies">Nessun film trovato</p>';
        }

        return movies.slice(0, 20).map(movie => `
            <button class="director-movie-item" type="button" data-movie-id="${movie.id}">
                <div class="movie-poster-small">
                    <img src="${movie.posterPath || this.getPlaceholderImage()}"
                         alt="${movie.title}" loading="lazy">
                </div>
                <div class="movie-info-small">
                    <div class="movie-title-small">${movie.title}</div>
                    <div class="movie-year-small">${movie.year || 'N/A'}</div>
                </div>
            </button>
        `).join('');
    }

    static setupDirectorModalEventListeners() {
        const modal = document.getElementById('director-modal');
        if (!modal) return;

        // Use event delegation to avoid duplicate listeners
        const closeModal = () => {
            modal.classList.remove('show');
            deactivateModalAccessibility(modal);
            document.body.style.overflow = '';
        };

        // Remove existing listeners by using a unique identifier
        modal.removeEventListener('click', modal._directorModalClickHandler);
        document.removeEventListener('keydown', modal._directorModalEscHandler);

        // Create new handlers
        modal._directorModalClickHandler = (e) => {
            if (e.target === modal || e.target.closest('.modal-close') || e.target.closest('.modal-backdrop')) {
                closeModal();
            }
        };

        modal._directorModalEscHandler = (e) => {
            if (e.key === 'Escape' && modal.classList.contains('show')) {
                closeModal();
            }
        };

        // Add event listeners
        modal.addEventListener('click', modal._directorModalClickHandler);
        document.addEventListener('keydown', modal._directorModalEscHandler);

        // Movie click handlers using event delegation
        const moviesGrid = modal.querySelector('#director-modal-movies-grid');
        if (moviesGrid) {
            // Remove old handler if exists
            if (moviesGrid._directorMovieClickHandler) {
                moviesGrid.removeEventListener('click', moviesGrid._directorMovieClickHandler);
            }

            moviesGrid._directorMovieClickHandler = (e) => {
                const movieItem = e.target.closest('.director-movie-item');

                if (movieItem) {
                    const movieId = movieItem.getAttribute('data-movie-id');

                    if (movieId && window.movieTracker) {
                        // Create referer BEFORE closing modal
                        const referer = {
                            type: 'director',
                            shouldHide: true,
                            callback: () => {
                                const dirModal = document.getElementById('director-modal');
                                if (dirModal) {
                                    dirModal.classList.add('show');
                                    activateModalAccessibility(dirModal, '.modal-close');
                                    document.body.style.overflow = 'hidden';
                                }
                            }
                        };

                        // Close director modal
                        closeModal();

                        // Open movie detail with referer
                        window.movieTracker.showMovieDetail(movieId, referer);
                    }
                }
            };

            moviesGrid.addEventListener('click', moviesGrid._directorMovieClickHandler);
        } else {
            console.error('DirectorCard: moviesGrid not found!');
        }
    }
}
