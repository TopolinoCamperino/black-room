import { appDataLayer } from '../../app/data/app-data-layer.ts';
import { clearMovieCards, renderMovieCards } from '../../app/features/movies/render-movie-cards.ts';
import { refreshHomeCineClubStatuses } from './home.js';
import { setSanitizedHtml } from '../utils/safe-dom.js';
import { activateModalAccessibility, deactivateModalAccessibility } from '../utils/modal-accessibility.js';
import { cineClubMovieSelectionMethods } from './cineclub-movie-selection.js';
import { randomMovieFeatureMethods } from './random-movie.js';

function translated(key, fallback, params) {
    const value = window.i18n?.t?.(key, params);
    return value && value !== key ? value : fallback;
}

export const movieActionFeatureMethods = {
    ...cineClubMovieSelectionMethods,
    ...randomMovieFeatureMethods,
    async ensureCineClubMembership() {
        const feature = window.cineclubFeature
            || window.cineclubMembership
            || await window.appFeatureLoader?.cineClub();
        if (typeof feature?.initialize === 'function') await feature.initialize();
        return feature;
    },

    getCineClubContext() {
        const membership = window.cineclubMembership;
        const clubId = membership?.activeClub?.id || null;
        const dataSource = membership?.dataSource || null;
        return clubId && dataSource ? { clubId, dataSource } : null;
    },

    isSameCineClubContext(context) {
        const current = this.getCineClubContext();
        return !!context && current?.clubId === context.clubId && current.dataSource === context.dataSource;
    },

    isValidCineClubAction(context) {
        return !!context && (typeof context.isValid === 'function' ? context.isValid() : this.isSameCineClubContext(context));
    },

async renderMovieGrid(containerId, movies, showRating = false) {
        const container = document.getElementById(containerId);
        const isHomeGrid = Boolean(container?.closest('#home-page'));

        if (!movies || movies.length === 0) {
            clearMovieCards(container);
            container.innerHTML = this.getEmptyState();
            return;
        }

        // OPTIMIZATION: Show loading state immediately
        clearMovieCards(container);
        container.innerHTML = `<div class="loading">${this.i18n.t('common.loading')}</div>`;

        if (isHomeGrid) {
            try {
                await this.ensureCineClubMembership();
            } catch (error) {
                console.warn('CineClub quick action unavailable:', error);
            }
        }

        // Resolve only after the scheduled DOM render has completed, so callers
        // cannot mark a tab as loaded while its previous content is still visible.
        await new Promise((resolve, reject) => requestAnimationFrame(() => {
            try {
                renderMovieCards(container, movies, {
                    viewMode: 'grid',
                    showRemoveButton: false,
                    currentListType: null,
                    showCineClubProposalButton: isHomeGrid,
                    showRating
                });

                this.setupMovieCardListeners(container);

                if (isHomeGrid) {
                    void this.updateHomeMovieButtonStates(container, movies);
                    void refreshHomeCineClubStatuses(container);
                }

                if (window.i18n) {
                    window.i18n.updateMovieCardButtons();
                    window.i18n.updateButtons();
                }
                resolve();
            } catch (error) {
                reject(error);
            }
        }));
    },

async updateHomeMovieButtonStates(container, movies) {
        try {
            // Controlla se l'utente è autenticato prima di fare richieste API
            if (!window.authManager || !window.authManager.isUserAuthenticated()) {
                return;
            }

            const missingIds = [];
            movies.forEach((movie) => {
                const movieId = Number(movie.id);
                const movieCard = container.querySelector(`[data-movie-id="${movie.id}"]:not([data-media-type="tv"])`);
                if (this.buttonStateCache.has(movieId)) {
                    if (movieCard) {
                        this.updateMovieCardButtonState(movieCard, this.buttonStateCache.get(movieId));
                    }
                } else {
                    missingIds.push(movieId);
                }
            });

            if (missingIds.length === 0) return;

            const movieStatuses = await this.database.getMovieStatuses(missingIds);
            movieStatuses.forEach((status, movieId) => {
                this.buttonStateCache.set(movieId, status);
            });

            requestAnimationFrame(() => {
                movies.forEach(movie => {
                    const movieCard = container.querySelector(`[data-movie-id="${movie.id}"]:not([data-media-type="tv"])`);
                    const movieId = Number(movie.id);
                    if (movieCard && this.buttonStateCache.has(movieId)) {
                        this.updateMovieCardButtonState(movieCard, this.buttonStateCache.get(movieId));
                    }
                });
            });
        } catch (error) {
            console.error('Error updating home movie button states:', error);
        }
    },

updateButtonsImmediately(container, movies) {
        // Provide immediate visual feedback
        movies.forEach(movie => {
            const movieCard = container.querySelector(`[data-movie-id="${movie.id}"]`);
            if (movieCard) {
                // Add loading state or default state immediately
                const actionBtns = movieCard.querySelectorAll('.action-btn');
                actionBtns.forEach(btn => {
                    btn.style.transition = 'all 0.04s ease-out';
                    btn.classList.remove('active');
                    if (btn.matches('[data-action="watchlist"], [data-action="watched"]')) {
                        btn.setAttribute('aria-pressed', 'false');
                    }
                });
            }
        });
    },

async updateSingleCardButtonState(cardElement, movieId) {
        try {
            // Check if user is authenticated
            if (!window.authManager || !window.authManager.isUserAuthenticated()) {
                return;
            }

            // Check cache first for immediate response
            if (this.buttonStateCache.has(movieId)) {
                const cachedStatus = this.buttonStateCache.get(movieId);
                this.updateMovieCardButtonState(cardElement, cachedStatus);
                return;
            }

            // Prevent duplicate requests
            if (this.pendingButtonUpdates.has(movieId)) {
                return;
            }

            // Mark as pending
            this.pendingButtonUpdates.add(movieId);

            // Get status for this specific movie immediately
            const status = await this.database.getMovieStatus(movieId);

            // Cache the result
            this.buttonStateCache.set(movieId, status);

            // Remove from pending
            this.pendingButtonUpdates.delete(movieId);

            this.updateMovieCardButtonState(cardElement, status);
        } catch (error) {
            console.error('Error updating single card button state:', error);
            this.pendingButtonUpdates.delete(movieId);
        }
    },

updateMovieCardButtonState(cardElement, status) {
        const actionBtns = cardElement.querySelectorAll('.action-btn');

        // Remove active state from all buttons
        actionBtns.forEach(btn => btn.classList.remove('active'));
        cardElement.querySelectorAll('[data-action="watchlist"], [data-action="watched"]').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.action === status));
        });

        // Add active state to the corresponding button
        if (status) {
            const activeBtn = cardElement.querySelector(`[data-action="${status}"]`);
            if (activeBtn) {
                activeBtn.classList.add('active');
            }
        }

        // Update card status for visual highlighting
        if (status) {
            cardElement.setAttribute('data-status', status);
        } else {
            cardElement.removeAttribute('data-status');
        }
    },

updateAllMovieCardsForMovie(movieId, status) {
        // Trova tutte le movie card con lo stesso movie ID
        const movieCards = document.querySelectorAll(`[data-movie-id="${movieId}"]:not([data-media-type="tv"])`);

        movieCards.forEach(card => {
            this.updateMovieCardButtonState(card, status);
        });

        console.log(`Updated ${movieCards.length} movie cards for movie ${movieId} with status ${status}`);
    },

setupMovieCardListeners(container, onOpen = movieId => this.showMovieDetail(movieId)) {
        // Delegate clicks to the persistent container so buttons keep working
        // when cards are re-rendered or replaced asynchronously.
        if (!container.dataset.movieCardListenersReady) {
            const actionSelector = '.action-btn';

            container.addEventListener('click', (e) => {
                const card = e.target.closest('.movie-card, .movie-list-item');
                if (!card || !container.contains(card)) return;

                const movieId = card.getAttribute('data-movie-id');
                const btn = e.target.closest(actionSelector);

                if (!btn || !card.contains(btn)) {
                    onOpen(movieId);
                    return;
                }

                e.preventDefault();
                e.stopPropagation();

                const action = btn.getAttribute('data-action');
                if (action === 'watched') {
                    // Sempre mostra il form di valutazione quando si clicca "Visto"
                    this.handleWatchedActionFromCard(movieId, card);
                } else if (action === 'watchlist') {
                    void Promise.resolve(this.handleMovieAction(movieId, action, btn)).then(completed => {
                        if (completed) this.updateAllMovieCardsForMovie(movieId, action);
                    });
                } else if (action === 'proponi-club') {
                    void this.handleProponiAlCineClub(Number(movieId), btn);
                }
            });

            container.dataset.movieCardListenersReady = 'true';
        }

        // Setup global event listeners for search and movie detail
        this.ensureMovieActionEventListeners();
    },

