import { appDataLayer } from '../../app/data/app-data-layer.ts';
import { gridPosterUrl, posterUrl, translate } from '../../app/features/movies/movie-format.ts';
import { activateModalAccessibility, deactivateModalAccessibility, isTopModalAccessibility } from '../utils/modal-accessibility.js';
import '../../styles/redesign/random-movie.css';

let nextRequestId = 0;
const overlayState = new WeakMap();
const REEL_DURATION = 2200;
const REEL_ITEMS = 24;
const WINNER_INDEX = 20;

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
    if (!state) return;
    if (state.finishTimer != null) clearTimeout(state.finishTimer);
    state.finishTimer = null;
    if (state.animation) {
        state.animation.onfinish = null;
        state.animation.cancel();
        state.animation = null;
    }
    state.finishDraw = null;
}

function resetReel() {
    const track = element('random-reel-track');
    if (!track) return;
    track.getAnimations?.().forEach(animation => animation.cancel());
    track.replaceChildren();
    track.style.transform = '';
    track.style.willChange = '';
}

function createReelItem(movie, index) {
    const item = document.createElement('div');
    item.className = 'random-reel-item';
    item.setAttribute('aria-hidden', 'true');
    if (movie?.posterPath) {
        const image = document.createElement('img');
        image.alt = '';
        image.draggable = false;
        image.src = gridPosterUrl(movie.posterPath);
        image.onerror = () => {
            image.remove();
            const icon = document.createElement('i');
            icon.className = 'fas fa-film';
            icon.setAttribute('aria-hidden', 'true');
            item.append(icon);
        };
        item.append(image);
    } else {
        const icon = document.createElement('i');
        icon.className = 'fas fa-film';
        icon.setAttribute('aria-hidden', 'true');
        item.append(icon);
    }
    item.dataset.reelIndex = String(index);
    return item;
}

function populateReel(candidates, winner) {
    const track = element('random-reel-track');
    if (!track) return null;
    resetReel();
    const moviesById = new Map(candidates.map(movie => [String(movie.id), movie]));
    moviesById.set(String(winner.id), winner);
    const pool = [...moviesById.values()];
    const winnerOffset = pool.findIndex(movie => String(movie.id) === String(winner.id));
    // Anchor the cycle on the winner instead of replacing a cell next to the same film.
    const start = (winnerOffset + pool.length - WINNER_INDEX % pool.length) % pool.length;
    const cells = Array.from({ length: REEL_ITEMS }, (_, index) => pool[(start + index) % pool.length]);
    const items = cells.map(createReelItem);
    track.append(...items);
    return { track, items, winnerItem: items[WINNER_INDEX] };
}

function revealResult(overlay, requestId) {
    const state = overlayState.get(overlay);
    if (!state || !isCurrentRequest(overlay, requestId) || !state.movie) return;
    const track = element('random-reel-track');
    const restingTransform = state.restingTransform;
    const skipWasFocused = document.activeElement === element('random-skip-btn');
    clearDraw(state);
    if (track && restingTransform) track.style.transform = restingTransform;
    setHidden(element('random-loading'), true);
    setHidden(element('random-movie-feedback'), true);
    setHidden(element('random-movie-content'), false);
    setHidden(element('random-skip-btn'), true);
    overlay.dataset.drawState = 'revealed';
    if (skipWasFocused) {
        const reroll = overlay.querySelector('.random-again-btn');
        (reroll && !reroll.hidden ? reroll : overlay.querySelector('.view-details-btn'))?.focus();
    }
}

function startReel(overlay, requestId, movie) {
    const state = overlayState.get(overlay);
    if (!state || !isCurrentRequest(overlay, requestId)) return;
    state.movie = movie;
    const reel = populateReel(state.candidates, movie);
    if (!reel) {
        revealResult(overlay, requestId);
        return;
    }
    const windowEl = document.querySelector('.random-reel-window');
    const first = reel.items[0];
    const winner = reel.winnerItem;
    const computed = getComputedStyle(reel.track);
    const gap = Number.parseFloat(computed.columnGap || computed.gap) || 16;
    const measuredWidth = first.getBoundingClientRect().width;
    const itemWidth = measuredWidth || 176;
    const viewportWidth = windowEl?.clientWidth || 760;
    const startX = viewportWidth / 2 - itemWidth / 2;
    const winnerPosition = winner.getBoundingClientRect().left - reel.track.getBoundingClientRect().left;
    const endX = viewportWidth / 2 - itemWidth / 2 - (winnerPosition || WINNER_INDEX * (itemWidth + gap));
    const ease = getComputedStyle(overlay).getPropertyValue('--ease-out').trim() || 'cubic-bezier(.22,1,.36,1)';
    reel.track.style.willChange = 'transform';
    reel.track.style.transform = `translateX(${startX}px)`;
    setHidden(element('random-skip-btn'), false);
    overlay.dataset.drawState = 'spinning';
    state.restingTransform = `translateX(${endX}px)`;
    state.finishDraw = () => revealResult(overlay, requestId);
    if (typeof reel.track.animate === 'function') {
        state.animation = reel.track.animate([
            { transform: `translateX(${startX}px)` },
            { transform: `translateX(${endX}px)` }
        ], { duration: REEL_DURATION, easing: ease, fill: 'forwards' });
        state.animation.onfinish = () => state.finishDraw?.();
    }
    // WAAPI can fail to dispatch finish in background tabs or lightweight DOM implementations.
    state.finishTimer = setTimeout(() => state.finishDraw?.(), REEL_DURATION + 80);
}

