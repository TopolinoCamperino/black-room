// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { movieActionFeatureMethods } from '../src/js/features/movie-actions.js';

function createFeature() {
    return {
        ...movieActionFeatureMethods,
        i18n: { formatDate: vi.fn(() => '11 agosto 2026') },
        getMoviePlaceholder: vi.fn(() => 'placeholder.png'),
        setupViewRatingListeners: vi.fn()
    };
}

beforeEach(() => {
    window.cineclubMembership = undefined;
    document.body.innerHTML = `
        <div id="view-rating-modal" class="modal">
            <div class="modal-backdrop"></div>
            <div class="view-rating-content">
                <button class="modal-close" type="button">Chiudi</button>
                <img id="view-rating-poster">
                <span id="view-rating-title"></span>
                <span id="view-rating-year"></span>
                <span id="view-rating-value"></span>
                <strong id="view-rating-date"></strong>
                <div id="view-rating-location-container"><strong id="view-rating-location"></strong></div>
                <div id="view-rating-comment-container"><div id="view-rating-comment"></div></div>
                <span id="view-rating-tag-watched"></span>
                <span id="view-rating-tag-avg"></span>
                <button id="view-rating-edit" type="button">Modifica</button>
            </div>
        </div>
    `;
});

describe('scheda della valutazione personale', () => {
    it('non trasforma un voto assente in 0.0', () => {
        const feature = createFeature();

        feature.displayRatingModal({
            id: 42,
            title: 'Film senza voto',
            year: 2026,
            posterPath: '/poster.jpg'
        }, {
            rating: null,
            watchDate: null,
            platform: null,
            review: null
        });

        expect(document.getElementById('view-rating-value')?.textContent).toBe('N/A');
        expect(document.getElementById('view-rating-modal')?.classList).toContain('show');
    });

    it('mantiene la precisione a quarti per i voti salvati', () => {
        const feature = createFeature();

        expect(feature._formatRating(9)).toBe('9.0');
        expect(feature._formatRating(9.25)).toBe('9.25');
        expect(feature._formatRating(9.5)).toBe('9.5');
        expect(feature._formatRating(9.75)).toBe('9.75');
    });

    it('formatta la data tramite il servizio i18n senza dipendere dalla feature persone', () => {
        const feature = createFeature();

        feature.displayRatingModal({
            id: 42,
            title: 'Film con data',
            year: 2026,
            posterPath: '/poster.jpg'
        }, {
            rating: 8,
            watchDate: '2026-08-11',
            platform: null,
            review: null
        });

        expect(feature.i18n.formatDate).toHaveBeenCalledWith('2026-08-11');
        expect(document.getElementById('view-rating-date')?.textContent).toBe('11 agosto 2026');
    });

    it('sostituisce i listener a ogni apertura senza duplicare le azioni', () => {
        const feature = {
            ...movieActionFeatureMethods,
            showWatchedFormWithData: vi.fn()
        };
        const firstMovie = { id: 1, title: 'Primo' };
        const secondMovie = { id: 2, title: 'Secondo' };
        const firstRating = { rating: 6 };
        const secondRating = { rating: 9 };

        feature.setupViewRatingListeners(firstMovie, firstRating);
        feature.setupViewRatingListeners(secondMovie, secondRating);
        document.getElementById('view-rating-modal').classList.add('show');
        document.getElementById('view-rating-edit').click();

        expect(feature.showWatchedFormWithData).toHaveBeenCalledOnce();
        expect(feature.showWatchedFormWithData).toHaveBeenCalledWith(secondMovie, secondRating);
    });

    it('rimuove tutti i listener quando il modal viene chiuso', () => {
        const feature = { ...movieActionFeatureMethods };
        const hide = vi.spyOn(feature, 'hideViewRatingModal');
        const modal = document.getElementById('view-rating-modal');

        feature.setupViewRatingListeners({ id: 1 }, { rating: 8 });
        modal.classList.add('show');
        document.querySelector('#view-rating-modal .modal-backdrop').click();
        expect(hide).toHaveBeenCalledOnce();

        hide.mockClear();
        modal.classList.add('show');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(hide).not.toHaveBeenCalled();
    });
});