ensureMovieActionEventListeners() {
        if (this.movieActionEventListenersSetup) return;
        this.setupGlobalEventListeners();
        this.movieActionEventListenersSetup = true;
    },

async handlePersonalMovieListAction({ type, action, movie, button }) {
        if (action === 'remove') {
            return this.removePersonalMovieWithConfirmation(type, movie);
        }
        if (action === 'move-to-watched' || action === 'watched') {
            await this.handleWatchedActionForMovie(movie);
            return false;
        }
        if (action === 'view-rating') {
            await this.showSavedRating(movie.id);
            return false;
        }
        if (action === 'complete-watch-date') {
            await this.showWatchedDateEditor(movie.id);
            return false;
        }
        if (action === 'proponi-club') {
            await this.handleProponiAlCineClub(movie.id, button, movie);
            return false;
        }
        return this.handleMovieAction(movie.id, action, button);
    },

async removePersonalMovieWithConfirmation(listType, movie) {
        const cineclubContext = this.getCineClubContext();
        const confirmationKey = listType === 'watched'
            ? 'confirmations.removeWatched'
            : 'confirmations.removeFromWatchlist';
        const confirmMessage = window.i18n
            ? window.i18n.t(confirmationKey, { title: movie.title })
            : `Vuoi davvero rimuovere "${movie.title}" dalla lista?`;
        const confirmed = await this.showConfirmationModalAsync(confirmMessage);
        if (!confirmed) return false;

        try {
            const movieId = Number(movie.id);
            await this.database.removeFromAllLists(movieId);
            if (this.currentPage === 'home') await this.loadHomeWatchlistSpotlight?.();
            void this._removeCineclubUserFilm(movieId, cineclubContext);
            this.buttonStateCache.delete(movieId);
            this.buttonStateCache.delete(String(movieId));
            this.updateAllMovieCardsForMovie(movieId, null);
            this.database.invalidateDataCache();
            this._refreshStatsIfVisible();
            this.showNotification(
                window.i18n
                    ? window.i18n.t('notifications.movieRemoved')
                    : 'Film rimosso dalla lista'
            );
            return true;
        } catch (error) {
            console.error('Error removing personal movie:', error);
            this.showNotification(
                window.i18n
                    ? window.i18n.t('notifications.errorRemoving')
                    : 'Errore nella rimozione del film',
                'error'
            );
            return false;
        }
    },

    async handleProponiAlCineClub(movieId, btn, movieData = null) {
        if (!movieId || this.cineClubProposalPending) return false;
        this.cineClubProposalPending = true;
        try {
            const membership = await this.ensureCineClubMembership();
            const card = btn?.closest('[data-movie-id]');
            const titleEl = card?.querySelector('.movie-title, .movie-list-title');
            const posterEl = card?.querySelector('img');
            const tmdbId = Number(movieId);
            const title = movieData?.title || titleEl?.textContent.trim() || '';
            const posterPath = movieData?.posterPath || posterEl?.src || '';
            if (!Number.isInteger(tmdbId) || tmdbId <= 0 || !title) return false;
            const onlyClub = membership?.clubs?.length === 1 ? membership.clubs[0] : null;
            const context = onlyClub && membership.proposedTmdbIds.has(tmdbId)
                ? membership.contextForClub(onlyClub.id)
                : await membership?.chooseProposalClub?.({ tmdbId, title });
            if (!this.isValidCineClubAction(context)) return false;
            if (btn) btn.disabled = true;
            const proposal = (await context.dataSource.getProposals())
                .find(item => item.tmdbId === tmdbId && item.myVote === 'like');
            if (!this.isValidCineClubAction(context)) return false;
            const params = { title, club: context.clubName };
            if (proposal) {
                const confirmed = await this.showConfirmationModalAsync(this.cineClubActionText(
                    'removeProposalConfirm', 'Vuoi togliere il tuo like a “{{title}}” in {{club}}?', params
                ));
                if (!confirmed || !this.isValidCineClubAction(context)) return false;
                await context.dataSource.removeVote(proposal.id);
            } else {
                const result = await context.dataSource.createProposal({ tmdb_id: tmdbId, title, poster_path: posterPath });
                if (result.status !== 200 && result.status !== 201) throw new Error('Proposta non confermata');
            }
            if (!this.isValidCineClubAction(context)) return false;
            if (!proposal) membership.proposedTmdbIds = new Set([...membership.proposedTmdbIds, tmdbId]);
            await membership.refreshProposalLikes?.().catch(error => console.warn('CineClub likes unavailable:', error));
            if (!this.isValidCineClubAction(context)) return false;
            if (!proposal) {
                try {
                    await this.refreshWatchlistAfterCineClubProposal(tmdbId, context);
                } catch (error) {
                    console.warn('Could not refresh the watchlist after the CineClub proposal:', error);
                }
            }
            if (!this.isValidCineClubAction(context)) return false;
            this.showNotification(proposal
                ? this.cineClubActionText('proposalRemoved', 'Like rimosso da “{{title}}” in {{club}}', params)
                : this.cineClubActionText('proposalSaved', '“{{title}}” proposto a {{club}}', params));
            document.dispatchEvent(new CustomEvent('cineclubFilmChanged', { detail: { clubId: context.clubId, tmdbId } }));
            return true;
        } catch (error) {
            console.error('[CineClub proposal] Error:', error);
            this.showNotification(this.cineClubActionText('proposalChangeError', 'Impossibile aggiornare la proposta. Riprova.'), 'error');
            return false;
        } finally {
            this.cineClubProposalPending = false;
            if (btn?.isConnected) btn.disabled = false;
        }
    },

    async refreshWatchlistAfterCineClubProposal(tmdbId, context) {
        this.database.invalidateDataCache();
        const status = await this.database.getMovieStatus(tmdbId);
        if (!this.isValidCineClubAction(context) || status !== 'watchlist') return;
        this.buttonStateCache.set(tmdbId, status);
        this.updateAllMovieCardsForMovie(tmdbId, status);
        this.movieDetail?.updateActionButtons(status, tmdbId);
        await Promise.all([
            this.currentPage === 'home' && this.loadHomeWatchlistSpotlight?.(),
            this.currentPage === 'watchlist' && window.personalMovieListsFeature?.load('watchlist'),
            this.updateAllCounters()
        ]);
    },

