// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import { movieActionFeatureMethods } from '../src/js/features/movie-actions.js';

describe('bridge globale delle azioni film', () => {
    it('registra ricerca e azioni modali indipendentemente dai listener della shell', async () => {
        document.body.innerHTML = '<div id="movie-grid"></div>';
        const feature = {
            ...movieActionFeatureMethods,
            coreEventListenersSetup: true,
            movieActionEventListenersSetup: false,
            showMovieDetail: vi.fn(),
            showPersonDetail: vi.fn(),
            showSavedRating: vi.fn().mockResolvedValue(undefined),
            setupWatchedFormListeners: vi.fn()
        };

        feature.setupMovieCardListeners(document.getElementById('movie-grid'));
        window.dispatchEvent(new CustomEvent('movieSelected', {
            detail: { movieId: 550 }
        }));
        window.dispatchEvent(new CustomEvent('personSelected', {
            detail: { personId: 287 }
        }));
        window.dispatchEvent(new CustomEvent('movieAction', {
            detail: { movieId: 550, action: 'view-rating' }
        }));

        expect(feature.showMovieDetail).toHaveBeenCalledWith(550);
        expect(feature.showPersonDetail).toHaveBeenCalledWith(287);
        await vi.waitFor(() => expect(feature.showSavedRating).toHaveBeenCalledWith(550));
        expect(feature.setupWatchedFormListeners).toHaveBeenCalledOnce();

        feature.setupMovieCardListeners(document.getElementById('movie-grid'));
        expect(feature.movieActionEventListenersSetup).toBe(true);
        expect(feature.setupWatchedFormListeners).toHaveBeenCalledOnce();
    });
});
