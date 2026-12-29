// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { listMovies } = vi.hoisted(() => ({ listMovies: vi.fn() }));
vi.mock('../src/app/data/app-data-layer.ts', () => ({
    appDataLayer: { movies: { list: listMovies } }
}));

import { randomMovieFeatureMethods } from '../src/js/features/random-movie.js';

function movie(id, extra = {}) {
    return { id, title: `Film ${id}`, posterPath: '/poster.jpg', releaseDate: '2024-03-01', runtime: 122, rating: 8.2, overview: 'Una trama breve.', ...extra };
}

function makeFeature(api = {}) {
    return {
        ...randomMovieFeatureMethods,
        api: { getMovieDetails: vi.fn(async id => movie(id)), ...api },
        showMovieDetail: vi.fn()
    };
}

function mountOverlay() {
    const html = readFileSync(resolve(process.cwd(), 'src/index.html'), 'utf8');
    const parser = new DOMParser();
    const root = parser.parseFromString(html, 'text/html').getElementById('random-movie-overlay');
    document.body.innerHTML = '';
    document.body.append(root);
}

async function advanceDraw() {
    await vi.advanceTimersByTimeAsync(2300);
}

beforeEach(() => {
    localStorage.removeItem('blackroom:random-movie:motion');
    mountOverlay();
    document.body.style.overflow = 'clip';
    window.i18n = { t: key => key, formatRuntime: minutes => `${minutes} minuti` };
    listMovies.mockReset();
});

afterEach(() => {
    makeFeature().hideRandomOverlay();
    localStorage.removeItem('blackroom:random-movie:motion');
    vi.useRealTimers();
    document.body.style.overflow = '';
    delete window.i18n;
    delete window.matchMedia;
});

