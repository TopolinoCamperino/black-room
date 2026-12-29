import { beforeEach, describe, expect, it, vi } from 'vitest';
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
        ...peopleFeatureMethods,
        expandedSections: {},
        _formatRating: value => Number(value).toFixed(1),
        formatDate: date => date,
        getPersonPlaceholder: () => 'placeholder-person.jpg',
        getMoviePlaceholder: () => 'placeholder-movie.jpg'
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
    it('crea un profilo strutturato, localizzato e con card accessibili', () => {
        const feature = createFeature();
        document.querySelector('.modal-content').innerHTML = feature.generatePersonContent(person);

        expect(document.querySelector('.person-modal-close')?.getAttribute('aria-label')).toBe('Chiudi');
        expect(document.querySelector('.person-photo img')?.getAttribute('src')).toBe('agnes.jpg');
        expect(document.querySelector('.person-content-count')?.textContent).toBe('2 contenuti');
        expect(document.querySelector('.person-department')?.textContent).toContain('Regista');
        expect(document.querySelector('[data-section="acted-content"]')).toBeNull();

        const cards = [...document.querySelectorAll('.person-movie-card')];
        expect(cards).toHaveLength(2);
        expect(cards.every(card => card.matches('article.movie-card'))).toBe(true);
        expect(cards[0].querySelector('.person-movie-open')?.getAttribute('aria-label')).toContain('Senza tetto né legge');
        expect([...cards[0].querySelectorAll('.action-btn')].map(button => button.dataset.action)).toEqual(['watchlist', 'watched']);
        expect(cards[0].querySelector('.movie-rating')).toBeNull();
        expect(cards[1].querySelector('.movie-rating')).toBeNull();
        expect(cards[1].querySelector('.action-btn')).toBeNull();
        expect(cards[1].querySelector('.movie-type-badge')?.textContent).toBe('TV');
        expect(cards[1].querySelector('.movie-title')?.textContent).toBe('Cléo dalle 5 alle 7');
    });

    it('inizializza lo stato delle card film senza interrogare le card TV', () => {
        const feature = createFeature();
        feature.updateSingleCardButtonState = vi.fn();
        document.querySelector('.modal-content').innerHTML = feature.generatePersonContent(person);

        feature.hydratePersonMovieCards(document.getElementById('movie-modal'));

        expect(feature.updateSingleCardButtonState).toHaveBeenCalledTimes(1);
        expect(feature.updateSingleCardButtonState).toHaveBeenCalledWith(
            document.querySelector('[data-movie-id="10"]'),
            10
        );
    });

    it('gestisce le azioni rapide senza aprire il dettaglio del film', async () => {
        const feature = createFeature();
        feature.eventDelegationHandlers = new Map();
        feature.handleMovieAction = vi.fn().mockResolvedValue(true);
        feature.updateAllMovieCardsForMovie = vi.fn();
        feature.handleWatchedActionFromCard = vi.fn();
        feature.showMovieFromPerson = vi.fn();
        document.querySelector('.modal-content').innerHTML = feature.generatePersonContent(person);
        feature.setupGlobalEventDelegation();

        document.querySelector('[data-movie-id="10"] [data-action="watchlist"]').click();
        await Promise.resolve();

        expect(feature.handleMovieAction).toHaveBeenCalledWith('10', 'watchlist', expect.any(HTMLButtonElement));
        expect(feature.updateAllMovieCardsForMovie).toHaveBeenCalledWith('10', 'watchlist');
        expect(feature.showMovieFromPerson).not.toHaveBeenCalled();

        document.querySelector('[data-movie-id="10"] .person-movie-open').click();
        expect(feature.showMovieFromPerson).toHaveBeenCalledWith('10');

        const registration = feature.eventDelegationHandlers.get('global-delegation');
        document.removeEventListener('click', registration.handler);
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
        feature.modalManager = { hide: vi.fn(), clearState: vi.fn() };
        feature.hydratePersonMovieCards = vi.fn();
        document.querySelector('.modal-content').innerHTML = feature.generatePersonContent(person);

        feature.setupPersonModalListeners();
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