/**
     * Called after personal save when "Visto con CineClub" toggle is active.
     * Covers INT-05 (add to Visti with personal vote), INT-06 (remove from Da Vedere),
     * INT-07 (first member sets date), INT-08 (subsequent member adds rating only),
     * DATE-01 (default today), DATE-02 (conflict dialog on date mismatch).
     *
     * Depends on Plan 01 routes:
     *   POST /api/cineclub/watched-films        (Task 1)
     *   DELETE /api/cineclub/proposals/:id      (Task 2)
     */
    async handleCineClubWatchedSave({ tmdbId, title, posterPath, watchDate, rating, review, fromScreening = false }, context = this.getCineClubContext()) {
        if (!this.isValidCineClubAction(context)) return false;
        try {
            // Use the personal rating as-is (float 0–10, step 0.25) — DB column supports decimals
            const clubRating = rating;

            // Step 1: POST /api/cineclub/watched-films — insert or detect existing
            const watchRes = await context.dataSource.markWatched({
                tmdb_id: tmdbId,
                title,
                poster_path: posterPath,
                watch_date: watchDate
            });
            if (!this.isValidCineClubAction(context)) return false;
            const watchData = watchRes.data;

            if (!watchData.created) {
                // Film already in Visti CineClub (INT-08)
                const existingDate = watchData.existingDate;

                if (existingDate && existingDate !== watchDate && !fromScreening) {
                    // DATE-02: dates differ — show dialog, wait for user choice
                    await this.showDateConflictDialog(existingDate, watchDate, tmdbId, context);
                }
                // If dates match or no date: proceed silently
            }
            // If created:true the date is already set correctly (INT-07, DATE-01)

            // Step 2: POST /api/cineclub/film-ratings (INT-05, INT-07, INT-08)
            if (!this.isValidCineClubAction(context)) return false;
            await context.dataSource.rateFilm({
                tmdb_id: tmdbId,
                title,
                poster_path: posterPath,
                rating: clubRating,
                review: review || null
            });

            // Step 3: Remove from Da Vedere if present (INT-06)
            // Uses DELETE /api/cineclub/proposals/:id created in Plan 01 Task 2
            try {
                const proposals = await context.dataSource.getProposals();
                if (!this.isValidCineClubAction(context)) return false;
                const found = proposals.find(p =>
                    parseInt(p.tmdbId || p.tmdb_id, 10) === parseInt(tmdbId, 10)
                );
                if (found) {
                    const propId = found.id || found.proposalId;
                    if (propId) {
                        await context.dataSource.deleteProposal(propId);
                    }
                }
            } catch (e) {
                // Non-critical: log and continue if proposal cleanup fails
                console.warn('[CineClub] Proposal removal failed:', e.message);
            }

            if (!this.isValidCineClubAction(context)) return false;
            document.dispatchEvent(new CustomEvent('cineclubFilmChanged', { detail: { clubId: context.clubId, tmdbId } }));
            return true;
        } catch (err) {
            console.error('[CineClub] handleCineClubWatchedSave error:', err.message);
            this.showNotification(this.cineClubActionText('watchedClubSaveError', 'Il film è salvato nella lista personale, ma la registrazione nel club non è riuscita. Riprova.'), 'error');
            return false;
        }
    },

/**
     * Shows the date conflict dialog (DATE-02) and returns a Promise that resolves
     * after the user clicks a button.
     *
     * "Usa data esistente" path: hides dialog, resolves immediately (no PATCH call).
     * "Sovrascrivi con nuova data" path: calls PATCH /api/cineclub/watched-films/:tmdbId
     *   (created in Plan 01 Task 3) then resolves. PATCH failure is caught silently —
     *   the flow continues regardless so the user's rating is not lost.
     */
    showDateConflictDialog(existingDate, newDate, tmdbId, context = this.getCineClubContext()) {
        return new Promise((resolve) => {
            const dialog = document.getElementById('cineclub-date-conflict-dialog');
            const existingEl = document.getElementById('conflict-existing-date');
            const newEl = document.getElementById('conflict-new-date');
            const keepBtn = document.getElementById('conflict-keep-existing');
            const overwriteBtn = document.getElementById('conflict-use-new');

            if (!dialog || !existingEl || !newEl || !keepBtn || !overwriteBtn) {
                console.warn('[CineClub] Date conflict dialog elements missing, defaulting to existing date');
                resolve(existingDate);
                return;
            }

            // Format dates for Italian display
            const fmt = (d) => {
                if (!d) return '—';
                try {
                    return new Date(d + 'T00:00:00').toLocaleDateString('it-IT', {
                        day: 'numeric', month: 'short', year: 'numeric'
                    });
                } catch (e) { return d; }
            };

            existingEl.textContent = fmt(existingDate);
            newEl.textContent = fmt(newDate);
            dialog.style.display = 'flex';
            activateModalAccessibility(dialog, keepBtn);

            const cleanup = () => {
                dialog.style.display = 'none';
                deactivateModalAccessibility(dialog);
                keepBtn.removeEventListener('click', onKeep);
                overwriteBtn.removeEventListener('click', onOverwrite);
                document.removeEventListener('keydown', onEscape);
            };

            const onKeep = () => {
                cleanup();
                resolve(existingDate);
            };

            const onOverwrite = async () => {
                cleanup();
                // PATCH /api/cineclub/watched-films/:tmdbId — updates canonical watch_date
                // Route created in Plan 01 Task 3. Failure is caught silently.
                try {
                    if (this.isValidCineClubAction(context)) {
                        await context.dataSource.updateWatchedDate(tmdbId, newDate);
                    }
                } catch (e) {
                    console.warn('[CineClub] PATCH watched-films failed (non-critical):', e.message);
                }
                resolve(newDate);
            };

            const onEscape = (event) => {
                if (event.key === 'Escape') onKeep();
            };

            keepBtn.addEventListener('click', onKeep);
            overwriteBtn.addEventListener('click', onOverwrite);
            document.addEventListener('keydown', onEscape);
        });
    },

setupGlobalEventListeners() {
        // Listen for movie selection from search
        window.addEventListener('movieSelected', (e) => {
            this.showMovieDetail(e.detail.movieId);
        });

        // Listen for person selection from search
        window.addEventListener('personSelected', (e) => {
            this.showPersonDetail(e.detail.personId);
        });

        // Listen for movie actions from detail modal
        window.addEventListener('movieAction', async (e) => {
            const { movieId, action, movie, btnElement } = e.detail;
            const numericMovieId = parseInt(movieId);

            if (action === 'view-rating') {
                await this.showSavedRating(numericMovieId);
                return;
            }

            if (action === 'remove') {
                const status = await this.database.getMovieStatus(numericMovieId);
                if (status === 'watchlist' || status === 'watched') {
                    const removed = await this.removePersonalMovieWithConfirmation(status, movie);
                    if (removed) this.movieDetail?.updateActionButtons(null, numericMovieId);
                }
                return;
            }

            if (action === 'proponi-club') {
                await this.handleProponiAlCineClub(numericMovieId, btnElement, movie);
                return;
            }

            // Se l'azione è "watched", controlla prima se è già visto
            if (action === 'watched') {
                // Check authentication first
                if (!authManager.isUserAuthenticated()) {
                    this.showNotification(window.i18n.t('auth.authenticationRequired') || 'Accedi per salvare film nelle tue liste', 'warning');
                    setTimeout(() => window.authFeature?.showLogin(), 500);
                    return;
                }

                const currentStatus = await this.database.getMovieStatus(numericMovieId);
                if (currentStatus === 'watched') {
                    // Film già visto - mostra avviso
                    const warningMessage = window.i18n ?
                        window.i18n.t('warnings.alreadyWatched') :
                        'Film già in lista';
                    this.showNotification(warningMessage, 'warning');
                    return;
                }
                await this.ensureCineClubMembership();
                this.showWatchedForm(movie);
                return;
            }

            const actionCompleted = await this.handleMovieAction(numericMovieId, action);

            // Update modal buttons only if action was completed successfully
            if (actionCompleted && this.movieDetail) {
                this.movieDetail.updateActionButtons(action, numericMovieId);
                // Also show feedback animation
                if (btnElement) {
                    this.movieDetail.showActionFeedback(btnElement, action);
                }
            }

            // Update all movie cards with the same movie ID
            if (actionCompleted) {
                this.updateAllMovieCardsForMovie(numericMovieId, action);
            }

            // Cache the movie data
            if (movie) {
                await this.database.cacheMovie({
                    movieId: movie.id,
                    movieData: movie
                });
            }
        });

        // Listen for rating saves
        window.addEventListener('saveRating', async (e) => {
            const { movieId, rating, review } = e.detail;
            await this.database.addMovieRating(movieId, rating, review);
        });

        // Setup watched form modal listeners
        this.setupWatchedFormListeners();
    },

async showMovieDetail(movieId, referer = null) {
        try {
            this.showLoading(true);
            await this.ensureCineClubMembership();

            // Check cache first (include language in cache key)
            const currentLang = window.i18n?.getCurrentLanguage() || 'it';
            const cacheKey = `movie_${movieId}_${currentLang}`;
            let movie = this.apiCache.get(cacheKey);

            if (!movie) {
                movie = await this.api.getMovieDetails(movieId);
                // Cache for 10 minutes (longer for movie details)
                this.apiCache.set(cacheKey, movie, 10 * 60 * 1000);
            }

            const userStatus = await this.database.getMovieStatus(movieId);
            const personalRating = userStatus === 'watched' ? await this.database.getMovieRating?.(movieId) : null;

            if (document.getElementById('movie-modal')?.classList.contains('person-modal-mode')) {
                this.setPersonModalMode?.(false);
            }
            const movieDetail = await this.getMovieDetail();
            await movieDetail.show({ ...movie, userRating: typeof personalRating === 'number' ? personalRating : null }, userStatus, referer);
            this.showLoading(false);
        } catch (error) {
            console.error('Error showing movie detail:', error);
            this.showLoading(false);
        }
    },