describe('estrazione casuale', () => {
    it('mostra subito il loading e poi solo poster e titolo dopo la rullata', async () => {
        vi.useFakeTimers();
        listMovies.mockResolvedValue([movie(17)]);
        const feature = makeFeature();
        const task = feature.showRandomWatchlistMovie();

        expect(document.getElementById('random-movie-overlay').hidden).toBe(false);
        expect(document.getElementById('random-loading').hidden).toBe(false);
        expect(document.querySelector('.random-skip-btn').hidden).toBe(true);
        await task;

        expect(feature.api.getMovieDetails).not.toHaveBeenCalled();
        expect(document.getElementById('random-title').textContent).toBe('Film 17');
        expect(document.getElementById('random-movie-source').textContent).toBe('Dalla tua lista Da Vedere');
        expect(document.getElementById('random-poster').src).toContain('/poster.jpg');
        expect(document.getElementById('random-movie-content').hidden).toBe(true);
        expect(document.querySelectorAll('.random-reel-item')).toHaveLength(24);
        expect(document.querySelector('.random-skip-btn').hidden).toBe(false);
        expect(document.getElementById('random-reel-track').getAttribute('aria-hidden')).toBe('true');
        expect(document.getElementById('random-meta')).toBeNull();
        expect(document.getElementById('random-overview')).toBeNull();

        await advanceDraw();
        expect(document.getElementById('random-movie-content').hidden).toBe(false);
        expect(document.getElementById('random-loading').hidden).toBe(true);
        expect(document.getElementById('random-movie-overlay').dataset.drawState).toBe('revealed');
    });

    it.each([2, 3, 4, 5, 7])('mantiene il vincitore al centro senza poster adiacenti uguali con pool di %i film', async size => {
        const candidates = Array.from({ length: size }, (_, index) =>
            movie(index + 1, { posterPath: `/poster-${index + 1}.jpg` }));
        const feature = makeFeature();

        for (const winner of candidates) {
            listMovies.mockResolvedValueOnce(candidates);
            await feature.showRandomWatchlistMovie(winner);

            const items = [...document.querySelectorAll('.random-reel-item')];
            expect(items).toHaveLength(24);
            expect(items[20].querySelector('img').src.endsWith(`poster-${winner.id}.jpg`)).toBe(true);
            for (let index = 1; index < items.length; index += 1) {
                expect(items[index].querySelector('img').src).not.toBe(items[index - 1].querySelector('img').src);
            }
            document.querySelector('.random-skip-btn').click();
        }
    });

    it('tratta gli ID numerici e stringa equivalenti come lo stesso film nel reel', async () => {
        const candidates = [
            movie(1, { posterPath: '/same-movie.jpg' }),
            movie('1', { posterPath: '/same-movie.jpg' }),
            movie(2, { posterPath: '/other-movie.jpg' })
        ];
        listMovies.mockResolvedValue(candidates);
        await makeFeature().showRandomWatchlistMovie(candidates[0]);

        const posters = [...document.querySelectorAll('.random-reel-item img')].map(image => image.src);
        for (let index = 1; index < posters.length; index += 1) {
            expect(posters[index]).not.toBe(posters[index - 1]);
        }
        document.querySelector('.random-skip-btn').click();
    });

    it('mostra subito il vincitore con lo skip', async () => {
        vi.useFakeTimers();
        listMovies.mockResolvedValue([movie(18)]);
        const feature = makeFeature();
        await feature.showRandomWatchlistMovie();
        document.querySelector('.random-skip-btn').click();

        expect(document.getElementById('random-movie-content').hidden).toBe(false);
        expect(document.querySelector('.random-skip-btn').hidden).toBe(true);
        expect(document.getElementById('random-movie-overlay').dataset.drawState).toBe('revealed');
        await advanceDraw();
        expect(document.getElementById('random-movie-content').hidden).toBe(false);
    });

    it('esegue sempre la rullata anche con movimento ridotto e una vecchia preferenza disattivata', async () => {
        vi.useFakeTimers();
        window.matchMedia = vi.fn(() => ({ matches: true }));
        localStorage.setItem('blackroom:random-movie:motion', 'disabled');
        listMovies.mockResolvedValue([movie(18)]);
        const feature = makeFeature();
        await feature.showRandomWatchlistMovie();

        expect(document.getElementById('random-motion-control')).toBeNull();
        expect(document.getElementById('random-motion-toggle')).toBeNull();
        expect(document.getElementById('random-movie-overlay').dataset.drawState).toBe('spinning');
        expect(document.getElementById('random-movie-content').hidden).toBe(true);
        expect(document.querySelectorAll('.random-reel-item')).toHaveLength(24);
        expect(document.querySelector('.random-skip-btn').hidden).toBe(false);

        await vi.advanceTimersByTimeAsync(1000);
        expect(document.getElementById('random-movie-content').hidden).toBe(true);
        await advanceDraw();
        expect(document.getElementById('random-movie-content').hidden).toBe(false);
        expect(document.getElementById('random-movie-overlay').dataset.drawState).toBe('revealed');

        feature.hideRandomOverlay();
        await feature.showRandomWatchlistMovie();
        expect(document.getElementById('random-movie-overlay').dataset.drawState).toBe('spinning');
        expect(document.getElementById('random-movie-content').hidden).toBe(true);
        feature.hideRandomOverlay();
        await advanceDraw();
        expect(document.getElementById('random-movie-content').hidden).toBe(true);
    });

    it('mostra il fallback se il poster non si carica', async () => {
        listMovies.mockResolvedValue([movie(18)]);
        await makeFeature().showRandomWatchlistMovie();
        const poster = document.getElementById('random-poster');
        poster.dispatchEvent(new Event('error'));
        expect(poster.hidden).toBe(true);
        expect(document.getElementById('random-poster-fallback').hidden).toBe(false);
    });

    it('non ripete l’ultimo film quando ne resta un altro', async () => {
        vi.useFakeTimers();
        listMovies.mockResolvedValue([movie(1), movie(2)]);
        const feature = makeFeature();
        vi.spyOn(Math, 'random').mockReturnValue(0);
        await feature.showRandomWatchlistMovie();
        expect(document.getElementById('random-title').textContent).toBe('Film 1');
        document.querySelector('.random-again-btn').click();
        await vi.waitFor(() => expect(document.getElementById('random-title').textContent).toBe('Film 2'));
        expect(feature.api.getMovieDetails).not.toHaveBeenCalled();
        vi.restoreAllMocks();
    });

    it('usa il film selezionato solo se è nel pool repository', async () => {
        listMovies.mockResolvedValue([movie(41), movie(42)]);
        const feature = makeFeature();
        await feature.showRandomWatchlistMovie(movie(41));
        expect(listMovies).toHaveBeenCalledWith('watchlist');
        expect(feature.api.getMovieDetails).not.toHaveBeenCalled();
        expect(document.getElementById('random-title').textContent).toBe('Film 41');
    });

    it('usa selectedMovie come fallback solo se il repository fallisce', async () => {
        listMovies.mockRejectedValueOnce(new Error('offline'));
        const feature = makeFeature();
        await feature.showRandomWatchlistMovie(movie(23));
        expect(document.getElementById('random-title').textContent).toBe('Film 23');
        expect(feature.api.getMovieDetails).not.toHaveBeenCalled();
    });

    it('mostra empty/error e retry secondo l’esito del repository', async () => {
        listMovies.mockResolvedValueOnce([]);
        const feature = makeFeature();
        await feature.showRandomWatchlistMovie();
        expect(document.getElementById('random-feedback-title').textContent).toBe('La lista è vuota');
        expect(document.getElementById('random-retry').hidden).toBe(true);

        listMovies.mockRejectedValueOnce(new Error('offline'));
        await feature.showRandomWatchlistMovie();
        expect(document.getElementById('random-feedback-title').textContent).toBe('Impossibile caricare il film');
        expect(document.getElementById('random-retry').hidden).toBe(false);
    });

    it('ignora una risposta repository obsoleta dopo chiusura e riapertura', async () => {
        let resolveFirst;
        listMovies.mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }))
            .mockResolvedValueOnce([movie(33)]);
        const feature = makeFeature();
        const first = feature.showRandomWatchlistMovie();
        await Promise.resolve();
        feature.hideRandomOverlay();
        const current = feature.showRandomWatchlistMovie();
        resolveFirst([movie(32)]);
        await Promise.all([first, current]);
        expect(document.getElementById('random-title').textContent).toBe('Film 33');
    });

    it('cancella animazione e timer alla chiusura e ripristina focus/overflow', async () => {
        vi.useFakeTimers();
        listMovies.mockResolvedValue([movie(31)]);
        const opener = document.createElement('button');
        document.body.prepend(opener);
        opener.focus();
        const feature = makeFeature();
        await feature.showRandomWatchlistMovie();
        expect(document.body.style.overflow).toBe('hidden');
        expect(document.activeElement).toBe(document.querySelector('.random-close-btn'));
        feature.hideRandomOverlay();
        expect(document.body.style.overflow).toBe('clip');
        expect(document.activeElement).toBe(opener);
        await advanceDraw();
        expect(document.getElementById('random-movie-content').hidden).toBe(true);
    });

    it('non modifica altri lock del body se non c’è un overlay casuale attivo', () => {
        document.body.style.overflow = 'hidden';
        const overlay = document.getElementById('random-movie-overlay');
        overlay.hidden = false;
        makeFeature().hideRandomOverlay();

        expect(document.body.style.overflow).toBe('hidden');
        expect(overlay.hidden).toBe(false);
    });
});
