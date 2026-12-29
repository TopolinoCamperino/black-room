// @vitest-environment jsdom

import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MovieCard from '../src/app/features/movies/MovieCard.vue';
import MovieCardCollection from '../src/app/features/movies/MovieCardCollection.vue';
import { renderMovieCards } from '../src/app/features/movies/render-movie-cards';

beforeEach(() => {
    window.i18n = undefined;
    window.cineclubMembership = undefined;
});

afterEach(() => {
    document.body.innerHTML = '';
});

describe('movie card Vue', () => {
    it('mostra solo il voto personale come azione accessibile nella griglia Visti', async () => {
        const movie = { id: 41, title: 'Visto senza data', rating: 8.8, userRating: 7 };
        const wrapper = mount(MovieCard, {
            props: { movie, showRemoveButton: true, currentListType: 'watched', viewMode: 'grid', interactive: true }
        });

        const ratingButton = wrapper.get('[data-action="view-rating"]');
        expect(ratingButton.element.tagName).toBe('BUTTON');
        expect(ratingButton.get('.movie-rating-value').text()).toBe('7.0');
        expect(ratingButton.get('.movie-rating-caption').text()).toBe('Il tuo voto');
        expect(ratingButton.attributes('aria-label')).toBe('Visualizza valutazione: 7.0');
        expect(ratingButton.classes()).toContain('movie-rating--personal');
        expect(ratingButton.find('i').exists()).toBe(false);
        expect(wrapper.get('.movie-poster').findAll('button[data-action]')
            .map(button => button.attributes('data-action'))).toEqual(['view-rating']);
        expect(wrapper.find('[data-action="remove"]').exists()).toBe(false);
        expect(wrapper.find('[data-action="complete-watch-date"]').exists()).toBe(false);

        await ratingButton.trigger('click');
        expect(wrapper.emitted('action')?.[0]).toEqual(['view-rating', movie, ratingButton.element]);
        expect(wrapper.emitted('open')).toBeUndefined();
    });

    it('usa un trattino per un Visto senza voto personale, senza esporre azioni rapide', () => {
        const wrapper = mount(MovieCard, {
            props: {
                movie: { id: 42, title: 'Non valutato', rating: 8.8 },
                showRemoveButton: true,
                currentListType: 'watched',
                viewMode: 'grid'
            }
        });

        expect(wrapper.get('[data-action="view-rating"] .movie-rating-value').text()).toBe('—');
        expect(wrapper.get('[data-action="view-rating"]').attributes('aria-label'))
            .toBe('Visualizza valutazione: —');
        expect(wrapper.findAll('.movie-poster button[data-action]')).toHaveLength(1);
        expect(wrapper.find('.card-actions').exists()).toBe(false);
    });

    it('prioritizes the personal score on watched cards and identifies the TMDb fallback', () => {
        const wrapper = mount(MovieCard, {
            props: {
                movie: { id: 42, title: 'Due voti', rating: 8.2, userRating: 7 },
                currentListType: 'watched',
                showRating: true
            }
        });

        expect(wrapper.get('.movie-rating').text()).toContain('7.0');
        expect(wrapper.get('.movie-rating').classes()).toContain('movie-rating--personal');
        expect(wrapper.get('.movie-rating i').classes()).toContain('fa-user');
        expect(wrapper.get('.movie-rating').attributes('title')).toBe('Il tuo voto');

        return wrapper.setProps({ movie: { id: 42, title: 'Due voti', rating: 8.2 }, currentListType: 'watched' })
            .then(() => {
                expect(wrapper.get('.movie-rating').text()).toContain('8.2');
                expect(wrapper.get('.movie-rating').classes()).not.toContain('movie-rating--personal');
                expect(wrapper.get('.movie-rating i').classes()).toContain('fa-star');
                expect(wrapper.get('.movie-rating').attributes('aria-label')).toBe('Valutazione TMDb: 8.2');
            });
    });

    it('mostra uno zero personale senza falsare le card watchlist con un voto precedente', async () => {
        const wrapper = mount(MovieCard, {
            props: {
                movie: { id: 42, title: 'Voto zero', rating: 8.2, userRating: 0 },
                currentListType: 'watched',
                showRating: true
            }
        });
        expect(wrapper.get('.movie-rating').text()).toContain('0.0');
        expect(wrapper.get('.movie-rating').classes()).toContain('movie-rating--personal');

        await wrapper.setProps({ currentListType: 'watchlist' });
        expect(wrapper.get('.movie-rating').text()).toContain('8.2');
        expect(wrapper.get('.movie-rating').classes()).not.toContain('movie-rating--personal');
        expect(wrapper.get('.movie-rating').attributes('title')).toBe('Valutazione TMDb');
    });

    it('aggiorna l’etichetta personale al cambio lingua senza cambiare il punteggio', async () => {
        let language = 'en';
        const listeners = new Set<(language: string) => void>();
        window.i18n = {
            t: (key: string) => key === 'redesign.detail.yourRating'
                ? (language === 'en' ? 'Your rating' : 'Il tuo voto')
                : key,
            addListener: (callback: (language: string) => void) => { listeners.add(callback); },
            removeListener: (callback: (language: string) => void) => { listeners.delete(callback); }
        } as never;
        const wrapper = mount(MovieCard, {
            props: {
                movie: { id: 42, title: 'Lingua', rating: 8.2, userRating: 7 },
                currentListType: 'watched',
                showRating: true
            }
        });

        expect(wrapper.get('.movie-rating').attributes('title')).toBe('Your rating');
        language = 'it';
        listeners.forEach(callback => callback(language));
        await wrapper.vm.$nextTick();
        expect(wrapper.get('.movie-rating').attributes('title')).toBe('Il tuo voto');
        expect(wrapper.get('.movie-rating').text()).toContain('7.0');
    });

    it.each(['grid', 'list'] as const)('mantiene stato, azione attiva e semantica nella vista %s', async viewMode => {
        const wrapper = mount(MovieCard, {
            props: { movie: { id: 42, title: 'Stato personale' }, viewMode, currentListType: 'watchlist' }
        });
        expect(wrapper.attributes('data-status')).toBe('watchlist');
        expect(wrapper.get('[data-action="watchlist"]').classes()).toContain('active');
        expect(wrapper.get('[data-action="watchlist"]').attributes('aria-pressed')).toBe('true');
        await wrapper.setProps({ currentListType: 'watched' });
        expect(wrapper.attributes('data-status')).toBe('watched');
        expect(wrapper.get('[data-action="watched"]').classes()).toContain('active');
        expect(wrapper.get('[data-action="watchlist"]').attributes('aria-pressed')).toBe('false');
        await wrapper.setProps({ currentListType: null });
        expect(wrapper.attributes('data-status')).toBeUndefined();
        expect(wrapper.find('.action-btn.active').exists()).toBe(false);
        wrapper.unmount();
    });

    it('aggiorna date e azioni al cambio lingua senza cambiare il film', async () => {
        let language = 'en';
        const listeners = new Set<(language: string) => void>();
        window.i18n = {
            t: (key: string) => key === 'movieCard.addToWatchlistTitle' ? (language === 'en' ? 'Add to Watchlist' : 'Aggiungi a Da Vedere') : key,
            formatDate: () => language === 'en' ? 'July 31, 2026' : '31 luglio 2026',
            addListener: (callback: (language: string) => void) => { listeners.add(callback); },
            removeListener: (callback: (language: string) => void) => { listeners.delete(callback); }
        } as never;
        const wrapper = mount(MovieCard, {
            props: { movie: { id: 42, title: 'Film di prova', releaseDate: '2026-07-31' } }
        });
        expect(wrapper.get('.movie-release-date').text()).toBe('July 31, 2026');
        language = 'it';
        listeners.forEach(callback => callback(language));
        await wrapper.vm.$nextTick();
        expect(wrapper.get('.movie-release-date').text()).toBe('31 luglio 2026');
        expect(wrapper.get('[data-action="watchlist"]').attributes('title')).toBe('Aggiungi a Da Vedere');
        wrapper.unmount();
        expect(listeners.size).toBe(0);
    });

    it('mantiene azioni e selettori del contratto legacy fuori dal poster trasformato', () => {
        const wrapper = mount(MovieCard, {
            props: {
                movie: {
                    id: 42,
                    title: 'Film di prova',
                    posterPath: '/poster.jpg',
                    releaseDate: '2026-07-31'
                }
            }
        });

        const poster = wrapper.get('.movie-poster');
        const visual = wrapper.get('.movie-poster-visual');
        const actions = wrapper.get('.card-actions');

        expect(wrapper.get('.movie-card').attributes('data-movie-id')).toBe('42');
        expect(poster.classes()).toContain('movie-poster-tilt');
        expect(visual.find('img').exists()).toBe(true);
        expect(visual.get('img').attributes('src'))
            .toBe('https://image.tmdb.org/t/p/w342/poster.jpg');
        expect(visual.element.contains(actions.element)).toBe(false);
        expect(actions.findAll('button[data-action]')).toHaveLength(2);
        expect(actions.findAll('button[data-action]').map(button => button.attributes('data-action')))
            .toEqual(['watchlist', 'watched']);
    });

    it('mantiene Watchlist prima di Watched anche nella vista elenco', () => {
        const wrapper = mount(MovieCard, {
            props: {
                movie: { id: 43, title: 'Ordine azioni rapide' },
                viewMode: 'list'
            }
        });

        expect(wrapper.get('.movie-list-actions').findAll('button[data-action]')
            .map(button => button.attributes('data-action')))
            .toEqual(['watchlist', 'watched']);
    });

    it.each([false, true])('gestisce il dial da tastiera senza navigare (interactive=%s)', async interactive => {
        const container = document.createElement('div');
        const legacyListener = vi.fn();
        container.addEventListener('click', legacyListener);
        document.body.appendChild(container);
        const wrapper = mount(MovieCard, {
            attachTo: container,
            props: { movie: { id: 44, title: 'Dial accessibile' }, interactive }
        });

        try {
            const trigger = wrapper.get('.movie-action-dial-trigger');
            const actions = wrapper.get('.card-actions.movie-action-dial .movie-actions');
            expect(trigger.element.tagName).toBe('BUTTON');
            expect(trigger.attributes('type')).toBe('button');
            expect(trigger.attributes('aria-expanded')).toBe('false');
            expect(trigger.attributes('aria-controls')).toBe(actions.attributes('id'));
            expect(actions.attributes('id')).toBeTruthy();
            expect(actions.attributes('role')).toBe('group');
            expect(actions.attributes('aria-hidden')).toBe('true');
            expect(actions.element.hasAttribute('inert')).toBe(true);

            (trigger.element as HTMLButtonElement).focus();
            await trigger.trigger('click');
            expect(trigger.attributes('aria-expanded')).toBe('true');
            expect(actions.attributes('aria-hidden')).toBe('false');
            expect(actions.element.hasAttribute('inert')).toBe(false);

            const action = actions.get('[data-action="watched"]');
            (action.element as HTMLButtonElement).focus();
            await action.trigger('keydown', { key: 'Escape' });
            expect(trigger.attributes('aria-expanded')).toBe('false');
            expect(actions.attributes('aria-hidden')).toBe('true');
            expect(actions.element.hasAttribute('inert')).toBe(true);
            expect(document.activeElement).toBe(trigger.element);

            await trigger.trigger('click');
            document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
            await wrapper.vm.$nextTick();
            expect(trigger.attributes('aria-expanded')).toBe('false');
            expect(wrapper.emitted('open')).toBeUndefined();
            expect(wrapper.emitted('action')).toBeUndefined();
            expect(legacyListener).not.toHaveBeenCalled();
        } finally {
            wrapper.unmount();
        }
    });

    it('associa i controlli a gruppi distinti anche tra card montate in isole Vue separate', () => {
        const first = mount(MovieCard, { props: { movie: { id: 44, title: 'Prima isola' } } });
        const second = mount(MovieCard, { props: { movie: { id: 44, title: 'Seconda isola' } } });
        try {
            const firstId = first.get('.movie-action-dial-trigger').attributes('aria-controls');
            const secondId = second.get('.movie-action-dial-trigger').attributes('aria-controls');
            expect(firstId).not.toBe(secondId);
            expect(first.get('.movie-actions').attributes('id')).toBe(firstId);
            expect(second.get('.movie-actions').attributes('id')).toBe(secondId);
        } finally {
            first.unmount();
            second.unmount();
        }
    });

    it('apre il dial solo con hover del mouse e conserva il passaggio e il focus tra le azioni', async () => {
        vi.useFakeTimers();
        let supportsHover = true;
        const matchMedia = vi.fn((query: string) => ({
            matches: supportsHover && query === '(hover: hover) and (pointer: fine)',
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn()
        }));
        vi.stubGlobal('matchMedia', matchMedia);
        const wrapper = mount(MovieCard, {
            attachTo: document.body,
            props: { movie: { id: 45, title: 'Dial con puntatore' } }
        });

        try {
            const dial = wrapper.get('.card-actions.movie-action-dial');
            const trigger = wrapper.get('.movie-action-dial-trigger');
            await trigger.trigger('pointerenter', { pointerType: 'touch' });
            expect(trigger.attributes('aria-expanded')).toBe('false');

            supportsHover = false;
            await trigger.trigger('pointerenter', { pointerType: 'mouse' });
            expect(trigger.attributes('aria-expanded')).toBe('false');

            supportsHover = true;
            await trigger.trigger('pointerenter', { pointerType: 'mouse' });
            expect(trigger.attributes('aria-expanded')).toBe('true');
            await dial.trigger('pointerleave', { pointerType: 'mouse' });
            await vi.advanceTimersByTimeAsync(100);
            expect(trigger.attributes('aria-expanded')).toBe('true');
            await dial.trigger('pointerenter', { pointerType: 'mouse' });
            await vi.advanceTimersByTimeAsync(140);
            expect(trigger.attributes('aria-expanded')).toBe('true');

            await dial.trigger('pointerleave', { pointerType: 'mouse' });
            await vi.advanceTimersByTimeAsync(140);
            expect(trigger.attributes('aria-expanded')).toBe('false');

            await trigger.trigger('click');
            (wrapper.get('[data-action="watchlist"]').element as HTMLButtonElement).focus();
            await dial.trigger('pointerleave', { pointerType: 'mouse' });
            await vi.advanceTimersByTimeAsync(140);
            expect(trigger.attributes('aria-expanded')).toBe('true');
        } finally {
            wrapper.unmount();
            vi.useRealTimers();
            vi.unstubAllGlobals();
        }
    });

    it.each([false, true])('conserva il dispatch originale delle azioni dal dial (interactive=%s)', async interactive => {
        const container = document.createElement('div');
        const legacyListener = vi.fn();
        container.addEventListener('click', legacyListener);
        document.body.appendChild(container);
        const movie = { id: 46, title: 'Azione dal dial' };
        const wrapper = mount(MovieCard, { attachTo: container, props: { movie, interactive } });

        try {
            await wrapper.get('.movie-action-dial-trigger').trigger('click');
            const button = wrapper.get('[data-action="watchlist"]');
            await button.trigger('click');
            expect(wrapper.emitted('open')).toBeUndefined();
            if (interactive) {
                expect(wrapper.emitted('action')).toEqual([['watchlist', movie, button.element]]);
                expect(legacyListener).not.toHaveBeenCalled();
            } else {
                expect(wrapper.emitted('action')).toBeUndefined();
                expect(legacyListener).toHaveBeenCalledOnce();
                expect(legacyListener.mock.calls[0][0].target).toBe(button.element);
            }
        } finally {
            wrapper.unmount();
        }
    });

    it('usa una locandina alleggerita e dà priorità soltanto alle prime otto', () => {
        const movie = {
            id: 7,
            title: 'Poster ottimizzato',
            posterPath: 'https://image.tmdb.org/t/p/original/example.jpg',
            releaseDate: '2026-07-31'
        };
        const first = mount(MovieCard, { props: { movie, index: 0 } });
        const ninth = mount(MovieCard, { props: { movie, index: 8 } });

        expect(first.get('img').attributes('src')).toContain('/w342/');
        expect(first.get('img').attributes('decoding')).toBe('async');
        expect(first.get('img').attributes('fetchpriority')).toBe('high');
        expect(ninth.get('img').attributes('fetchpriority')).toBe('low');
    });

    it('limita lo stagger delle animazioni nelle collezioni lunghe', () => {
        const wrapper = mount(MovieCard, {
            props: { movie: { id: 90, title: 'Card lontana' }, index: 90 }
        });

        expect(wrapper.get('.movie-card').attributes('style')).toContain('animation-delay: 0.48s');
    });

    it('renderizza le azioni watchlist e lo stato CineClub senza cambiare i data-action', () => {
        window.cineclubMembership = {
            isMember: false,
            hasClubs: true,
            proposedTmdbIds: new Set([42])
        } as typeof window.cineclubMembership;
        const wrapper = mount(MovieCard, {
            props: {
                movie: { id: 42, title: 'Proposta' },
                showRemoveButton: true,
                currentListType: 'watchlist'
            }
        });

        expect(wrapper.get('[data-action="remove"]').exists()).toBe(true);
        expect(wrapper.get('[data-action="move-to-watched"]').exists()).toBe(true);
        expect(wrapper.get('[data-action="proponi-club"]').classes()).toContain('proposto');
        expect(wrapper.get('[data-action="proponi-club"]').attributes('disabled')).toBeUndefined();
    });

    it('mostra la terza azione catalogo solo su richiesta e la emette senza aprire il dettaglio', async () => {
        window.cineclubMembership = { isMember: false, hasClubs: true } as typeof window.cineclubMembership;
        const container = document.createElement('div');
        const legacyListener = vi.fn();
        container.addEventListener('click', legacyListener);
        document.body.appendChild(container);
        const movie = { id: 42, title: 'Proposta catalogo' };
        const wrapper = mount(MovieCard, {
            attachTo: container,
            props: { movie, interactive: true, showCineClubProposalButton: true }
        });

        const actions = wrapper.get('.card-actions').findAll('button[data-action]');
        expect(actions.map(button => button.attributes('data-action')))
            .toEqual(['watchlist', 'watched', 'proponi-club']);
        expect(actions[2].classes()).toContain('proponi-al-club-btn');
        expect(actions[2].find('i').classes()).toContain('fa-users');

        await actions[2].trigger('click');
        expect(wrapper.emitted('action')?.[0]).toEqual(['proponi-club', movie, actions[2].element]);
        expect(wrapper.emitted('open')).toBeUndefined();
        expect(legacyListener).not.toHaveBeenCalled();
    });

    it('nasconde la proposta catalogo senza club e per impostazione predefinita', async () => {
        const movie = { id: 42, title: 'Catalogo' };
        window.cineclubMembership = { isMember: false, hasClubs: false } as typeof window.cineclubMembership;
        const wrapper = mount(MovieCard, {
            props: { movie, showCineClubProposalButton: true }
        });
        expect(wrapper.find('[data-action="proponi-club"]').exists()).toBe(false);
        expect(wrapper.get('.card-actions').findAll('button[data-action]'))
            .toHaveLength(2);

        window.cineclubMembership = { isMember: true, hasClubs: true } as typeof window.cineclubMembership;
        const defaultWrapper = mount(MovieCard, { props: { movie } });
        expect(defaultWrapper.find('[data-action="proponi-club"]').exists()).toBe(false);
        await wrapper.setProps({ showCineClubProposalButton: false });
        expect(wrapper.find('[data-action="proponi-club"]').exists()).toBe(false);
    });

    it('inoltra l’opzione CineClub nella collection e lascia il click al container legacy', async () => {
        window.cineclubMembership = { isMember: false, hasClubs: true } as typeof window.cineclubMembership;
        const container = document.createElement('div');
        const legacyListener = vi.fn();
        container.addEventListener('click', legacyListener);
        document.body.appendChild(container);
        const wrapper = mount(MovieCardCollection, {
            attachTo: container,
            props: {
                movies: [{ id: 42, title: 'Proposta delegata' }],
                options: { showCineClubProposalButton: true }
            }
        });
        const button = wrapper.get('[data-action="proponi-club"]');
        await button.trigger('click');
        expect(legacyListener).toHaveBeenCalledOnce();
        expect(wrapper.find('[data-action="proponi-club"]').exists()).toBe(true);
    });

    it('usa binding testuali per i contenuti API e conserva la delegazione sul container', async () => {
        const container = document.createElement('div');
        const listener = vi.fn();
        container.addEventListener('click', listener);
        document.body.appendChild(container);

        renderMovieCards(container, [{
            id: 9,
            title: '<img src=x onerror=alert(1)>',
            releaseDate: '2026-07-31'
        }]);

        expect(container.querySelector('.movie-title')?.textContent).toBe('<img src=x onerror=alert(1)>');
        expect(container.querySelector('.movie-title img')).toBeNull();
        (container.querySelector('[data-action="watchlist"]') as HTMLButtonElement).click();
        expect(listener).toHaveBeenCalledOnce();
    });

    it('recupera il container se il controller legacy ha sostituito le card', () => {
        const container = document.createElement('div');
        document.body.appendChild(container);
        renderMovieCards(container, [{ id: 1, title: 'Prima versione' }]);

        container.innerHTML = '<div class="tab-loading">Caricamento...</div>';
        renderMovieCards(container, [{ id: 2, title: 'Versione aggiornata' }]);

        expect(container.querySelector('.tab-loading')).toBeNull();
        expect(container.querySelector('[data-movie-id="2"]')).not.toBeNull();
        expect(container.textContent).toContain('Versione aggiornata');
    });

    it('supporta la vista lista con gli stessi selettori operativi', () => {
        const wrapper = mount(MovieCard, {
            props: {
                movie: { id: 3, title: 'Vista elenco', runtime: 125 },
                viewMode: 'list',
                showRemoveButton: true,
                currentListType: 'watched'
            }
        });

        expect(wrapper.get('.movie-list-item').attributes('data-movie-id')).toBe('3');
        expect(wrapper.get('[data-action="remove"]').exists()).toBe(true);
        expect(wrapper.get('[data-action="view-rating"]').exists()).toBe(true);
        expect(wrapper.get('[data-action="complete-watch-date"]').exists()).toBe(true);
        expect(wrapper.text()).toContain('2h 5m');
    });

    it('nasconde l’azione completa data quando la visione è già datata', () => {
        const wrapper = mount(MovieCard, {
            props: {
                movie: { id: 4, title: 'Visione datata', watchDate: '2026-08-11' },
                showRemoveButton: true,
                currentListType: 'watched'
            }
        });

        expect(wrapper.find('[data-action="complete-watch-date"]').exists()).toBe(false);
    });

    it('emette eventi tipizzati e isola i click quando la card e interattiva', async () => {
        const container = document.createElement('div');
        const legacyListener = vi.fn();
        container.addEventListener('click', legacyListener);
        document.body.appendChild(container);
        const wrapper = mount(MovieCard, {
            attachTo: container,
            props: {
                movie: { id: 15, title: 'Card interattiva' },
                showRemoveButton: true,
                currentListType: 'watchlist',
                interactive: true
            }
        });

        await wrapper.get('[data-action="move-to-watched"]').trigger('click');
        expect(wrapper.emitted('action')?.[0]?.slice(0, 2)).toEqual([
            'move-to-watched',
            { id: 15, title: 'Card interattiva' }
        ]);
        expect(legacyListener).not.toHaveBeenCalled();

        await wrapper.get('.movie-info').trigger('click');
        expect(wrapper.emitted('open')?.[0]).toEqual([{ id: 15, title: 'Card interattiva' }]);
    });

    it('espone un pulsante titolo nativo quando la card e interattiva', async () => {
        const container = document.createElement('div');
        const legacyListener = vi.fn();
        container.addEventListener('click', legacyListener);
        document.body.appendChild(container);
        const wrapper = mount(MovieCard, {
            attachTo: container,
            props: {
                movie: { id: 21, title: 'Titolo cliccabile' },
                interactive: true
            }
        });

        const titleButton = wrapper.get('.movie-title-button');
        expect(titleButton.element.tagName).toBe('BUTTON');
        expect(titleButton.attributes('type')).toBe('button');

        await titleButton.trigger('click');
        expect(wrapper.emitted('open')).toHaveLength(1);
        expect(wrapper.emitted('open')?.[0]).toEqual([{ id: 21, title: 'Titolo cliccabile' }]);
        expect(wrapper.emitted('action')).toBeUndefined();
        expect(legacyListener).not.toHaveBeenCalled();
    });

    it('mantiene il titolo nativo nelle card legacy e delega il click una sola volta', async () => {
        const container = document.createElement('div');
        const legacyListener = vi.fn();
        container.addEventListener('click', legacyListener);
        document.body.appendChild(container);
        const wrapper = mount(MovieCard, {
            attachTo: container,
            props: { movie: { id: 24, title: 'Titolo statico' } }
        });

        const title = wrapper.get('.movie-title-button');
        expect(title.element.tagName).toBe('BUTTON');
        (title.element as HTMLButtonElement).focus();
        expect(document.activeElement).toBe(title.element);
        await title.trigger('click');
        expect(legacyListener).toHaveBeenCalledOnce();
        expect(wrapper.emitted('open')).toBeUndefined();
    });

    it('riflette selezione e modalita selezione su riga e titolo elenco', () => {
        const wrapper = mount(MovieCard, {
            props: {
                movie: { id: 22, title: 'Riga selezionata' },
                viewMode: 'list',
                interactive: true,
                selected: true,
                selectionMode: true
            }
        });

        expect(wrapper.get('.movie-list-item').classes()).toContain('selected');
        expect(wrapper.get('.movie-list-title-button').attributes('aria-pressed')).toBe('true');
    });

    it('nasconde le azioni di riga quando l inspector le possiede', () => {
        const wrapper = mount(MovieCard, {
            props: {
                movie: { id: 23, title: 'Solo inspector' },
                viewMode: 'list',
                showRemoveButton: true,
                currentListType: 'watchlist',
                interactive: true,
                selectionMode: true
            }
        });

        expect(wrapper.find('.movie-list-actions').exists()).toBe(false);
        expect(wrapper.find('[data-action="remove"]').exists()).toBe(false);
        expect(wrapper.find('[data-action="move-to-watched"]').exists()).toBe(false);
    });
});