/**
     * Fire-and-forget: remove the current user's CineClub data for a film.
     * Called after personal list removal. Never throws — failure is logged only.
     * @param {number} tmdbId
     */
    async _removeCineclubUserFilm(tmdbId, context) {
        try {
            const membership = await this.ensureCineClubMembership();
            if (!membership || !this.isValidCineClubAction(context)) return false;
            await context.dataSource.removeUserFilm(tmdbId);
            if (!this.isValidCineClubAction(context)) return false;
            document.dispatchEvent(new CustomEvent('cineclubFilmChanged', { detail: { clubId: context.clubId, tmdbId } }));
            return true;
        } catch (e) {
            console.warn('[CineClub] user-film cleanup failed silently:', e.message);
            return false;
        }
    },

showConfirmationModalAsync(message, options = {}) {
        return new Promise((resolve) => {
            const modal = document.getElementById('confirmation-modal');
            const messageElement = document.getElementById('confirmation-message');
            const confirmBtn = document.getElementById('confirmation-confirm');
            const cancelBtn = document.getElementById('confirmation-cancel');
            const titleElement = modal?.querySelector('.confirmation-header h3');
            const headerIcon = modal?.querySelector('.confirmation-header > i');

            if (!modal || !messageElement || !confirmBtn || !cancelBtn) {
                resolve(false);
                return;
            }

            const setButtonContent = (button, iconClass, label) => {
                const icon = document.createElement('i');
                icon.className = iconClass;
                icon.setAttribute('aria-hidden', 'true');
                button.replaceChildren(icon, document.createTextNode(label));
            };

            messageElement.textContent = message;
            if (titleElement) {
                titleElement.textContent = options.title || translated('modal.confirmTitle', 'Conferma');
            }
            if (headerIcon) {
                headerIcon.className = options.iconClass || 'fas fa-question-circle';
            }
            setButtonContent(
                cancelBtn,
                'fas fa-times',
                options.cancelText || translated('buttons.cancel', 'Annulla')
            );
            setButtonContent(
                confirmBtn,
                'fas fa-check',
                options.confirmText || translated('buttons.confirm', 'Conferma')
            );
            modal.classList.add('show');
            activateModalAccessibility(modal, confirmBtn);

            const handleConfirm = () => {
                modal.classList.remove('show');
                resolve(true);
                cleanup();
            };

            const handleCancel = () => {
                modal.classList.remove('show');
                resolve(false);
                cleanup();
            };

            const cleanup = () => {
                deactivateModalAccessibility(modal);
                confirmBtn.removeEventListener('click', handleConfirm);
                cancelBtn.removeEventListener('click', handleCancel);
                modal.removeEventListener('click', handleBackdropClick);
                document.removeEventListener('keydown', handleEscape);
            };

            const handleBackdropClick = (e) => {
                if (e.target === modal || e.target.classList.contains('modal-backdrop')) {
                    handleCancel();
                }
            };

            const handleEscape = (event) => {
                if (event.key === 'Escape') handleCancel();
            };

            confirmBtn.addEventListener('click', handleConfirm);
            cancelBtn.addEventListener('click', handleCancel);
            modal.addEventListener('click', handleBackdropClick);
            document.addEventListener('keydown', handleEscape);
        });
    },

async handleMovieAction(movieId, action, btnElement) {
        try {
            const numericMovieId = parseInt(movieId);
            console.log('handleMovieAction called with:', { movieId: numericMovieId, action });

            // IMMEDIATE TACTILE FEEDBACK - Apply instantly before any async operations
            if (btnElement) {
                btnElement.style.transform = 'scale(0.95)';
                btnElement.disabled = true;
            }

            // Check if user is authenticated for this action
            if (!authManager.isUserAuthenticated()) {
                // Reset button state on auth failure
                if (btnElement) {
                    btnElement.style.transform = '';
                    btnElement.disabled = false;
                }

                this.showNotification(window.i18n.t('auth.authenticationRequired') || 'Accedi per salvare film nelle tue liste', 'warning');
                setTimeout(() => window.authFeature?.showLogin(), 500);
                return;
            }

            // Check if movie is already in the target list
            const currentStatus = await this.database.getMovieStatus(numericMovieId);
            if (currentStatus === action) {
                // Film già presente nella lista - mostra avviso
                const warningMessage = window.i18n ?
                    window.i18n.t('warnings.alreadyInList') :
                    'Film già presente in questa lista';
                this.showNotification(warningMessage, 'warning');

                // Reset button state
                if (btnElement) {
                    btnElement.style.transform = '';
                    btnElement.disabled = false;
                }
                return false; // Action not completed
            }

            // Get movie details if not cached (needed for confirmation message)
            let movie = null;
            try {
                movie = await this.api.getMovieDetails(numericMovieId);
                console.log('Movie details received:', { id: movie?.id, title: movie?.title });

                if (movie && movie.id) {
                    // Cache the movie
                    await this.database.cacheMovie({
                        movieId: movie.id,
                        movieData: movie
                    });
                    console.log('Movie cached successfully');
                } else {
                    console.warn('Movie details incomplete:', movie);
                }
            } catch (error) {
                console.warn('Could not cache movie data:', error);
                // Try to find basic movie data from current page
                const movieCards = document.querySelectorAll('.movie-card');
                for (const card of movieCards) {
                    if (parseInt(card.getAttribute('data-movie-id')) === numericMovieId) {
                        const title = card.querySelector('.movie-title')?.textContent;
                        const poster = card.querySelector('.movie-poster img')?.src;
                        const year = card.querySelector('.movie-year')?.textContent;

                        if (title) {
                            const basicMovie = {
                                id: numericMovieId,
                                title: title,
                                year: year,
                                posterPath: poster
                            };

                            await this.database.cacheMovie({
                                movieId: numericMovieId,
                                movieData: basicMovie
                            });
                        }
                        break;
                    }
                }
            }

            // Check if moving from watched to watchlist - requires confirmation
            if (currentStatus === 'watched' && action === 'watchlist') {
                const movieTitle = movie?.title || 'Questo film';
                const confirmMessage = window.i18n ?
                    window.i18n.t('confirmations.moveFromWatchedToWatchlist', { title: movieTitle }) :
                    `"${movieTitle}" è già stato visto. Vuoi spostarlo in "Da Vedere"?`;

                const confirmed = await this.showConfirmationModalAsync(confirmMessage);
                if (!confirmed) {
                    // Reset button state
                    if (btnElement) {
                        btnElement.style.transform = '';
                        btnElement.disabled = false;
                    }
                    return false; // Action cancelled
                }
            }

            // OPTIMISTIC UI: Apply changes immediately, handle conflicts later
            const movieCard = btnElement?.closest('.movie-card');

            // INSTANT UI UPDATE - Assume success
            if (btnElement && this.currentPage === 'home') {
                if (movieCard) {
                    this.updateMovieCardButtonState(movieCard, action);
                }
            } else if (btnElement) {
                this.updateActionButtonState(btnElement, action);
            }

            // Update database in background - UI already updated optimistically
            await this.database.updateMovieStatus(numericMovieId, action, null, null, movie);

            if ((action === 'watchlist' || action === 'watched') && this.currentPage === 'home') {
                await this.loadHomeWatchlistSpotlight?.();
            }

            // Update cache with new state
            this.buttonStateCache.set(numericMovieId, action);

            // Refresh delle liste per mostrare i cambiamenti dal database
            // Questo garantisce che i film siano mostrati nelle liste corrette
            if (this.currentPage !== 'home') {
                await this.refreshCurrentPage();
            }

            // Update counters in real-time
            await this.updateAllCounters();

            // Refresh stats page if currently visible (full refresh — counters + charts)
            this._refreshStatsIfVisible();

            this.showNotification(window.i18n.t('notifications.movieAdded', { action: this.getActionText(action) }));

            // Reset button state on success
            if (btnElement) {
                btnElement.style.transform = '';
                btnElement.disabled = false;
            }

            return true; // Action completed successfully
        } catch (error) {
            console.error('Error handling movie action:', error);

            // Reset button state on error
            if (btnElement) {
                btnElement.style.transform = '';
                btnElement.disabled = false;
            }

            return false; // Action failed
        }
    },

