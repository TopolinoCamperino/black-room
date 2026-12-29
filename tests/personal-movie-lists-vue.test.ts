// @vitest-environment jsdom

import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PersonalMovieListPage from '../src/app/features/personal-lists/PersonalMovieListPage.vue';
import { PERSONAL_MOVIE_LISTS_DATA_SOURCE, type PersonalMovieListsDataSource, type PersonalMovieListMetadata } from '../src/app/features/personal-lists/personal-lists.contract';
import { useSessionStore } from '../src/app/stores/session';
import type { MovieSummary } from '../src/app/features/movies/movie.contract';

type TestMovie = MovieSummary;

const movies: TestMovie[] = [
    { id: 1, title: 'Arrival', releaseDate: '2016-11-11', year: 2016, watchDate: '2026-08-11' },
    { id: 2, title: 'Blade Runner', releaseDate: '1982-06-25', year: 1982, watchDate: null }
];

function mountPage(options: {
    authenticated?: boolean;
    listType?: 'watchlist' | 'watched';
    onAction?: ReturnType<typeof vi.fn>;
    movies?: TestMovie[];
    localize?: PersonalMovieListsDataSource['localize'];
} = {}) {
    const pinia = createPinia();
    useSessionStore(pinia).setSession(options.authenticated ?? true, 'user-1');
    const list = vi.fn().mockResolvedValue(options.movies ?? movies);
    const onAction = options.onAction ?? vi.fn();
    const onOpenMovie = vi.fn();
    const onRandomMovie = vi.fn();
    const wrapper = mount(PersonalMovieListPage, {
        props: {
            listType: options.listType ?? 'watchlist',
            onAction,
            onOpenMovie,
            onRandomMovie
        },
        global: {
            plugins: [pinia],
            provide: { [PERSONAL_MOVIE_LISTS_DATA_SOURCE as symbol]: { list, localize: options.localize } }
        }
    });
    return { wrapper, list, onAction, onOpenMovie, onRandomMovie };
}

async function loadPage(wrapper: ReturnType<typeof mount>): Promise<void> {
    await (wrapper.vm as unknown as { load(): Promise<void> }).load();
    await flushPromises();
}

beforeEach(() => {
    localStorage.clear();
    window.i18n = undefined;
    window.cineclubMembership = undefined;
});

afterEach(() => {
    vi.useRealTimers();
    window.cineclubMembership = undefined;
});

