import { beforeEach, describe, expect, it, vi } from 'vitest';
import { movieActionFeatureMethods } from '../src/js/features/movie-actions.js';
import { peopleFeatureMethods } from '../src/js/features/people.js';

const translations = {
    'modal.close': 'Chiudi',
    'person.filmography': 'Filmografia',
    'person.contentCount': '{{count}} contenuti',
    'person.directedMovies': 'Film diretti',
    'person.directedTV': 'Serie TV dirette',
    'person.actedContent': 'Come attore/attrice',
    'person.showMoreCount': 'Mostra altri {{count}}',
    'person.showLess': 'Mostra meno',
    'person.bornOn': 'Nascita',
    'person.bornIn': 'Luogo',
    'person.ratingLabel': 'Valutazione {{rating}} su 10',
    'common.notAvailable': 'N/D',
    'common.director': 'Regista',
    'movieCard.addToWatchlistTitle': 'Aggiungi a Da Vedere',
    'movieCard.addToWatchedTitle': 'Aggiungi a Visti'
};

function translate(key, params = {}) {
    return (translations[key] || key).replace(/\{\{(\w+)\}\}/g, (_, name) => params[name] ?? `{{${name}}}`);
}

function createFeature() {
    return {
        ...movieActionFeatureMethods,
        ...peopleFeatureMethods,
        ensureMovieActionEventListeners: vi.fn(),
        updateHomeMovieButtonStates: vi.fn(),
        expandedSections: {},
        _formatRating: value => Number(value).toFixed(1),
        formatDate: date => date,
        getPersonPlaceholder: () => 'placeholder-person.jpg',
        modalManager: {
            show: (_id, content) => { document.querySelector('.modal-content').innerHTML = content; },
            hide: vi.fn(),
            clearState: vi.fn()
        }
    };
}

const person = {
    id: 1,
    name: 'Agnès Varda',
    profilePath: 'agnes.jpg',
    knownForDepartment: 'Directing',
    birthday: '1928-05-30',
    placeOfBirth: 'Ixelles, Belgium',
    biography: 'Regista, sceneggiatrice e fotografa.',
    directedMovies: [
        { id: 10, title: 'Senza tetto né legge', year: 1985, posterPath: 'film.jpg', rating: null },
        { id: 11, name: 'Cléo dalle 5 alle 7', year: 1962, posterPath: 'cleo.jpg', vote_average: 8.1, media_type: 'tv' }
    ],
    directedTV: [],
    actedContent: [
        { id: 12, title: 'Archivio Varda', year: 2019, posterPath: 'archive.jpg', character: 'Sé stessa' }
    ]
};

beforeEach(() => {
    document.body.innerHTML = '<div id="movie-modal" class="modal"><div class="modal-content"></div></div>';
    window.i18n = { t: translate };
});