updateActionButtonState(btnElement, action) {
        const card = btnElement.closest('.movie-card, .movie-list-item');
        if (!card) return;
        const actionBtns = card.querySelectorAll('.action-btn');

        actionBtns.forEach(btn => btn.classList.remove('active'));
        btnElement.classList.add('active');

        // Update cache with new state
        const movieId = card?.getAttribute('data-movie-id');
        if (movieId) {
            this.buttonStateCache.set(movieId, action);
        }

        // Update card status for visual highlighting
        if (card) {
            card.setAttribute('data-status', action);
        }
    },

getActionText(action) {
        return window.i18n.t(`actions.addedTo${action.charAt(0).toUpperCase() + action.slice(1)}`);
    },

// Watched Form Modal Methods
    setupWatchedFormListeners() {
        const modal = document.getElementById('watched-form-modal');
        const cancelBtn = document.getElementById('watched-form-cancel');
        const saveBtn = document.getElementById('watched-form-save');
        const backdrop = modal.querySelector('.modal-backdrop');
        const ratingSlider = document.getElementById('movie-rating');
        const ratingValue = document.getElementById('rating-value');
        const ratingEnabled = document.getElementById('watched-rating-enabled');
        ratingEnabled?.addEventListener('change', () => {
            this.setWatchedFormRating(ratingEnabled.checked ? Number(ratingSlider.value) : null);
        });
        const dateInput = document.getElementById('watch-date');
        const dateTrigger = document.getElementById('watch-date-trigger');
        const dateCalendar = document.getElementById('watch-date-calendar');
        const dateInputWrapper = document.querySelector('.date-input-wrapper');

        if (dateCalendar && dateCalendar.parentElement !== modal) {
            modal.appendChild(dateCalendar);
        }

        // Close modal listeners
        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => this.hideWatchedForm());
        }
        if (backdrop) {
            backdrop.addEventListener('click', () => this.hideWatchedForm());
        }

        // Save button listener
        if (saveBtn) {
            saveBtn.addEventListener('click', () => {
                this.saveWatchedForm();
            });
        } else {
            console.error('Watched form save button not found');
        }

        // Rating slider listener
        if (ratingSlider && ratingValue) {
            ratingSlider.addEventListener('input', (e) => {
                const value = parseFloat(e.target.value);
                // Assicura che i valori .25 e .75 vengano mostrati correttamente
                if (value % 1 === 0.25 || value % 1 === 0.75) {
                    ratingValue.textContent = value.toFixed(2);
                } else {
                    ratingValue.textContent = value.toFixed(1);
                }
            });
        }

        // Escape key listener
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && modal.classList.contains('show')) {
                if (dateCalendar && !dateCalendar.hidden) {
                    this.closeWatchDateCalendar();
                    dateTrigger?.focus();
                    return;
                }
                this.hideWatchedForm();
            }
        });

        // Set default date to today
        if (dateInput) {
            this.setWatchedDate(this.toWatchDateValue(new Date()));
        }

        if (dateTrigger && dateCalendar && dateInput) {
            dateTrigger.addEventListener('click', () => {
                if (dateCalendar.hidden) {
                    this.openWatchDateCalendar();
                } else {
                    this.closeWatchDateCalendar();
                }
            });

            dateCalendar.addEventListener('click', (event) => {
                const dayButton = event.target.closest('[data-calendar-date]');
                if (dayButton) {
                    this.setWatchedDate(dayButton.dataset.calendarDate);
                    this.closeWatchDateCalendar();
                    dateTrigger.focus();
                    return;
                }

                const navButton = event.target.closest('[data-calendar-nav]');
                if (navButton) {
                    const direction = navButton.dataset.calendarNav === 'previous' ? -1 : 1;
                    const viewDate = this._watchedCalendarView || this.parseWatchDate(dateInput.value) || new Date();
                    this._watchedCalendarView = new Date(viewDate.getFullYear(), viewDate.getMonth() + direction, 1);
                    this.renderWatchDateCalendar();
                    return;
                }

                if (event.target.closest('[data-calendar-today]')) {
                    this.setWatchedDate(this.toWatchDateValue(new Date()));
                    this.closeWatchDateCalendar();
                    dateTrigger.focus();
                }
            });

            document.addEventListener('pointerdown', (event) => {
                if (!dateCalendar.hidden && dateInputWrapper &&
                    !dateInputWrapper.contains(event.target) && !dateCalendar.contains(event.target)) {
                    this.closeWatchDateCalendar();
                }
            });

            window.addEventListener('resize', () => this.positionWatchDateCalendar());
            modal.querySelector('.modal-content')?.addEventListener('scroll', () => this.positionWatchDateCalendar());
        }
    },

getWatchDateLocale() {
        return window.i18n?.getCurrentLanguage?.() === 'en' ? 'en-US' : 'it-IT';
    },

toWatchDateValue(date) {
        if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    },

parseWatchDate(value) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
        if (!match) return null;
        const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    },

formatWatchDate(value) {
        const date = this.parseWatchDate(value);
        if (!date) return '';
        return new Intl.DateTimeFormat(this.getWatchDateLocale(), {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        }).format(date);
    },

setWatchedDate(value) {
        const dateInput = document.getElementById('watch-date');
        const dateDisplay = document.getElementById('watch-date-display');
        const parsedDate = this.parseWatchDate(value);
        if (!dateInput || !dateDisplay || !parsedDate) return;

        const normalizedValue = this.toWatchDateValue(parsedDate);
        dateInput.value = normalizedValue;
        dateDisplay.textContent = this.formatWatchDate(normalizedValue);
        this._watchedCalendarView = new Date(parsedDate.getFullYear(), parsedDate.getMonth(), 1);

        const calendar = document.getElementById('watch-date-calendar');
        if (calendar && !calendar.hidden) this.renderWatchDateCalendar();
    },

openWatchDateCalendar() {
        const calendar = document.getElementById('watch-date-calendar');
        const trigger = document.getElementById('watch-date-trigger');
        const dateInput = document.getElementById('watch-date');
        if (!calendar || !trigger) return;

        const selectedDate = this.parseWatchDate(dateInput?.value) || new Date();
        this._watchedCalendarView = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
        this.renderWatchDateCalendar();
        calendar.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        this.positionWatchDateCalendar();

        requestAnimationFrame(() => {
            calendar.querySelector('.calendar-day.is-selected, .calendar-day.is-today, .calendar-day')?.focus();
        });
    },

closeWatchDateCalendar() {
        const calendar = document.getElementById('watch-date-calendar');
        const trigger = document.getElementById('watch-date-trigger');
        if (calendar) calendar.hidden = true;
        trigger?.setAttribute('aria-expanded', 'false');
    },

positionWatchDateCalendar() {
        const calendar = document.getElementById('watch-date-calendar');
        const trigger = document.getElementById('watch-date-trigger');
        if (!calendar || !trigger || calendar.hidden) return;

        const triggerRect = trigger.getBoundingClientRect();
        const calendarRect = calendar.getBoundingClientRect();
        const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
        const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
        const edgeGap = 12;
        const fieldGap = 10;

        const maxLeft = Math.max(edgeGap, viewportWidth - calendarRect.width - edgeGap);
        const left = Math.min(Math.max(edgeGap, triggerRect.left), maxLeft);
        let top = triggerRect.bottom + fieldGap;

        if (top + calendarRect.height > viewportHeight - edgeGap) {
            const topAboveField = triggerRect.top - calendarRect.height - fieldGap;
            top = topAboveField >= edgeGap
                ? topAboveField
                : Math.max(edgeGap, viewportHeight - calendarRect.height - edgeGap);
        }

        calendar.style.left = `${Math.round(left)}px`;
        calendar.style.top = `${Math.round(top)}px`;
    },

