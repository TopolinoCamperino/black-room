// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/app/features/movies/render-movie-cards.ts', () => ({
    clearMovieCards: vi.fn(container => { container.innerHTML = ''; }),
    renderMovieCards: vi.fn(container => { container.innerHTML = '<article class="movie-card"></article>'; })
}));

import { renderMovieCards } from '../src/app/features/movies/render-movie-cards.ts';
import { movieActionFeatureMethods } from '../src/js/features/movie-actions.js';

beforeEach(() => {
    document.body.innerHTML = '<div id="recent-movies"></div>';
    window.i18n = undefined;
});

describe('rendering delle griglie film', () => {
    it('risolve solo dopo il frame che ha aggiornato il DOM', async () => {
        let renderFrame;
        vi.stubGlobal('requestAnimationFrame', callback => {
            renderFrame = callback;
            return 1;
        });
        const feature = {
            ...movieActionFeatureMethods,
            i18n: { t: () => 'Caricamento...' },
            setupMovieCardListeners: vi.fn(),
            updateHomeMovieButtonStates: vi.fn()
        };
        let completed = false;

        const pending = feature.renderMovieGrid('recent-movies', [{ id: 550 }])
            .then(() => { completed = true; });
        await Promise.resolve();
        expect(completed).toBe(false);
        expect(renderMovieCards).not.toHaveBeenCalled();

        renderFrame();
        await pending;
        expect(completed).toBe(true);
        expect(renderMovieCards).toHaveBeenCalledOnce();
        expect(document.querySelector('.movie-card')).not.toBeNull();
    });
});
