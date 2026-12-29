// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { listMovies, localizeMetadata } = vi.hoisted(() => ({ listMovies: vi.fn(), localizeMetadata: vi.fn() }));
vi.mock('../src/app/data/app-data-layer.ts', () => ({
    appDataLayer: { movies: { list: listMovies, localizeMetadata } }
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

function mockTicketFlight() {
    const origin = new DOMRect(406, 148, 12, 19);
    const card = document.querySelector('.random-movie-card');
    const animation = { cancel: vi.fn(), onfinish: null };
    card.getBoundingClientRect = () => new DOMRect(100, 160, 400, 240);
    card.animate = vi.fn(() => animation);
    return { origin, card, animation };
}

beforeEach(() => {
    mountOverlay();
    document.body.style.overflow = 'clip';
    window.i18n = { t: key => key, formatRuntime: minutes => `${minutes} minuti` };
    listMovies.mockReset();
    localizeMetadata.mockReset().mockResolvedValue([]);
});

afterEach(() => {
    makeFeature().hideRandomOverlay();
    vi.useRealTimers();
    document.body.style.overflow = '';
    delete window.i18n;
    delete window.matchMedia;
});

describe('estrazione casuale', () => {
    it('mostra il caricamento e poi il biglietto con film, poster e metadati', async () => {
        listMovies.mockResolvedValue([movie(17, { director: 'Regista' })]);
        const feature = makeFeature();
        const task = feature.showRandomWatchlistMovie();

        expect(document.getElementById('random-movie-overlay').hidden).toBe(false);
        expect(document.getElementById('random-loading').hidden).toBe(false);
        await task;

        expect(feature.api.getMovieDetails).not.toHaveBeenCalled();
        expect(document.getElementById('random-title').textContent).toBe('Film 17');
        expect(document.getElementById('random-meta').textContent).toBe('2024 · Regista');
        expect(document.getElementById('random-movie-source').textContent).toBe('Dalla tua lista Da Vedere');
        expect(document.getElementById('random-poster').src).toContain('/poster.jpg');
        expect(document.getElementById('random-movie-content').hidden).toBe(false);
        expect(document.getElementById('random-loading').hidden).toBe(true);
        expect(document.getElementById('random-movie-overlay').dataset.drawState).toBe('revealed');
    });

    it('porta il biglietto intero direttamente dal robottino al centro', async () => {
        const { origin, card, animation } = mockTicketFlight();
        listMovies.mockResolvedValue([movie(17)]);
        await makeFeature().showRandomWatchlistMovie(null, null, origin);

        expect(card.animate).toHaveBeenCalledExactlyOnceWith([
            { transform: 'translate(112px, -122.5px) scale(0.03, 0.07916666666666666)' },
            { transform: 'none' }
        ], expect.objectContaining({ duration: 560 }));
        const overlay = document.getElementById('random-movie-overlay');
        expect(overlay.dataset.drawState).toBe('flying');
        animation.onfinish();
        expect(overlay.dataset.drawState).toBe('revealed');
    });

    it('mostra il risultato senza spostamento con Movimento ridotto', async () => {
        const { origin, card } = mockTicketFlight();
        window.matchMedia = vi.fn(() => ({ matches: true }));
        listMovies.mockResolvedValue([movie(18)]);
        await makeFeature().showRandomWatchlistMovie(null, null, origin);
        expect(card.animate).not.toHaveBeenCalled();
        expect(document.getElementById('random-movie-content').hidden).toBe(false);
        expect(document.getElementById('random-movie-overlay').dataset.drawState).toBe('revealed');
    });

    it('mostra il fallback se il poster non si carica', async () => {
        listMovies.mockResolvedValue([movie(18)]);
        await makeFeature().showRandomWatchlistMovie();
        const poster = document.getElementById('random-poster');
        poster.dispatchEvent(new Event('error'));
        expect(poster.hidden).toBe(true);
        expect(document.getElementById('random-poster-fallback').hidden).toBe(false);
    });

    it('usa titolo e poster inglesi per il film già scelto', async () => {
        const film = movie(21, { title: 'The Rip - Soldi sporchi' });
        window.i18n.getCurrentLanguage = () => 'en';
        listMovies.mockResolvedValue([film]);
        localizeMetadata.mockResolvedValue([{ id: 21, title: 'The Rip', posterPath: '/english.jpg' }]);
        const feature = makeFeature();
        await feature.showRandomWatchlistMovie(film);

        expect(localizeMetadata).toHaveBeenCalledExactlyOnceWith([film], 'en');
        expect(document.getElementById('random-title').textContent).toBe('The Rip');
        expect(document.getElementById('random-poster').src).toContain('/english.jpg');
        document.querySelector('.view-details-btn').click();
        expect(feature.showMovieDetail).toHaveBeenCalledExactlyOnceWith(21);
    });

    it('ignora una traduzione completata dopo una nuova estrazione', async () => {
        let finishFirst;
        listMovies.mockResolvedValueOnce([movie(1)]).mockResolvedValueOnce([movie(2)]);
        localizeMetadata.mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }));
        const feature = makeFeature();
        const first = feature.showRandomWatchlistMovie();
        await vi.waitFor(() => expect(localizeMetadata).toHaveBeenCalledOnce());

        feature.hideRandomOverlay();
        await feature.showRandomWatchlistMovie();
        finishFirst([{ id: 1, title: 'Old result' }]);
        await first;
        expect(document.getElementById('random-title').textContent).toBe('Film 2');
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

    it('fa uscire un nuovo biglietto e lo anima dopo aver premuto il pulsante di nuova estrazione', async () => {
        const { origin, card } = mockTicketFlight();
        let finishPrinting;
        const replay = vi.fn(() => new Promise(resolve => { finishPrinting = resolve; }));
        listMovies.mockResolvedValue([movie(1), movie(2)]);
        const feature = makeFeature();
        await feature.showRandomWatchlistMovie(movie(1), null, null, replay);
        document.querySelector('.random-again-btn').dispatchEvent(new MouseEvent('click', { detail: 1 }));

        expect(document.getElementById('random-movie-overlay').hidden).toBe(true);
        expect(replay).toHaveBeenCalledOnce();
        expect(listMovies).toHaveBeenCalledTimes(1);

        finishPrinting(origin);
        await vi.waitFor(() => expect(document.getElementById('random-title').textContent).toBe('Film 2'));
        expect(card.animate).toHaveBeenCalledOnce();
        expect(document.getElementById('random-movie-overlay').dataset.drawState).toBe('flying');
    });

    it('non fa ripartire il robottino con Movimento ridotto', async () => {
        window.matchMedia = vi.fn(() => ({ matches: true }));
        const replay = vi.fn();
        listMovies.mockResolvedValue([movie(1), movie(2)]);
        const feature = makeFeature();
        await feature.showRandomWatchlistMovie(movie(1), null, null, replay);
        document.querySelector('.random-again-btn').dispatchEvent(new MouseEvent('click', { detail: 1 }));

        await vi.waitFor(() => expect(document.getElementById('random-title').textContent).toBe('Film 2'));
        expect(replay).not.toHaveBeenCalled();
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

    it('cancella il movimento alla chiusura e ripristina focus e overflow', async () => {
        const { origin, animation } = mockTicketFlight();
        listMovies.mockResolvedValue([movie(31)]);
        const opener = document.createElement('button');
        document.body.prepend(opener);
        opener.focus();
        const feature = makeFeature();
        await feature.showRandomWatchlistMovie(null, null, origin);
        expect(document.body.style.overflow).toBe('hidden');
        expect(document.activeElement).toBe(document.querySelector('.random-close-btn'));
        feature.hideRandomOverlay();
        expect(document.body.style.overflow).toBe('clip');
        expect(document.activeElement).toBe(opener);
        expect(animation.cancel).toHaveBeenCalledOnce();
        expect(animation.onfinish).toBeNull();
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