renderWatchDateCalendar() {
        const calendar = document.getElementById('watch-date-calendar');
        const monthLabel = calendar?.querySelector('.calendar-month-label');
        const weekdaysGrid = calendar?.querySelector('.calendar-weekdays');
        const daysGrid = calendar?.querySelector('.calendar-days');
        if (!calendar || !monthLabel || !weekdaysGrid || !daysGrid) return;

        const locale = this.getWatchDateLocale();
        const isEnglish = locale === 'en-US';
        const viewDate = this._watchedCalendarView || new Date();
        const viewYear = viewDate.getFullYear();
        const viewMonth = viewDate.getMonth();
        const selectedValue = document.getElementById('watch-date')?.value || '';
        const todayValue = this.toWatchDateValue(new Date());

        monthLabel.textContent = new Intl.DateTimeFormat(locale, {
            month: 'long',
            year: 'numeric'
        }).format(viewDate);

        const weekdayFormatter = new Intl.DateTimeFormat(locale, { weekday: 'short' });
        const weekdayLabels = Array.from({ length: 7 }, (_, index) =>
            weekdayFormatter.format(new Date(2024, 0, 1 + index)).replace('.', '')
        );
        setSanitizedHtml(weekdaysGrid, weekdayLabels.map(label => `<span>${label}</span>`).join(''));

        const firstDayOffset = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
        const gridStart = new Date(viewYear, viewMonth, 1 - firstDayOffset);
        const fullDateFormatter = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
        const dayButtons = Array.from({ length: 42 }, (_, index) => {
            const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index);
            const dateValue = this.toWatchDateValue(date);
            const classes = ['calendar-day'];
            if (date.getMonth() !== viewMonth) classes.push('is-outside');
            if (dateValue === todayValue) classes.push('is-today');
            if (dateValue === selectedValue) classes.push('is-selected');

            return `<button type="button" class="${classes.join(' ')}" data-calendar-date="${dateValue}"
                aria-label="${fullDateFormatter.format(date)}"${dateValue === selectedValue ? ' aria-pressed="true"' : ''}${dateValue === todayValue ? ' aria-current="date"' : ''}>${date.getDate()}</button>`;
        });
        setSanitizedHtml(daysGrid, dayButtons.join(''));

        calendar.setAttribute('aria-label', isEnglish ? 'Watch date calendar' : 'Calendario data di visione');
        calendar.querySelector('[data-calendar-nav="previous"]')?.setAttribute('aria-label', isEnglish ? 'Previous month' : 'Mese precedente');
        calendar.querySelector('[data-calendar-nav="next"]')?.setAttribute('aria-label', isEnglish ? 'Next month' : 'Mese successivo');
        const todayButton = calendar.querySelector('[data-calendar-today]');
        if (todayButton) todayButton.textContent = isEnglish ? 'Today' : 'Oggi';
    },

async handleWatchedActionFromCard(movieId, card) {
        const titleElement = card.querySelector('.movie-title, .movie-list-title');
        const yearElement = card.querySelector('.movie-year, .movie-release-date');
        const posterElement = card.querySelector('.movie-poster img, .movie-list-poster img');
        await this.handleWatchedActionForMovie({
            id: Number(movieId),
            title: titleElement?.textContent || 'Film sconosciuto',
            year: yearElement?.textContent || '',
            posterPath: posterElement?.src || null
        });
    },

async handleWatchedActionForMovie(movie) {
        try {
            const movieId = Number(movie.id);
            const currentStatus = await this.database.getMovieStatus(movieId);
            if (currentStatus === 'watched') {
                this.showNotification(
                    window.i18n
                        ? window.i18n.t('warnings.alreadyWatched')
                        : 'Film già in lista',
                    'warning'
                );
                return;
            }

            let detailedMovie = movie;
            try {
                detailedMovie = await this.api.getMovieDetails(movieId);
            } catch (error) {
                console.warn('Could not get detailed movie info, using list data:', error);
            }
            await this.ensureCineClubMembership();
            this.showWatchedForm(detailedMovie);
        } catch (error) {
            console.error('Error handling watched action:', error);
        }
    },

showWatchedForm(movie, clubOptions) {
        const modal = document.getElementById('watched-form-modal');
        const poster = document.getElementById('watched-form-poster');
        const title = document.getElementById('watched-form-title');
        const year = document.getElementById('watched-form-year');
        this.clearWatchedCineClubSelection();

        // Popola i dati del film
        if (poster) {
            poster.src = movie.posterPath || this.getMoviePlaceholder();
            poster.alt = movie.title;
        }
        if (title) {
            title.textContent = movie.title;
        }
        if (year) {
            year.textContent = movie.year ? `(${movie.year})` : '';
        }

        // Reset form
        this.resetWatchedForm();

        // Salva il film corrente
        this.currentWatchedMovie = movie;

        // Update modal content with current language
        if (window.i18n) {
            window.i18n.updateModalContent();
        }

        // Mostra il modal
        modal.classList.add('show');
        activateModalAccessibility(modal, '#movie-rating');
        document.body.style.overflow = 'hidden';

        this.setupWatchedCineClubSelection(movie, clubOptions);
    },

hideWatchedForm(fromSave = false) {
        const modal = document.getElementById('watched-form-modal');
        this.closeWatchDateCalendar();
        modal.classList.remove('show');
        deactivateModalAccessibility(modal);
        document.body.style.overflow = '';

        // Se stavamo modificando da modal valutazione e l'utente ANNULLA (non salva), torna al modal
        if (this.editingFromRatingModal && !fromSave) {
            const { movie, ratingData } = this.editingFromRatingModal;
            this.editingFromRatingModal = null; // Reset flag

            // Torna al modal di valutazione
            setTimeout(() => {
                this.displayRatingModal(movie, ratingData);
            }, 300);
        }

        this.currentWatchedMovie = null;
        this.clearWatchedCineClubSelection();
    },

setWatchedFormRating(rating) {
        const slider = document.getElementById('movie-rating');
        const value = document.getElementById('rating-value');
        const enabled = document.getElementById('watched-rating-enabled');
        if (!slider || !value) return;
        if (enabled) {
            enabled.checked = rating !== null;
            slider.disabled = rating === null;
        }
        slider.value = String(rating ?? 7);
        value.textContent = rating === null && enabled ? '—' : this._formatRating(Number(slider.value));
    },

resetWatchedForm() {
        this.setWatchedFormRating(null);

        // Reset comment
        const commentField = document.getElementById('movie-comment');
        if (commentField) {
            commentField.value = '';
        }

        // Reset date to today
        this.setWatchedDate(this.toWatchDateValue(new Date()));

        // Reset location
        const locationField = document.getElementById('watch-location');
        if (locationField) {
            locationField.value = '';
        }

        // Reset button text to default
        const saveBtn = document.getElementById('watched-form-save');
        const saveBtnText = saveBtn?.querySelector('span');
        if (saveBtnText) {
            saveBtnText.textContent = window.i18n.t('watchedForm.save');
        }
    },

/** Coriandoli solo per i traguardi: 10, 50 e ogni 100 film visti. */
    async celebrateWatchedMilestone() {
        try {
            const count = (await this.database.getWatchedMovies())?.length ?? 0;
            if (count !== 10 && count !== 50 && (count === 0 || count % 100 !== 0)) return;
            window.burstConfetti?.(window.innerWidth / 2, window.innerHeight * 0.35, 110);
            this.showNotification(window.i18n.t('notifications.watchedMilestone', { count }));
        } catch (error) {
            console.error('Watched milestone check failed:', error);
        }
    },

