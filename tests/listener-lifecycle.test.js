// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DirectorCard } from '../src/js/components/directorCard.js';
import { homeFeatureMethods } from '../src/js/features/home.js';
import { movieActionFeatureMethods } from '../src/js/features/movie-actions.js';

beforeEach(() => {
    document.body.innerHTML = '';
});

afterEach(() => {
    const modal = document.getElementById('director-modal');
    if (modal?._directorModalEscHandler) {
        document.removeEventListener('keydown', modal._directorModalEscHandler);
    }
});

describe('ciclo di vita dei listener', () => {
    it('sincronizza bordo, azione e aria-pressed quando il bridge cambia stato del film', () => {
        document.body.innerHTML = `<div class="movie-card">
            <button class="action-btn watchlist-btn" data-action="watchlist"></button>
            <button class="action-btn watched-btn" data-action="watched"></button>
        </div>`;
        const card = document.querySelector('.movie-card');
        const feature = { ...movieActionFeatureMethods };
        for (const status of ['watched', 'watchlist', null]) {
            feature.updateMovieCardButtonState(card, status);
            expect(card.getAttribute('data-status')).toBe(status);
            for (const button of card.querySelectorAll('button')) {
                const active = button.dataset.action === status;
                expect(button.classList.contains('active')).toBe(active);
                expect(button.getAttribute('aria-pressed')).toBe(String(active));
            }
        }
    });

    it('apre una scheda regista una sola volta dopo setup ripetuti e rerender', () => {
        document.body.innerHTML = '<div id="top-directors"><button class="director-card" data-director-id="287">Regista</button></div>';
        const feature = { ...homeFeatureMethods, showPersonDetail: vi.fn() };
        const container = document.getElementById('top-directors');

        feature.setupDirectorCardListeners(container);
        feature.setupDirectorCardListeners(container);
        container.innerHTML = '<button class="director-card" data-director-id="287">Regista aggiornato</button>';
        container.querySelector('.director-card').click();

        expect(feature.showPersonDetail).toHaveBeenCalledOnce();
        expect(feature.showPersonDetail).toHaveBeenCalledWith('287');
    });

    it('collega i filtri a tema una sola volta e ripristina la popolarità come prima scelta', async () => {
        document.body.innerHTML = `
            <div id="directors-sort-host"></div>
            <div id="directors-era-host"></div>
            <button id="directors-reset-filters">Reset</button>
        `;
        const feature = {
            ...homeFeatureMethods,
            renderDirectorsWithFilters: vi.fn(),
            showNotification: vi.fn()
        };

        feature.setupHomeFilters();
        feature.setupHomeFilters();
        const options = [...document.querySelectorAll('#directors-sort-options button')];
        expect(options[0].dataset.value).toBe('popularity');
        expect(options[0].getAttribute('aria-pressed')).toBe('true');
        document.getElementById('directors-sort').click();
        options[1].click();
        document.getElementById('directors-era').click();
        document.querySelector('#directors-era-options [data-value="modern"]').click();
        expect(feature.homeFilters.directors).toBe('alphabetical');
        expect(feature.homeFilters.era).toBe('modern');
        expect(feature.renderDirectorsWithFilters).toHaveBeenCalledTimes(2);

        document.getElementById('directors-reset-filters').click();
        await Promise.resolve();
        expect(feature.homeFilters.directors).toBe('popularity');
        expect(feature.homeFilters.era).toBe('all');
        expect(options[0].getAttribute('aria-pressed')).toBe('true');
        expect(feature.renderDirectorsWithFilters).toHaveBeenCalledTimes(3);
        expect(feature.showNotification).toHaveBeenCalledOnce();
    });

    it('mantiene un solo listener Escape per il modal regista', () => {
        document.body.innerHTML = `
            <div id="director-modal" class="show">
                <div class="modal-backdrop"></div>
                <div id="director-modal-movies-grid"></div>
            </div>
        `;
        const modal = document.getElementById('director-modal');
        const removeClass = vi.spyOn(modal.classList, 'remove');

        DirectorCard.setupDirectorModalEventListeners();
        DirectorCard.setupDirectorModalEventListeners();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

        expect(removeClass).toHaveBeenCalledOnce();
        expect(removeClass).toHaveBeenCalledWith('show');
    });

    it('rimuove i listener dell’overlay casuale da ogni percorso di chiusura', () => {
        document.body.innerHTML = `
            <div id="random-movie-overlay" hidden aria-hidden="true">
                <button class="random-close-btn"></button>
                <div class="random-overlay-backdrop"></div>
                <button class="view-details-btn"></button>
                <button class="random-again-btn"></button>
                <button id="random-retry"></button>
                <div id="random-movie-content" hidden></div>
                <div id="random-movie-feedback" hidden></div>
                <div id="random-loading"></div>
            </div>
        `;
        const feature = { ...movieActionFeatureMethods, showMovieDetail: vi.fn() };
        const overlay = document.getElementById('random-movie-overlay');

        feature.showRandomLoadingOverlay();
        overlay.querySelector('.random-close-btn').click();
        feature.showRandomLoadingOverlay();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

        expect(overlay.hidden).toBe(true);
        expect(feature.showMovieDetail).not.toHaveBeenCalled();
    });
});