export const randomMovieFeatureMethods = {
    async showRandomWatchlistMovie(selectedMovie = null, excludedId = null) {
        let lastPickedId = selectedMovie?.id ?? excludedId;
        const retry = () => this.showRandomWatchlistMovie(selectedMovie, excludedId);
        const requestId = this.showRandomLoadingOverlay({
            onRetry: retry,
            onReroll: () => this.showRandomWatchlistMovie(null, lastPickedId)
        });
        const overlay = getOverlay();
        if (!overlay || requestId == null) return;

        try {
            const movies = await appDataLayer.movies.list('watchlist');
            if (!isCurrentRequest(overlay, requestId)) return;
            const candidates = validCandidates(movies);
            this.setRandomDrawCandidates(candidates, requestId);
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
            this.revealRandomMovie(movie, requestId);
        } catch (error) {
            if (!isCurrentRequest(overlay, requestId)) return;
            if (usableSummary(selectedMovie)) {
                this.setRandomDrawCandidates([selectedMovie], requestId);
                this.revealRandomMovie(selectedMovie, requestId);
                return;
            }
            console.error('Error showing random watchlist movie:', error);
            this.showRandomFeedback('error', requestId);
        }
    },

    setRandomDrawCandidates(candidates, requestId = null) {
        const overlay = getOverlay();
        const state = overlay && overlayState.get(overlay);
        const activeRequestId = requestId ?? state?.requestId;
        if (!overlay || activeRequestId == null || !isCurrentRequest(overlay, activeRequestId)) return;
        state.candidates = validCandidates(candidates);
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
                onReroll: options.onReroll,
                onRetry: options.onRetry
            },
            candidates: validCandidates(options.candidates),
            savedOverflow,
            controller: null,
            animation: null,
            finishTimer: null,
            finishDraw: null,
            movie: null
        };
        overlayState.set(overlay, state);
        const source = element('random-movie-source');
        if (source) source.textContent = state.options.sourceLabel;
        const loading = element('random-loading');
        if (loading) loading.hidden = false;
        setHidden(element('random-movie-content'), true);
        setHidden(element('random-movie-feedback'), true);
        setHidden(element('random-skip-btn'), true);
        setHidden(overlay.querySelector('.random-again-btn'), true);
        setHidden(element('random-retry'), true);
        resetReel();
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

    revealRandomMovie(movie, requestId = null) {
        const overlay = getOverlay();
        const state = overlay && overlayState.get(overlay);
        const activeRequestId = requestId ?? state?.requestId;
        if (!overlay || activeRequestId == null || !isCurrentRequest(overlay, activeRequestId) || !usableSummary(movie)) return;
        const title = movie.title;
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
            if (movie.posterPath) {
                poster.src = posterUrl(movie.posterPath);
                setHidden(poster, false);
                setHidden(fallback, true);
            } else {
                poster.removeAttribute('src');
                setHidden(poster, true);
                setHidden(fallback, false);
            }
        }
        setHidden(element('random-loading'), false);
        setHidden(element('random-movie-feedback'), true);
        setHidden(element('random-movie-content'), true);
        setHidden(overlay.querySelector('.random-again-btn'), typeof state.options.onReroll !== 'function');
        this.setupRandomOverlayListeners(movie);
        startReel(overlay, activeRequestId, movie);
    },

    showRandomFeedback(kind, requestId = null) {
        const overlay = getOverlay();
        const state = overlay && overlayState.get(overlay);
        const activeRequestId = requestId ?? state?.requestId;
        if (!overlay || activeRequestId == null || !isCurrentRequest(overlay, activeRequestId)) return;
        clearDraw(state);
        resetReel();
        const empty = kind === 'empty';
        const title = element('random-feedback-title');
        const copy = element('random-feedback-copy');
        if (title) title.textContent = translate(empty ? 'randomMovie.emptyTitle' : 'randomMovie.errorTitle', empty ? 'La lista è vuota' : 'Impossibile caricare il film');
        if (copy) copy.textContent = translate(empty ? 'randomMovie.emptyHint' : 'randomMovie.errorHint', empty ? 'Aggiungi un film alla lista Da Vedere e riprova.' : 'Controlla la connessione e riprova.');
        setHidden(element('random-loading'), true);
        setHidden(element('random-movie-content'), true);
        setHidden(element('random-movie-feedback'), false);
        setHidden(element('random-skip-btn'), true);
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
        overlay.querySelector('.random-again-btn')?.addEventListener('click', () => state.options.onReroll?.(), listenerOptions);
        element('random-skip-btn')?.addEventListener('click', () => state.finishDraw?.(), listenerOptions);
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
        setHidden(element('random-skip-btn'), true);
        setHidden(overlay.querySelector('.random-again-btn'), true);
        setHidden(element('random-retry'), true);
        resetReel();
        const poster = element('random-poster');
        if (poster) {
            poster.onerror = null;
            poster.removeAttribute('src');
            poster.hidden = false;
        }
        setHidden(element('random-poster-fallback'), true);
    }
};