async saveWatchedForm() {
        if (!this.currentWatchedMovie) {
            console.error('No movie data available');
            return;
        }

        const clubSelection = this.getWatchedCineClubSelection();
        if (!clubSelection.valid) return;
        const watchedMovie = { ...this.currentWatchedMovie };
        const fromScreening = !!clubSelection.context && this.watchedCineClubSelection?.ratingClubId === clubSelection.context.clubId;
        try {
            // Ottieni i dati dal form - tutti i campi sono opzionali
            const ratingValue = document.getElementById('movie-rating').value;
            const rating = document.getElementById('watched-rating-enabled')?.checked === false ? null : Number(ratingValue);
            const comment = document.getElementById('movie-comment').value.trim();
            const watchDate = document.getElementById('watch-date').value;
            const watchLocation = document.getElementById('watch-location').value.trim();

            // Validazione: il rating deve essere valido se fornito
            if (rating !== null && (!Number.isFinite(rating) || rating < 0 || rating > 10)) {
                this.showNotification(translated('notifications.invalidRating', 'Il voto non è valido'));
                return;
            }

            // Se non c'è data di visione, usa la data odierna
            const finalWatchDate = watchDate || new Date().toISOString().split('T')[0];
            // Disabilita il pulsante di salvataggio durante l'operazione
            const saveBtn = document.getElementById('watched-form-save');
            if (saveBtn) {
                saveBtn.disabled = true;
                // Non aggiungere .loading per evitare la patina visibile
                // saveBtn.classList.add('loading');
            }

            // Cache the movie data FIRST (required for foreign key constraint)
            await this.database.cacheMovie({
                movieId: watchedMovie.id,
                movieData: watchedMovie
            });
            // Then save as "watched" with additional data
            await this.database.addToWatchedWithDetails(watchedMovie.id, {
                rating: rating,
                comment: comment,
                watchDate: finalWatchDate,
                watchLocation: watchLocation,
                movieData: watchedMovie
            });
            // La lista personale è confermata: aggiorna anche la scheda aperta,
            // prima dei refresh e dell'eventuale sincronizzazione con il club.
            this.buttonStateCache?.set(Number(watchedMovie.id), 'watched');
            this.movieDetail?.updateActionButtons('watched', watchedMovie.id, rating);
            this.updateAllMovieCardsForMovie(watchedMovie.id, 'watched');
            if (!this.editingFromRatingModal && this.currentPage === 'home') {
                await this.loadHomeWatchlistSpotlight?.();
            }
            // Aggiorna i contatori
            await this.updateAllCounters();

            // Salva il titolo del film e il flag di modifica prima di procedere
            const movieTitle = watchedMovie.title;
            const isEditingFromRating = !!this.editingFromRatingModal;

            // Refresh della pagina corrente se necessario - MA NON se stiamo modificando una valutazione
            if (!isEditingFromRating && this.currentPage !== 'home') {
                await this.refreshCurrentPage();
            }

            if (clubSelection.enabled) {
                const synced = await this.handleCineClubWatchedSave({
                    tmdbId: watchedMovie.id, title: watchedMovie.title, posterPath: watchedMovie.posterPath || '',
                    watchDate: finalWatchDate, rating, review: comment,
                    fromScreening
                }, clubSelection.context);
                if (!synced) return;
            } else if (clubSelection.removeContext) {
                const removed = await this._removeCineclubUserFilm(watchedMovie.id, clubSelection.removeContext);
                if (!removed) {
                    this.showNotification(this.cineClubActionText('watchedClubSaveError', 'Il film è salvato nella lista personale, ma la registrazione nel club non è riuscita. Riprova.'), 'error');
                    return;
                }
            }

            // Nascondi il form
            this.hideWatchedForm(true);

            if (isEditingFromRating) {
                await window.personalMovieListsFeature?.load('watched');
            }

            // Nascondi loading se era attivo
            this.showLoading(false);

            // Reset del flag di editing se stavamo modificando
            if (isEditingFromRating) {
                this.editingFromRatingModal = null;
            }

            // Mostra notifica appropriata
            if (isEditingFromRating) {
                this.showNotification(`"${movieTitle}" valutazione modificata`);
            } else {
                this.showNotification(translated('notifications.watchedSaved', `“${movieTitle}” aggiunto ai film visti`, { title: movieTitle }));
                void this.celebrateWatchedMilestone();
                // Mostra il modal di valutazione salvata dopo aver aggiunto il film
                // Only show if currentWatchedMovie is still available
                setTimeout(() => {
                    if (this.currentWatchedMovie && watchedMovie.id) {
                        this.showSavedRating(watchedMovie.id);
                    }
                }, 500);
            }

            // Update counters in real-time
            await this.updateAllCounters();

            // Refresh stats page if currently visible (full refresh — counters + charts)
            this._refreshStatsIfVisible();

            // Mostra notifica appropriata
            this.showNotification(translated('notifications.watchedSaved', `“${movieTitle}” aggiunto ai film visti`, { title: movieTitle }));

        } catch (error) {
            console.error('Error saving watched form:', error);
            console.error('Error details:', error.message);
            console.error('Error stack:', error.stack);
            this.showNotification(translated('notifications.watchedSaveError', `Errore nel salvare i dati del film: ${error.message}`, { error: error.message }));
        } finally {
            // Assicurati che il loading sia nascosto e il pulsante riabilitato in caso di errore
            this.showLoading(false);
            const saveBtn = document.getElementById('watched-form-save');
            if (saveBtn) {
                saveBtn.disabled = false;
                // Non rimuovere .loading perché non l'abbiamo mai aggiunta
                // saveBtn.classList.remove('loading');
            }
        }
    },

// View Rating Modal Methods
    async showWatchedDateEditor(movieId, clubId) {
        const context = clubId ? window.cineclubMembership?.contextForClub(clubId) : null;
        if (clubId && !context) throw new Error('CineClub non disponibile');
        try {
            this.showLoading(true);
            const [movieDetails, watchedData] = await Promise.all([
                this.api.getMovieDetails(movieId),
                this.database.getWatchedMovieDetails(movieId, { watchedOnly: !!clubId })
            ]);
            if (context && !this.isValidCineClubAction(context)) return;
            if (!watchedData) {
                this.showNotification(
                    window.i18n
                        ? window.i18n.t('notifications.watchedDataUnavailable')
                        : 'Dati della visione non disponibili',
                    'error'
                );
                return;
            }
            this.editingFromRatingModal = clubId ? null : { movie: movieDetails, ratingData: watchedData };
            this.showWatchedFormWithData(movieDetails, watchedData, clubId);
        } catch (error) {
            console.error('Error opening watched date editor:', error);
            this.showNotification(
                window.i18n
                    ? window.i18n.t('notifications.watchedDataLoadError')
                    : 'Errore nel caricamento dei dati della visione',
                'error'
            );
        } finally {
            this.showLoading(false);
        }
    },

    async showSavedRating(movieId) {
        try {
            this.showLoading(true);

            // Ottieni i dettagli del film e la valutazione
            const [movieDetails, ratingData] = await Promise.all([
                this.api.getMovieDetails(movieId),
                this.database.getWatchedMovieDetails(movieId)
            ]);

            if (!ratingData) {
                this.showNotification(translated('notifications.ratingMissing', 'Nessuna valutazione trovata per questo film'));
                return;
            }

            this.displayRatingModal(movieDetails, ratingData);
        } catch (error) {
            console.error('Error showing saved rating:', error);
            this.showNotification(translated('notifications.ratingLoadError', 'Errore nel caricamento della valutazione'));
        } finally {
            // Always hide loading spinner regardless of success or failure
            this.showLoading(false);
        }
    },

/**
     * Fetches CineClub data for the personal rating modal and renders two non-clickable tags:
     * - "Visto con CineClub" — if the current user has a CineClub entry for this film
     * - "CineClub X.X/10" — if the film has any CineClub ratings (average of all members)
     *
     * Also stores _cineclubBadgeData so the edit toggle can be pre-set.
     * Non-blocking — tags stay hidden on any error.
     */
    async _loadCineclubTags(tmdbId) {
        const tagWatched = document.getElementById('view-rating-tag-watched');
        const tagAvg = document.getElementById('view-rating-tag-avg');
        const tagAvgText = document.getElementById('view-rating-tag-avg-text');
        if (!tagWatched || !tagAvg) return;

        try {
            // Two parallel requests: user's own entry + all ratings for avg
            const context = this.getCineClubContext();
            if (!context) return;
            const [myData, ratingsData] = await Promise.all([
                context.dataSource.getMyFilmRating(tmdbId),
                context.dataSource.getWatchedFilmRatings(tmdbId)
            ]);
            if (!this.isSameCineClubContext(context)) return;

            // Tag 1: "Visto con CineClub" — user's own entry
            if (myData.found) {
                this._cineclubBadgeData = { found: true, tmdbId };
                tagWatched.style.display = 'flex';
            } else {
                this._cineclubBadgeData = { found: false };
            }

            // Tag 2: media CineClub, con l'icona a stella già presente nel markup
            const ratings = ratingsData.ratings || [];
            if (ratings.length > 0) {
                const avg = ratings.reduce((sum, r) => sum + Number(r.rating), 0) / ratings.length;
                tagAvgText.textContent = `CineClub ${this._formatRating(avg)}/10`;
                tagAvg.style.display = 'flex';
            }
        } catch (err) {
            // Tags failure is non-critical — silently ignore
        }
    },