describe('liste personali Vue', () => {
    it.each([7, 0, null])('distingue il voto personale %s da TMDb nelle righe e nel dettaglio', async userRating => {
        localStorage.setItem('movietracker_watched_view', 'list');
        const { wrapper, onAction } = mountPage({ listType: 'watched', movies: [{ ...movies[0], rating: 5.8, userRating }] });
        await loadPage(wrapper);
        const personal = wrapper.get('.collection-inspector-personal-rating');
        expect(personal.text()).toContain('Il tuo voto');
        expect(wrapper.get('.collection-inspector-rating').text()).toContain('5,8/10');
        if (userRating === null) {
            expect(personal.text()).toContain('Non ancora valutato');
            expect(wrapper.find('.collection-row-personal-rating').exists()).toBe(false);
        } else {
            const expected = `${userRating},0/10`;
            expect(personal.text()).toContain(expected);
            expect(wrapper.get('.collection-row-personal-rating').text()).toContain(expected);
        }
        await wrapper.get('.collection-inspector [data-action="view-rating"]').trigger('click');
        expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ movie: expect.objectContaining({ rating: 5.8, userRating }) }));
        await wrapper.get('[data-view="grid"]').trigger('click');
        const badge = wrapper.get('.movie-card .movie-rating');
        expect(badge.classes()).toContain('movie-rating--personal');
        expect(badge.get('.movie-rating-value').text()).toBe(userRating === null ? '—' : `${userRating}.0`);
        expect(wrapper.find('.movie-action-dial-trigger').exists()).toBe(false);
        await badge.trigger('click');
        expect(onAction).toHaveBeenLastCalledWith(expect.objectContaining({ action: 'view-rating' }));
        wrapper.unmount();
    });

    it.each(['list', 'grid'] as const)('aggiorna metadati e controlli al cambio lingua nella vista %s senza perdere le preferenze', async mode => {
        let language = 'it';
        const listeners = new Set<() => void>();
        window.i18n = {
            getCurrentLanguage: () => language,
            t: (key: string) => key === 'pages.watched.title' ? (language === 'en' ? 'Watched films' : 'Film Visti') : key,
            addListener: (callback: () => void) => listeners.add(callback), removeListener: (callback: () => void) => listeners.delete(callback)
        } as never;
        localStorage.setItem('movietracker_watched_view', mode);
        const localize = vi.fn(async (items: MovieSummary[], locale: string) => items.map(movie => ({
            id: movie.id, title: `Film ${locale} ${movie.id}`, overview: `Synopsis ${locale} ${movie.id}`,
            posterPath: `/${locale}-${movie.id}.jpg`
        })));
        const { wrapper, list, onAction } = mountPage({ listType: 'watched', localize, movies: movies.map(movie => ({ ...movie, watchDate: '2026-10-25' })) });
        await loadPage(wrapper);
        await wrapper.get('#watched-search').setValue('Film');
        await wrapper.get('#watched-sort').trigger('click');
        await wrapper.get('#watched-sort-options [data-value="title"]').trigger('click');
        if (mode === 'list') await wrapper.findAll('.collection-row')[1].trigger('click');
        language = 'en';
        listeners.forEach(listener => listener());
        await flushPromises();

        expect(wrapper.get('h2').text()).toBe('Watched films');
        expect(wrapper.text()).toContain('Film en 1');
        expect(wrapper.text()).toContain('Film en 2');
        expect(wrapper.findAll('[data-movie-id]')[0].get('img').attributes('src')).toContain('/en-1.jpg');
        expect(wrapper.get('#watched-search').element).toHaveProperty('value', 'Film');
        expect(wrapper.get('#watched-sort-options [data-value="title"]').attributes('aria-pressed')).toBe('true');
        expect(list).toHaveBeenCalledTimes(1);
        if (mode === 'list') {
            expect(wrapper.get('.collection-inspector-title').text()).toBe('Film en 2');
            expect(wrapper.get('.collection-inspector-overview').text()).toBe('Synopsis en 2');
            await wrapper.get('.collection-inspector [data-action="view-rating"]').trigger('click');
            expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ movie: expect.objectContaining({ id: 2, watchDate: '2026-10-25' }) }));
        }
        wrapper.unmount();
        expect(listeners.size).toBe(0);
    });

    it('ignora metadati in ritardo di una lingua precedente', async () => {
        localStorage.setItem('movietracker_watchlist_view', 'list');
        let language = 'it';
        const listeners = new Set<() => void>();
        let finishItalian!: (items: PersonalMovieListMetadata[]) => void;
        const italian = new Promise<PersonalMovieListMetadata[]>(resolve => { finishItalian = resolve; });
        window.i18n = {
            getCurrentLanguage: () => language, t: (key: string) => key,
            addListener: (callback: () => void) => listeners.add(callback), removeListener: (callback: () => void) => listeners.delete(callback)
        } as never;
        const localize = vi.fn((items: MovieSummary[], locale: string) => locale === 'it' ? italian : Promise.resolve(items.map(movie => ({ id: movie.id, title: `English ${movie.id}` }))));
        const { wrapper } = mountPage({ localize });
        await loadPage(wrapper);
        language = 'en';
        listeners.forEach(listener => listener());
        await flushPromises();
        finishItalian([{ id: 1, title: 'Risposta italiana obsoleta' }]);
        await flushPromises();
        expect(wrapper.get('.collection-inspector-title').text()).toBe('English 1');
        expect(wrapper.text()).not.toContain('Risposta italiana obsoleta');
        wrapper.unmount();
    });

    it('localizza solo i film visibili e mantiene i blocchi già aperti', async () => {
        const localize = vi.fn(async (items: MovieSummary[]) => items.map(movie => ({ id: movie.id, title: `Tradotto ${movie.id}` })));
        const { wrapper } = mountPage({ localize, movies: Array.from({ length: 125 }, (_, index) => ({ id: index + 1, title: `Film ${index + 1}` })) });
        await loadPage(wrapper);
        expect(localize).toHaveBeenCalledTimes(1);
        expect(localize.mock.calls[0][0]).toHaveLength(60);
        await wrapper.get('.collection-load-more').trigger('click');
        await flushPromises();
        expect(wrapper.findAll('[data-movie-id]')).toHaveLength(120);
        expect(localize).toHaveBeenCalledTimes(2);
        expect(localize.mock.calls[1][0]).toHaveLength(60);
        expect(wrapper.text()).toContain('Tradotto 120');
        wrapper.unmount();
    });

    it('mantiene la lista utilizzabile se i metadati tradotti non sono disponibili', async () => {
        localStorage.setItem('movietracker_watchlist_view', 'list');
        const { wrapper } = mountPage({ localize: vi.fn().mockRejectedValue(new Error('offline')) });
        await loadPage(wrapper);
        expect(wrapper.findAll('[data-movie-id]')).toHaveLength(2);
        expect(wrapper.get('.collection-inspector-title').text()).toBe('Arrival');
        expect(wrapper.get('.collection-inspector-primary').attributes('disabled')).toBeUndefined();
        wrapper.unmount();
    });

    it('mantiene ricerca e Film casuale nella stessa barra indipendentemente dalla vista', async () => {
        const { wrapper, onRandomMovie } = mountPage();
        await loadPage(wrapper);
        const toolbar = wrapper.get('.collection-toolbar');
        expect(toolbar.element.parentElement).toBe(wrapper.get('.collection-heading').element.parentElement);
        expect(toolbar.get('.random-watchlist-btn').text()).toBe('');
        expect(toolbar.get('.random-watchlist-btn').attributes('aria-label')).toBe('Film Casuale');
        expect(wrapper.get('.collection-page-header').element.parentElement)
            .toBe(wrapper.element);
        expect(wrapper.find('.collection-footer .random-watchlist-btn').exists()).toBe(false);
        expect(toolbar.get('.random-watchlist-btn').attributes('disabled')).toBeUndefined();

        await toolbar.get('.random-watchlist-btn').trigger('click');
        expect(onRandomMovie).toHaveBeenCalledWith(expect.objectContaining({
            id: expect.any(Number), title: expect.any(String)
        }));
        await wrapper.get('[data-view="grid"]').trigger('click');
        expect(wrapper.get('.collection-toolbar').element).toBe(toolbar.element);
        expect(wrapper.findAll('.random-watchlist-btn')).toHaveLength(1);
    });

    it.each(['watchlist', 'watched'] as const)('apre la ricerca dalla lente e mantiene il filtro alla chiusura in %s', async listType => {
        const { wrapper } = mountPage({ listType });
        await loadPage(wrapper);
        const toggle = wrapper.get('.collection-search-toggle');
        const panel = wrapper.get<HTMLElement>('#' + listType + '-search-panel').element;
        expect(toggle.attributes('aria-expanded')).toBe('false');
        expect(panel.style.display).toBe('none');
        for (const button of wrapper.findAll('.collection-toolbar .view-btn')) {
            expect(button.text()).toBe('');
            expect(button.attributes('aria-label')).toBeTruthy();
        }

        await toggle.trigger('click');
        expect(toggle.attributes('aria-expanded')).toBe('true');
        expect(panel.style.display).not.toBe('none');
        const input = wrapper.get('#' + listType + '-search');
        await input.setValue('arrival');
        await input.trigger('keydown', { key: 'Escape' });
        expect(toggle.attributes('aria-expanded')).toBe('false');
        expect(wrapper.findAll('[data-movie-id]')).toHaveLength(1);

        await toggle.trigger('click');
        expect((input.element as HTMLInputElement).value).toBe('arrival');
        await wrapper.get('#' + listType + '-clear').trigger('click');
        expect(wrapper.findAll('[data-movie-id]')).toHaveLength(2);
        wrapper.unmount();
    });

    it('usa tutta la pagina per lo stato vuoto anche in elenco e disabilita Film casuale', async () => {
        localStorage.setItem('movietracker_watchlist_view', 'list');
        const { wrapper } = mountPage({ movies: [] });
        await loadPage(wrapper);
        expect(wrapper.get('[data-view="list"]').attributes('aria-pressed')).toBe('true');
        expect(wrapper.get('.collection-body').classes()).not.toContain('collection-body--list');
        expect(wrapper.get('.empty-state').classes()).toContain('collection-empty');
        expect(wrapper.find('.collection-inspector').exists()).toBe(false);
        expect(wrapper.get('.random-watchlist-btn').attributes('disabled')).toBeDefined();

        await wrapper.get('[data-view="grid"]').trigger('click');
        expect(wrapper.get('.empty-state').classes()).toContain('collection-empty');
    });

    it('disabilita Film casuale con un solo film e blocca la callback', async () => {
        const { wrapper, onRandomMovie } = mountPage({ movies: [movies[0]] });
        await loadPage(wrapper);

        expect(wrapper.get('.random-watchlist-btn').attributes('disabled')).toBeDefined();
        await wrapper.get('.random-watchlist-btn').trigger('click');
        (wrapper.vm as unknown as { showRandomMovie(): void }).showRandomMovie();
        expect(onRandomMovie).not.toHaveBeenCalled();
    });

    it('carica dal data source Supabase-first e mantiene ricerca e selettori pubblici', async () => {
        const { wrapper, list } = mountPage();
        await loadPage(wrapper);

        expect(list).toHaveBeenCalledWith('watchlist');
        expect(wrapper.get('#watchlist-movies').classes()).toContain('movie-grid');
        expect(wrapper.findAll('[data-movie-id]')).toHaveLength(2);
        expect(wrapper.get('#watchlist-count').text()).toBe('2 film nella tua lista');

        await wrapper.get('#watchlist-search').setValue('arrival');
        expect(wrapper.findAll('[data-movie-id]')).toHaveLength(1);
        expect(wrapper.get('#watchlist-count').text()).toBe('1 di 2 film');
        await wrapper.get('#watchlist-clear').trigger('click');
        expect(wrapper.findAll('[data-movie-id]')).toHaveLength(2);
    });

    it('salva la preferenza della vista e conserva entrambe le modalita', async () => {
        const { wrapper } = mountPage({ listType: 'watched' });
        await loadPage(wrapper);

        await wrapper.get('[data-view="grid"]').trigger('click');
        expect(wrapper.get('#watched-movies').classes()).toContain('movie-grid');
        expect(localStorage.setItem).toHaveBeenCalledWith('movietracker_watched_view', 'grid');
        await wrapper.get('[data-view="list"]').trigger('click');
        expect(wrapper.get('#watched-movies').classes()).toContain('movie-list');
        expect(wrapper.findAll('.movie-list-item')).toHaveLength(2);
        expect(localStorage.setItem).toHaveBeenCalledWith('movietracker_watched_view', 'list');
    });

    it('filtra i film senza data e offre l’inserimento rapido', async () => {
        const onAction = vi.fn();
        const { wrapper } = mountPage({ listType: 'watched', onAction });
        await loadPage(wrapper);

        (wrapper.vm as unknown as { showMissingWatchDates(): void }).showMissingWatchDates();
        await wrapper.vm.$nextTick();

        expect(wrapper.get('[data-testid="missing-watch-dates-filter"]').exists()).toBe(true);
        expect(wrapper.findAll('[data-movie-id]')).toHaveLength(1);
        expect(wrapper.get('[data-movie-id]').attributes('data-movie-id')).toBe('2');

        await wrapper.get('.movie-card [data-action="complete-watch-date"]').trigger('click');
        expect(onAction).toHaveBeenCalledWith(expect.objectContaining({
            type: 'watched',
            action: 'complete-watch-date',
            movie: expect.objectContaining({ id: 2, watchDate: null })
        }));

        await wrapper.get('[data-testid="missing-watch-dates-filter"] button').trigger('click');
        expect(wrapper.findAll('[data-movie-id]')).toHaveLength(2);
    });

    it('rimuove localmente una card solo dopo la conferma del bridge legacy', async () => {
        localStorage.setItem('movietracker_watchlist_view', 'list');
        vi.useFakeTimers();
        const onAction = vi.fn().mockResolvedValue(true);
        const { wrapper } = mountPage({ onAction });
        await loadPage(wrapper);

        await wrapper.get('.collection-inspector [data-action="remove"]').trigger('click');
        await flushPromises();
        expect(onAction).toHaveBeenCalledWith(expect.objectContaining({
            type: 'watchlist',
            action: 'remove',
            movie: expect.objectContaining({ id: 1 })
        }));
        expect(wrapper.get('[data-movie-id="1"]').classes()).toContain('removing');

        await vi.runAllTimersAsync();
        await flushPromises();
        expect(wrapper.find('[data-movie-id="1"]').exists()).toBe(false);
        expect(wrapper.get('#watchlist-count').text()).toBe('1 film nella tua lista');
    });

    it('non interroga il backend senza una sessione autenticata', async () => {
        const { wrapper, list } = mountPage({ authenticated: false });
        await loadPage(wrapper);

        expect(list).not.toHaveBeenCalled();
        expect(wrapper.findAll('[data-movie-id]')).toHaveLength(0);
    });

    it('renderizza le collezioni grandi in blocchi per limitare il DOM', async () => {
        const largeCollection = Array.from({ length: 125 }, (_, index) => ({
            id: index + 1,
            title: `Film ${index + 1}`,
            releaseDate: '2026-01-01',
            year: 2026,
            watchDate: null
        }));
        const { wrapper } = mountPage({ movies: largeCollection });
        await loadPage(wrapper);

        expect(wrapper.findAll('[data-movie-id]')).toHaveLength(60);
        expect(wrapper.get('.collection-load-more').text()).toContain('60');
        await wrapper.get('.collection-load-more').trigger('click');
        expect(wrapper.findAll('[data-movie-id]')).toHaveLength(120);
    });

    it.each(['watchlist', 'watched'] as const)('usa la griglia come prima opzione per %s e rispetta l’elenco salvato', async listType => {
        const grid = mountPage({ listType });
        await loadPage(grid.wrapper);
        expect(grid.wrapper.findAll('.view-toggle button').map(button => button.attributes('data-view'))).toEqual(['grid', 'list']);
        expect(grid.wrapper.get(`#${listType}-movies`).classes()).toContain('movie-grid');
        expect(grid.wrapper.get('[data-view="grid"]').attributes('aria-pressed')).toBe('true');
        expect(grid.wrapper.find('.collection-inspector').exists()).toBe(false);
        grid.wrapper.unmount();

        localStorage.setItem(`movietracker_${listType}_view`, 'list');
        const list = mountPage({ listType });
        await loadPage(list.wrapper);
        expect(list.wrapper.get(`#${listType}-movies`).classes()).toContain('movie-list');
        expect(list.wrapper.get('[data-view="list"]').attributes('aria-pressed')).toBe('true');
        expect(list.wrapper.find('.collection-inspector').exists()).toBe(true);
        list.wrapper.unmount();
    });

    it('ordina per titolo, anno e voto mantenendo i valori ignoti in fondo', async () => {
        const sortable: TestMovie[] = [
            { id: 1, title: 'Zulu', releaseDate: '2010-01-01', year: 2010, rating: 7.2 },
            { id: 2, title: 'Alpha', releaseDate: '2020-05-05', year: 2020, rating: 8.9 },
            { id: 3, title: 'Mystery', releaseDate: null, year: null, rating: null }
        ];
        const { wrapper } = mountPage({ movies: sortable });
        await loadPage(wrapper);
        const ids = () => wrapper.findAll('[data-movie-id]').map(card => card.attributes('data-movie-id'));

        expect(ids()).toEqual(['1', '2', '3']);

        await wrapper.get('#watchlist-sort').trigger('click');
        await wrapper.get('#watchlist-sort-options [data-value="title"]').trigger('click');
        expect(ids()).toEqual(['2', '3', '1']);

        await wrapper.get('#watchlist-sort').trigger('click');
        await wrapper.get('#watchlist-sort-options [data-value="year"]').trigger('click');
        expect(ids()).toEqual(['2', '1', '3']);

        await wrapper.get('#watchlist-sort').trigger('click');
        await wrapper.get('#watchlist-sort-options [data-value="rating"]').trigger('click');
        expect(ids()).toEqual(['2', '1', '3']);
    });

    it('mostra tre colonne e mantiene valutazione e rimozione nel dettaglio laterale', async () => {
        localStorage.setItem('movietracker_watched_view', 'list');
        const onAction = vi.fn().mockResolvedValue(undefined);
        const { wrapper, onOpenMovie } = mountPage({ listType: 'watched', onAction });
        await loadPage(wrapper);

        expect(wrapper.get('.collection-inspector-title').text()).toBe('Arrival');
        expect(wrapper.get('.movie-list-item').classes()).toContain('selected');
        expect(wrapper.get('.collection-table').findAll('thead th')).toHaveLength(3);
        expect(wrapper.get('.collection-row').findAll('td')).toHaveLength(3);
        expect(wrapper.get('#watched-movies').findAll('[data-action]')).toHaveLength(0);
        expect(wrapper.get('.collection-inspector [data-action="remove"]').exists()).toBe(true);

        const listPane = wrapper.get('.collection-main').element as HTMLElement;
        const inspector = wrapper.get('.collection-inspector').element as HTMLElement;
        listPane.scrollTop = 250;
        inspector.scrollTop = 120;
        await wrapper.findAll('.movie-list-item')[1].trigger('click');
        expect(wrapper.get('.collection-inspector-title').text()).toBe('Blade Runner');
        expect(inspector.scrollTop).toBe(0);
        expect(listPane.scrollTop).toBe(250);

        await wrapper.get('.collection-inspector [data-action="view-rating"]').trigger('click');
        expect(onAction).toHaveBeenCalledWith(expect.objectContaining({
            type: 'watched',
            action: 'view-rating',
            movie: expect.objectContaining({ id: 2 })
        }));
        expect(onOpenMovie).not.toHaveBeenCalled();
    });

    it('usa backdrop, regista e generi reali nella tabella e nell’inspector', async () => {
        localStorage.setItem('movietracker_watchlist_view', 'list');
        const { wrapper } = mountPage({ movies: [{
            id: 1,
            title: 'Arrival',
            director: 'Denis Villeneuve',
            genres: [{ name: 'Fantascienza' }, 'Dramma'],
            year: 2016,
            runtime: 116,
            rating: 8.2,
            posterPath: '/arrival-poster.jpg',
            backdropPath: '/arrival-backdrop.jpg',
            overview: 'Una linguista studia un linguaggio extraterrestre.'
        }] });
        await loadPage(wrapper);

        expect(wrapper.findAll('.collection-table th').map(cell => cell.text())).toEqual(['Film', 'Anno', 'Durata']);
        expect(wrapper.get('.collection-row-director').text()).toBe('Denis Villeneuve');
        expect(wrapper.get('.collection-row-genres').text()).toBe('Fantascienza, Dramma');
        expect(wrapper.get('.collection-row-year').text()).toBe('2016');
        expect(wrapper.get('.collection-row-runtime').text()).toBe('116 min');
        expect(wrapper.get('.collection-inspector-image img').attributes('src')).toContain('/w780/arrival-backdrop.jpg');
        expect(wrapper.get('.collection-inspector-director').text()).toBe('Di Denis Villeneuve');
        expect(wrapper.get('.collection-inspector-rating').text()).toContain('TMDb');
        expect(wrapper.get('.collection-inspector-rating').text()).toContain('8,2');
        expect(wrapper.get('.collection-inspector-overview').text()).toBe('Una linguista studia un linguaggio extraterrestre.');

        await wrapper.get('#watchlist-search').setValue('villeneuve');
        expect(wrapper.findAll('.collection-row')).toHaveLength(1);
        await wrapper.get('#watchlist-search').setValue('fantascienza');
        expect(wrapper.findAll('.collection-row')).toHaveLength(1);
    });

    it('invia l’azione dal dettaglio del film selezionato senza aprire la scheda completa', async () => {
        localStorage.setItem('movietracker_watchlist_view', 'list');
        const { wrapper, onAction, onOpenMovie } = mountPage();
        await loadPage(wrapper);
        await wrapper.get('[data-movie-id="2"] .movie-list-title-button').trigger('click');
        await wrapper.get('.collection-inspector [data-action="move-to-watched"]').trigger('click');
        await flushPromises();

        expect(onAction).toHaveBeenCalledWith(expect.objectContaining({
            type: 'watchlist', action: 'move-to-watched', movie: expect.objectContaining({ id: 2 })
        }));
        expect(wrapper.get('.collection-inspector-title').text()).toBe('Blade Runner');
        expect(onOpenMovie).not.toHaveBeenCalled();
    });

    it('aggiorna la selezione quando il film scelto viene filtrato', async () => {
        localStorage.setItem('movietracker_watchlist_view', 'list');
        const { wrapper } = mountPage();
        await loadPage(wrapper);

        await wrapper.findAll('.movie-list-item')[1].trigger('click');
        expect(wrapper.get('.collection-inspector-title').text()).toBe('Blade Runner');

        await wrapper.get('#watchlist-search').setValue('arrival');
        expect(wrapper.get('.collection-inspector-title').text()).toBe('Arrival');
    });

    it('apre i dettagli completi dall inspector tramite callback', async () => {
        localStorage.setItem('movietracker_watchlist_view', 'list');
        const { wrapper, onOpenMovie } = mountPage();
        await loadPage(wrapper);

        await wrapper.get('.collection-inspector-details').trigger('click');
        expect(onOpenMovie).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
    });

    it('permette di scegliere un altro club anche se il film è già proposto in quello aperto', async () => {
        localStorage.setItem('movietracker_watchlist_view', 'list');
        window.cineclubMembership = {
            isMember: true,
            proposedTmdbIds: new Set([1])
        } as unknown as typeof window.cineclubMembership;
        const proposed = mountPage();
        await loadPage(proposed.wrapper);
        expect(proposed.wrapper.find('.collection-inspector [data-action="proponi-club"]').exists())
            .toBe(true);

        window.cineclubMembership = {
            isMember: true,
            proposedTmdbIds: new Set()
        } as unknown as typeof window.cineclubMembership;
        const available = mountPage();
        await loadPage(available.wrapper);
        expect(available.wrapper.find('.collection-inspector [data-action="proponi-club"]').exists())
            .toBe(true);
    });

    it('non mostra Proponi al CineClub senza adesione al club', async () => {
        localStorage.setItem('movietracker_watchlist_view', 'list');
        window.cineclubMembership = {
            isMember: false
        } as unknown as typeof window.cineclubMembership;
        const { wrapper } = mountPage();
        await loadPage(wrapper);

        expect(wrapper.find('.collection-inspector [data-action="proponi-club"]').exists()).toBe(false);
    });

    it('apre il dettaglio completo dalle righe quando l’inspector non entra nella finestra', async () => {
        const previousMedia = window.matchMedia;
        const media = vi.fn().mockReturnValue({ matches: true } as MediaQueryList);
        window.matchMedia = media;
        try {
            localStorage.setItem('movietracker_watchlist_view', 'list');
            const { wrapper, onOpenMovie } = mountPage();
            await loadPage(wrapper);
            await wrapper.get('.movie-list-title-button').trigger('click');
            expect(onOpenMovie).toHaveBeenCalledOnce();
            expect(onOpenMovie).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
            expect(media).toHaveBeenCalledWith('(max-width: 1180px)');
        } finally {
            if (previousMedia) window.matchMedia = previousMedia;
            else Reflect.deleteProperty(window, 'matchMedia');
        }
    });

    it('blocca le azioni dell’inspector mentre il bridge attende una conferma', async () => {
        let complete!: (value: boolean) => void;
        const onAction = vi.fn(() => new Promise<boolean>(resolve => { complete = resolve; }));
        localStorage.setItem('movietracker_watchlist_view', 'list');
        const { wrapper } = mountPage({ onAction });
        await loadPage(wrapper);
        await wrapper.get('.collection-inspector-primary').trigger('click');
        expect(wrapper.get('.collection-inspector').attributes('aria-busy')).toBe('true');
        expect(wrapper.get('.collection-inspector-remove').attributes('disabled')).toBeDefined();
        expect(onAction).toHaveBeenCalledOnce();
        complete(false);
        await flushPromises();
        expect(wrapper.get('.collection-inspector').attributes('aria-busy')).toBe('false');
        expect(wrapper.get('.collection-inspector-remove').attributes('disabled')).toBeUndefined();
    });

    it('distingue la ricerca senza risultati dalla collezione vuota', async () => {
        const filled = mountPage();
        await loadPage(filled.wrapper);

        await filled.wrapper.get('#watchlist-search').setValue('nessuno');
        expect(filled.wrapper.get('[data-testid="collection-no-results"]').exists()).toBe(true);
        await filled.wrapper.get('[data-testid="collection-no-results"] button').trigger('click');
        expect(filled.wrapper.findAll('[data-movie-id]')).toHaveLength(2);

        const empty = mountPage({ movies: [] });
        await loadPage(empty.wrapper);
        expect(empty.wrapper.get('.empty-state').text()).toContain('Nessun film trovato');
        expect(empty.wrapper.find('[data-testid="collection-no-results"]').exists()).toBe(false);
    });

    it('preserva la selezione tra rimozione annullata e confermata', async () => {
        vi.useFakeTimers();
        localStorage.setItem('movietracker_watchlist_view', 'list');
        const onAction = vi.fn().mockResolvedValue(false);
        const { wrapper } = mountPage({ onAction });
        await loadPage(wrapper);

        await wrapper.get('.collection-inspector [data-action="remove"]').trigger('click');
        await flushPromises();
        expect(wrapper.findAll('.movie-list-item')).toHaveLength(2);
        expect(wrapper.get('.collection-inspector-title').text()).toBe('Arrival');

        onAction.mockResolvedValue(true);
        await wrapper.get('.collection-inspector [data-action="remove"]').trigger('click');
        await flushPromises();
        await vi.runAllTimersAsync();
        await flushPromises();

        expect(wrapper.findAll('.movie-list-item')).toHaveLength(1);
        expect(wrapper.get('.collection-inspector-title').text()).toBe('Blade Runner');
    });

    it('in elenco scorre i film con le frecce e apre i dettagli con Invio o doppio clic', async () => {
        localStorage.setItem('movietracker_watchlist_view', 'list');
        const { wrapper, onOpenMovie } = mountPage();
        await loadPage(wrapper);
        const inspected = () => wrapper.get('.collection-inspector').attributes('data-inspector-movie-id');
        const first = inspected();
        const list = wrapper.get('.collection-main');

        await list.trigger('keydown', { key: 'ArrowDown' });
        expect(inspected()).not.toBe(first);
        await list.trigger('keydown', { key: 'ArrowDown' });
        await list.trigger('keydown', { key: 'ArrowUp' });
        expect(inspected()).toBe(first);
        expect(onOpenMovie).not.toHaveBeenCalled();

        await list.trigger('keydown', { key: 'Enter' });
        expect(onOpenMovie).toHaveBeenCalledOnce();
        await wrapper.get('.collection-row.selected').trigger('dblclick');
        expect(onOpenMovie).toHaveBeenCalledTimes(2);
        wrapper.unmount();
    });
});