describe('scheda dettaglio persona', () => {
    it('crea un profilo accessibile con le card e le azioni rapide della Home', async () => {
        const feature = createFeature();
        feature.showPersonPage(person);

        expect(document.querySelector('.person-modal-close')?.getAttribute('aria-label')).toBe('Chiudi');
        expect(document.querySelector('.person-photo img')?.getAttribute('src')).toBe('agnes.jpg');
        expect(document.querySelector('.person-content-count')?.textContent).toBe('2 contenuti');
        expect(document.querySelector('[data-section="directed-movies"] .filmography-section-heading')).toBeNull();
        expect(document.querySelector('.person-department')?.textContent).toContain('Regista');
        expect(document.querySelector('[data-section="acted-content"]')).toBeNull();

        const cards = [...document.querySelectorAll('.person-movies .movie-card')];
        expect(cards).toHaveLength(2);
        expect(cards[0].querySelector('.movie-title-button')?.textContent).toBe('Senza tetto né legge');
        const trigger = cards[0].querySelector('.movie-action-dial-trigger');
        expect(trigger?.getAttribute('aria-expanded')).toBe('false');
        trigger.click();
        await Promise.resolve();
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect([...cards[0].querySelectorAll('.action-btn')].map(button => button.dataset.action)).toEqual(['watchlist', 'watched']);
        expect(cards[0].querySelector('.movie-rating')).toBeNull();
        expect(cards[1].querySelector('.movie-rating')).toBeNull();
        expect(cards[1].querySelector('.action-btn')).toBeNull();
        expect(cards[1].querySelector('.movie-type-badge')?.textContent).toBe('TV');
        expect(cards[1].querySelector('.movie-title')?.textContent).toBe('Cléo dalle 5 alle 7');
        feature.closePersonModal();
    });

    it('inizializza in blocco lo stato dei film e mantiene i tre puntini dopo l’espansione', () => {
        const feature = createFeature();
        const directedMovies = [...person.directedMovies, ...Array.from({ length: 8 }, (_, index) => ({
            id: index + 50, title: `Film ${index + 50}`, year: 1950 + index
        }))];
        feature.showPersonPage({ ...person, directedMovies });
        const grid = document.querySelector('.person-movies');
        const button = document.querySelector('.show-more-btn');

        expect(grid.querySelectorAll('.movie-card')).toHaveLength(8);
        expect(feature.updateHomeMovieButtonStates).toHaveBeenLastCalledWith(grid,
            expect.arrayContaining([expect.objectContaining({ id: 10 })]));
        expect(feature.updateHomeMovieButtonStates.mock.lastCall[1].map(movie => movie.id)).not.toContain(11);

        button.click();
        expect(grid.querySelectorAll('.movie-card')).toHaveLength(10);
        expect(grid.querySelector('[data-movie-id="50"] .movie-action-dial-trigger')).not.toBeNull();
        button.click();
        expect(grid.querySelectorAll('.movie-card')).toHaveLength(8);
        feature.closePersonModal();
    });

    it('gestisce azioni, apertura e ritorno tramite il flusso condiviso senza aprire il film dal menu', async () => {
        const feature = createFeature();
        feature.handleMovieAction = vi.fn().mockResolvedValue(true);
        feature.updateAllMovieCardsForMovie = vi.fn();
        feature.showMovieDetail = vi.fn();
        feature.showPersonPage(person);

        const card = document.querySelector('[data-movie-id="10"]');
        card.querySelector('.movie-action-dial-trigger').click();
        await Promise.resolve();
        card.querySelector('[data-action="watchlist"]').click();
        await Promise.resolve();

        expect(feature.handleMovieAction).toHaveBeenCalledWith('10', 'watchlist', expect.any(HTMLButtonElement));
        expect(feature.updateAllMovieCardsForMovie).toHaveBeenCalledWith('10', 'watchlist');
        expect(feature.showMovieDetail).not.toHaveBeenCalled();

        card.querySelector('.movie-title-button').click();
        expect(feature.showMovieDetail).toHaveBeenCalledWith('10', expect.objectContaining({ type: 'person', personId: 1 }));
        feature.showMovieDetail.mock.lastCall[1].callback();
        expect(document.querySelector('[data-movie-id="10"] .movie-action-dial-trigger')).not.toBeNull();
        feature.closePersonModal();
    });

    it('separa esplicitamente la modalità persona da quella film', () => {
        const feature = createFeature();
        const modal = document.getElementById('movie-modal');

        feature.setPersonModalMode(true);
        expect(modal.classList.contains('person-modal-mode')).toBe(true);

        feature.setPersonModalMode(false);
        expect(modal.classList.contains('person-modal-mode')).toBe(false);
    });

    it('chiude la scheda persona dal controllo visibile', () => {
        const feature = createFeature();
        feature.showPersonPage(person);
        document.querySelector('.person-modal-close').click();

        expect(feature.modalManager.hide).toHaveBeenCalledWith('movie-modal');
        expect(feature.modalManager.clearState).toHaveBeenCalledWith('movie-modal');
    });

    it('mantiene i contenuti recitati nei profili degli attori', () => {
        const feature = createFeature();
        const actor = {
            ...person,
            knownForDepartment: 'Acting',
            directedMovies: [],
            actedContent: person.actedContent
        };

        document.querySelector('.modal-content').innerHTML = feature.generatePersonContent(actor);

        expect(document.querySelector('[data-section="acted-content"]')).not.toBeNull();
        expect(document.querySelector('.person-content-count')?.textContent).toBe('1 contenuti');
    });
});