/**
     * Aggiorna solo il voto CineClub per un film già registrato nel club.
     * Chiamato automaticamente quando si modifica una valutazione personale
     * e il film ha già un voto CineClub associato.
     */
    /**
     * Refresh the stats page silently if it is currently visible.
     * Performs the same full refresh as loadStatsPage() (counters + extended stats).
     * Called after film add/remove so stats update without requiring navigation.
     */
    async _refreshStatsIfVisible() {
        if (this.currentPage !== 'stats') return;
        try {
            await window.statisticsFeature?.load();
        } catch (e) {
            console.warn('[Stats] Silent refresh failed:', e.message);
        }
    },

async _syncCineclubRating(tmdbId, title, posterPath, rating, review) {
        try {
            const context = this.getCineClubContext();
            if (!context) return;
            await context.dataSource.rateFilm({
                tmdb_id: tmdbId,
                title,
                poster_path: posterPath || null,
                rating,
                review: review || null
            });
        } catch (err) {
            console.warn('[CineClub] Sync rating failed:', err.message);
        }
    },

displayRatingModal(movie, ratingData) {
        const modal = document.getElementById('view-rating-modal');
        const poster = document.getElementById('view-rating-poster');
        const title = document.getElementById('view-rating-title');
        const year = document.getElementById('view-rating-year');
        const ratingValue = document.getElementById('view-rating-value');
        const ratingDate = document.getElementById('view-rating-date');
        const ratingLocation = document.getElementById('view-rating-location');
        const ratingLocationContainer = document.getElementById('view-rating-location-container');
        const ratingComment = document.getElementById('view-rating-comment');
        const ratingCommentContainer = document.getElementById('view-rating-comment-container');

        // Popola i dati del film
        if (poster) {
            poster.src = movie.posterPath || this.getMoviePlaceholder();
            poster.alt = movie.title;
        }
        if (title) {
            title.textContent = movie.title;
        }
        if (year) {
            year.textContent = movie.year ? `(${movie.year})` : '';
        }

        // Popola i dati della valutazione
        if (ratingValue) {
            ratingValue.textContent = this._formatRating(ratingData.rating);
        }

        // Data di visione
        if (ratingDate) {
            if (ratingData.watchDate) {
                const formattedDate = this.i18n?.formatDate
                    ? this.i18n.formatDate(ratingData.watchDate)
                    : new Date(ratingData.watchDate).toLocaleDateString('it-IT');
                ratingDate.textContent = formattedDate;
            } else {
                ratingDate.textContent = translated('viewRating.dateMissing', 'Data non disponibile');
            }
        }

        // Luogo di visione
        if (ratingLocationContainer) {
            if (ratingData.platform && ratingData.platform.trim()) {
                if (ratingLocation) {
                    ratingLocation.textContent = ratingData.platform;
                    ratingLocation.style.opacity = '1';
                }
                ratingLocationContainer.style.display = 'flex';
            } else {
                if (ratingLocation) {
                    ratingLocation.textContent = translated('viewRating.locationMissing', 'Non specificato');
                    ratingLocation.style.opacity = '0.6';
                }
                ratingLocationContainer.style.display = 'flex';
            }
        }

        // Commento
        if (ratingCommentContainer) {
            if (ratingData.review && ratingData.review.trim()) {
                if (ratingComment) {
                    ratingComment.textContent = ratingData.review;
                }
                ratingCommentContainer.style.display = 'block';
            } else {
                if (ratingComment) {
                    ratingComment.textContent = translated('viewRating.noComment', 'Nessun commento aggiunto');
                }
                ratingCommentContainer.style.display = 'block';
                ratingComment.style.opacity = '0.6';
                ratingComment.style.fontStyle = 'normal';
            }
        }

        // Setup listeners
        this.setupViewRatingListeners(movie, ratingData);

        // CineClub tags: reset then load asynchronously
        this._cineclubBadgeData = null;
        const tagWatched = document.getElementById('view-rating-tag-watched');
        const tagAvg = document.getElementById('view-rating-tag-avg');
        if (tagWatched) tagWatched.style.display = 'none';
        if (tagAvg) tagAvg.style.display = 'none';
        if (window.cineclubMembership && window.cineclubMembership.isMember && movie.id) {
            this._loadCineclubTags(movie.id);
        }

        // Mostra il modal
        modal.classList.add('show');
        activateModalAccessibility(modal, '.modal-close');
        document.body.style.overflow = 'hidden';
    },

/**
     * Format a rating number preserving 0.25-step precision without trailing zeros.
     * Examples: 9 → "9.0", 9.25 → "9.25", 9.5 → "9.5", 9.75 → "9.75"
     * @param {number|string} val
     * @returns {string}
     */
    _formatRating(val) {
        if (val === null || val === undefined || val === '') return 'N/A';
        const n = Number(val);
        if (!Number.isFinite(n)) return 'N/A';
        if (n % 1 === 0) return n.toFixed(1);
        return n.toFixed(2).replace(/0+$/, '');
    },

setupViewRatingListeners(movie, ratingData) {
        const modal = document.getElementById('view-rating-modal');
        if (!modal) return;
        const closeBtn = modal.querySelector('.modal-close');
        const editBtn = document.getElementById('view-rating-edit');
        const backdrop = modal.querySelector('.modal-backdrop');

        modal._viewRatingListenerController?.abort();
        const controller = new AbortController();
        modal._viewRatingListenerController = controller;
        const listenerOptions = { signal: controller.signal };

        // Close modal listeners
        const closeModal = () => this.hideViewRatingModal();

        if (closeBtn) {
            closeBtn.addEventListener('click', closeModal, listenerOptions);
        }
        if (backdrop) {
            backdrop.addEventListener('click', closeModal, listenerOptions);
        }

        // Edit button - open watched form with existing data
        if (editBtn) {
            editBtn.addEventListener('click', () => {
                this.hideViewRatingModal();
                // Pre-fill the watched form with existing data e salva riferimento per tornare
                this.editingFromRatingModal = { movie, ratingData };
                this.showWatchedFormWithData(movie, ratingData);
            }, listenerOptions);
        }

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && modal.classList.contains('show')) {
                closeModal();
            }
        }, listenerOptions);
    },

hideViewRatingModal() {
        const modal = document.getElementById('view-rating-modal');
        if (!modal) return;
        modal._viewRatingListenerController?.abort();
        modal._viewRatingListenerController = null;
        modal.classList.remove('show');
        deactivateModalAccessibility(modal);
        document.body.style.overflow = '';
    },

showWatchedFormWithData(movie, existingData, ratingClubId) {
        // Mostra il form watched con i dati esistenti pre-compilati
        this.showWatchedForm(movie, { editing: true, ratingClubId });

        this.setWatchedFormRating(existingData.rating ?? null);
        if (existingData.review) document.getElementById('movie-comment').value = existingData.review;
        if (existingData.watchDate) this.setWatchedDate(this.toWatchDateValue(new Date(existingData.watchDate)));
        if (existingData.platform) document.getElementById('watch-location').value = existingData.platform;
        const saveLabel = document.querySelector('#watched-form-save span');
        if (saveLabel) saveLabel.textContent = window.i18n.t('watchedForm.update');
    },

/**
     * Get cached movie details or fetch from API
     */
    async getCachedMovieDetails(movieId) {
        // Include language in cache key so trailers match selected language
        const currentLang = window.i18n?.getCurrentLanguage() || 'it';
        const cacheKey = `movie_${movieId}_${currentLang}`;
        const cached = this.movieDetailsCache.get(cacheKey);

        if (cached && Date.now() - cached.timestamp < this.movieDetailsCacheExpiry) {
            return cached.data;
        }

        try {
            const movieDetails = await this.api.getMovieDetails(movieId);

            // Cache the result
            this.movieDetailsCache.set(cacheKey, {
                data: movieDetails,
                timestamp: Date.now()
            });

            return movieDetails;
        } catch (error) {
            console.warn(`Failed to get movie details for ${movieId}:`, error);
            return null;
        }
    },

/**
     * Clear movie details cache
     */
    clearMovieDetailsCache() {
        this.movieDetailsCache.clear();
    },

/**
     * Invalidate specific movie from cache (all language variants)
     */
    invalidateMovieCache(movieId) {
        // Clear all language variants
        for (const key of this.movieDetailsCache.keys()) {
            if (key.startsWith(`movie_${movieId}_`)) {
                this.movieDetailsCache.delete(key);
            }
        }
    }
};
