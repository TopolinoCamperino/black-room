import { appDataLayer } from '../../app/data/app-data-layer.ts';
import { legacyI18n, posterUrl, translate } from '../../app/features/movies/movie-format.ts';
import { activateModalAccessibility, deactivateModalAccessibility, isTopModalAccessibility } from '../utils/modal-accessibility.js';
import '../../styles/redesign/random-movie.css';

let nextRequestId = 0;
const overlayState = new WeakMap();
const TICKET_FLIGHT_DURATION = 560;

function getOverlay() {
    return document.getElementById('random-movie-overlay');
}

function element(id) {
    return document.getElementById(id);
}

function setHidden(target, hidden) {
    if (target) target.hidden = hidden;
}

function isCurrentRequest(overlay, requestId) {
    const state = overlayState.get(overlay);
    return !!state && state.requestId === requestId && !overlay.hidden;
}

function usableSummary(movie) {
    return !!movie && movie.id != null && typeof movie.title === 'string' && movie.title.trim().length > 0;
}

function validCandidates(candidates) {
    return Array.isArray(candidates) ? candidates.filter(usableSummary) : [];
}

function clearDraw(state) {
    if (!state?.animation) return;
    state.animation.onfinish = null;
    state.animation.cancel();
    state.animation = null;
}

function prefersStaticTicket() {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        || document.documentElement.classList.contains('low-performance-mode');
}

function showTicket(overlay, state) {
    setHidden(element('random-loading'), true);
    setHidden(element('random-movie-feedback'), true);
    setHidden(element('random-movie-content'), false);
    overlay.dataset.drawState = 'revealed';

    const origin = state.origin;
    state.origin = null;
    const card = overlay.querySelector('.random-movie-card');
    if (!origin || prefersStaticTicket() || !card?.animate || !origin.width || !origin.height) return;

    const destination = card.getBoundingClientRect();
    if (!destination.width || !destination.height) return;
    const centerX = destination.left + destination.width / 2;
    const centerY = destination.top + destination.height / 2;
    const x = origin.left + origin.width / 2 - centerX;
    const y = origin.top + origin.height / 2 - centerY;
    overlay.dataset.drawState = 'flying';
    state.animation = card.animate([
        { transform: `translate(${x}px, ${y}px) scale(${origin.width / destination.width}, ${origin.height / destination.height})` },
        { transform: 'none' }
    ], { duration: TICKET_FLIGHT_DURATION, easing: 'cubic-bezier(.22,.72,.25,1)' });
    state.animation.onfinish = () => {
        state.animation = null;
        overlay.dataset.drawState = 'revealed';
    };
}

export const randomMovieFeatureMethods = {
    async showRandomWatchlistMovie(selectedMovie = null, excludedId = null, origin = null, replay = null) {
        let lastPickedId = selectedMovie?.id ?? excludedId;
        const retry = () => this.showRandomWatchlistMovie(selectedMovie, excludedId, null, replay);
        const requestId = this.showRandomLoadingOverlay({
            origin,
            replay,
            onRetry: retry,
            onReroll: nextOrigin => this.showRandomWatchlistMovie(null, lastPickedId, nextOrigin, replay)
        });
        const overlay = getOverlay();
        if (!overlay || requestId == null) return;

        try {
            const movies = await appDataLayer.movies.list('watchlist');
            if (!isCurrentRequest(overlay, requestId)) return;
            const candidates = validCandidates(movies);
            if (candidates.length === 0) {
                this.showRandomFeedback('empty', requestId);
                return;
            }

            const selectedInPool = usableSummary(selectedMovie)
                ? candidates.find(item => String(item.id) === String(selectedMovie.id))
                : null;
            let movie = selectedInPool;
            if (!movie) {
                const eligible = candidates.length > 1 && excludedId != null
                    ? candidates.filter(item => String(item.id) !== String(excludedId))
                    : candidates;
                movie = eligible[Math.floor(Math.random() * eligible.length)];
            }
            if (!usableSummary(movie)) throw new Error('Dati film non validi');
            lastPickedId = movie.id;
            await this.revealRandomMovie(movie, requestId);
        } catch (error) {
            if (!isCurrentRequest(overlay, requestId)) return;
            if (usableSummary(selectedMovie)) {
                await this.revealRandomMovie(selectedMovie, requestId);
                return;
            }
            console.error('Error showing random watchlist movie:', error);
            this.showRandomFeedback('error', requestId);
        }
    },

    showRandomLoadingOverlay(options = {}) {
        const overlay = getOverlay();
        if (!overlay) return null;
        const priorState = overlayState.get(overlay);
        clearDraw(priorState);
        priorState?.controller?.abort();
        const requestId = ++nextRequestId;
        const savedOverflow = priorState?.savedOverflow ?? document.body.style.overflow;
        const state = {
            requestId,
            options: {
                sourceLabel: options.sourceLabel || translate('randomMovie.watchlistSource', 'Dalla tua lista Da Vedere'),
                replay: options.replay,
                localizeMovies: options.localizeMovies,
                onReroll: options.onReroll,
                onRetry: options.onRetry
            },
            origin: options.origin,
            savedOverflow,
            controller: null,
            animation: null
        };
        overlayState.set(overlay, state);
        const source = element('random-movie-source');
        if (source) source.textContent = state.options.sourceLabel;
        const loading = element('random-loading');
        if (loading) loading.hidden = false;
        setHidden(element('random-movie-content'), true);
        setHidden(element('random-movie-feedback'), true);
        setHidden(overlay.querySelector('.random-again-btn'), true);
        setHidden(element('random-retry'), true);
        overlay.dataset.drawState = 'loading';
        const poster = element('random-poster');
        if (poster) {
            poster.onerror = null;
            poster.removeAttribute('src');
            poster.alt = '';
            poster.hidden = false;
        }
        setHidden(element('random-poster-fallback'), true);
        overlay.hidden = false;
        overlay.classList.add('show');
        overlay.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        this.setupLoadingOverlayListeners();
        activateModalAccessibility(overlay.querySelector('.random-movie-card') || overlay, '.random-close-btn');
        return requestId;
    },

    async revealRandomMovie(movie, requestId = null) {
        const overlay = getOverlay();
        const state = overlay && overlayState.get(overlay);
        const activeRequestId = requestId ?? state?.requestId;
        if (!overlay || activeRequestId == null || !isCurrentRequest(overlay, activeRequestId) || !usableSummary(movie)) return;
        const language = legacyI18n()?.getCurrentLanguage?.() ?? 'it';
        let metadata;
        try {
            const patches = state.options.localizeMovies
                ? await state.options.localizeMovies([movie], language)
                : await appDataLayer.movies.localizeMetadata([movie], language);
            [metadata] = patches;
        } catch {
            // The stored film remains usable if the translation service is unavailable.
        }
        if (!isCurrentRequest(overlay, activeRequestId)) return;

        const title = metadata?.title ?? movie.title;
        const posterPath = metadata?.posterPath ?? movie.posterPath;
        const meta = element('random-meta');
        if (meta) {
            const year = movie.year ?? movie.releaseDate?.match(/^\d{4}/)?.[0];
            meta.textContent = [year, movie.director].filter(Boolean).join(' · ');
            meta.hidden = !meta.textContent;
        }
        const titleEl = element('random-title');
        if (titleEl) titleEl.textContent = title;
        const poster = element('random-poster');
        const fallback = element('random-poster-fallback');
        if (poster) {
            poster.alt = title ? translate('randomMovie.posterAlt', 'Locandina di {{title}}', { title }) : '';
            poster.onerror = () => {
                if (!isCurrentRequest(overlay, activeRequestId)) return;
                poster.hidden = true;
                setHidden(fallback, false);
            };
            if (posterPath) {
                poster.src = posterUrl(posterPath);
                setHidden(poster, false);
                setHidden(fallback, true);
            } else {
                poster.removeAttribute('src');
                setHidden(poster, true);
                setHidden(fallback, false);
            }
        }
        setHidden(overlay.querySelector('.random-again-btn'), typeof state.options.onReroll !== 'function');
        this.setupRandomOverlayListeners(movie);
        showTicket(overlay, state);
    },

    showRandomFeedback(kind, requestId = null) {
        const overlay = getOverlay();
        const state = overlay && overlayState.get(overlay);
        const activeRequestId = requestId ?? state?.requestId;
        if (!overlay || activeRequestId == null || !isCurrentRequest(overlay, activeRequestId)) return;
        clearDraw(state);
        const empty = kind === 'empty';
        const title = element('random-feedback-title');
        const copy = element('random-feedback-copy');
        if (title) title.textContent = translate(empty ? 'randomMovie.emptyTitle' : 'randomMovie.errorTitle', empty ? 'La lista è vuota' : 'Impossibile caricare il film');
        if (copy) copy.textContent = translate(empty ? 'randomMovie.emptyHint' : 'randomMovie.errorHint', empty ? 'Aggiungi un film alla lista Da Vedere e riprova.' : 'Controlla la connessione e riprova.');
        setHidden(element('random-loading'), true);
        setHidden(element('random-movie-content'), true);
        setHidden(element('random-movie-feedback'), false);
        setHidden(element('random-retry'), empty || typeof state.options.onRetry !== 'function');
        overlay.dataset.drawState = 'feedback';
        this.setupRandomOverlayListeners();
    },

    setupLoadingOverlayListeners() {
        this.setupRandomOverlayListeners();
    },

    setupRandomOverlayListeners(movie = null) {
        const overlay = getOverlay();
        const state = overlay && overlayState.get(overlay);
        if (!overlay || !state) return;
        state.controller?.abort();
        const controller = new AbortController();
        state.controller = controller;
        const listenerOptions = { signal: controller.signal };
        overlay.querySelector('.random-close-btn')?.addEventListener('click', () => this.hideRandomOverlay(), listenerOptions);
        overlay.querySelector('.random-overlay-backdrop')?.addEventListener('click', () => this.hideRandomOverlay(), listenerOptions);
        overlay.querySelector('.view-details-btn')?.addEventListener('click', () => {
            if (!movie) return;
            const movieId = movie.id;
            this.hideRandomOverlay();
            this.showMovieDetail(movieId);
        }, listenerOptions);
        overlay.querySelector('.random-again-btn')?.addEventListener('click', async event => {
            const { onReroll, replay } = state.options;
            if (!onReroll) return;
            if (!replay || event.detail === 0 || prefersStaticTicket()) {
                onReroll();
                return;
            }
            this.hideRandomOverlay();
            const requestAfterClose = nextRequestId;
            const origin = await replay();
            if (origin && nextRequestId === requestAfterClose) onReroll(origin);
        }, listenerOptions);
        element('random-retry')?.addEventListener('click', () => state.options.onRetry?.(), listenerOptions);
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && !overlay.hidden && (isTopModalAccessibility(overlay.querySelector('.random-movie-card')) || isTopModalAccessibility(overlay))) {
                this.hideRandomOverlay();
            }
        }, listenerOptions);
    },

    hideRandomOverlay() {
        const overlay = getOverlay();
        if (!overlay) return;
        const state = overlayState.get(overlay);
        if (!state) return;
        state.requestId = ++nextRequestId;
        clearDraw(state);
        state.controller?.abort();
        overlay.classList.remove('show');
        overlay.hidden = true;
        overlay.setAttribute('aria-hidden', 'true');
        deactivateModalAccessibility(overlay.querySelector('.random-movie-card') || overlay);
        document.body.style.overflow = state.savedOverflow ?? '';
        overlayState.delete(overlay);
        setHidden(element('random-loading'), false);
        setHidden(element('random-movie-content'), true);
        setHidden(element('random-movie-feedback'), true);
        setHidden(overlay.querySelector('.random-again-btn'), true);
        setHidden(element('random-retry'), true);
        const poster = element('random-poster');
        if (poster) {
            poster.onerror = null;
            poster.removeAttribute('src');
            poster.hidden = false;
        }
        setHidden(element('random-poster-fallback'), true);
    }
};
