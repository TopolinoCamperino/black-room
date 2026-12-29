// @vitest-environment jsdom

import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MovieDetail from '../src/app/features/movies/MovieDetail.vue';
import { MovieDetailController } from '../src/app/features/movies/mount-movie-detail';
import type {
    MovieDetailModel,
    MovieReferer,
    MovieUserStatus,
    MovieVideo
} from '../src/app/features/movies/movie.contract';

interface DetailExposed {
    show(movie: MovieDetailModel, status?: MovieUserStatus | null, referer?: MovieReferer | null): Promise<void>;
    hide(): void;
    updateActionButtons(status: MovieUserStatus | null, movieId?: number | string, userRating?: number | null): void;
    updateCineClubProposalState(proposed: boolean): void;
    showActionFeedback(action: MovieUserStatus): void;
}

const movie: MovieDetailModel = {
    id: 550,
    title: 'Fight Club',
    posterPath: 'https://image.tmdb.org/t/p/w500/poster.jpg',
    backdropPath: 'https://image.tmdb.org/t/p/original/backdrop.jpg',
    year: 1999,
    runtime: 139,
    rating: 8.4,
    genres: [{ name: 'Dramma' }],
    overview: 'Un impiegato insonne incontra Tyler Durden.',
    director: 'David Fincher',
    cast: [{ name: 'Edward Norton' }, { name: 'Brad Pitt' }],
    productionCountries: [{ name: 'USA' }],
    budget: 63_000_000
};

function prepareModal(): HTMLElement {
    document.body.innerHTML = `
        <div id="movie-modal" class="modal">
            <div class="modal-backdrop"></div>
            <div class="modal-content"><div id="movie-detail-vue-root"></div></div>
        </div>
    `;
    return document.getElementById('movie-detail-vue-root') as HTMLElement;
}

beforeEach(() => {
    window.i18n = undefined;
    window.cineclubMembership = undefined;
});

afterEach(() => {
    document.body.style.overflow = '';
    document.body.innerHTML = '';
});

describe('dettaglio film Vue', () => {
    it('mostra dati, metadati, stato utente e trailer mantenendo gli ID pubblici', async () => {
        const loadVideos = vi.fn().mockResolvedValue([
            { key: 'trailer-550', site: 'YouTube', type: 'Trailer' }
        ]);
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(),
            props: { loadVideos }
        });
        const exposed = wrapper.vm as unknown as DetailExposed;

        await exposed.show(movie, 'watchlist');
        await flushPromises();

        expect(document.getElementById('movie-modal')?.classList.contains('show')).toBe(true);
        expect(wrapper.get('#modal-title').text()).toBe('Fight Club');
        expect(wrapper.get('#modal-runtime').text()).toContain('2h 19m');
        expect(wrapper.get('#modal-genres').text()).toContain('Dramma');
        expect(wrapper.get('.movie-metadata').text()).toContain('David Fincher');
        expect(wrapper.get('[data-action="watchlist"]').classes()).toContain('active');
        expect(wrapper.find('.detail-trailer-button').exists()).toBe(false);
        expect(wrapper.get('#trailer-container').isVisible()).toBe(true);
        expect(wrapper.get('#youtube-player iframe').attributes('src')).toContain('trailer-550');
        expect(wrapper.get('#youtube-player iframe').attributes('src')).toContain('autoplay=0');
        expect(wrapper.get('#youtube-player iframe').attributes('src')).not.toContain('origin=');
        expect(wrapper.get('.trailer-title i').classes()).toContain('fa-play');
        expect(wrapper.get('.movie-detail-media').find('#youtube-player').exists()).toBe(false);
        expect(wrapper.get('.movie-info').find('#youtube-player').exists()).toBe(true);
        expect(wrapper.get('.movie-detail-heading').find('[data-action="watchlist"]').exists()).toBe(true);
        expect(wrapper.get('.movie-detail-heading [data-action="watchlist"]').text()).toBe('Da vedere');
        expect(wrapper.get('.movie-detail-heading [data-action="watchlist"]').attributes('aria-pressed')).toBe('true');
        expect(wrapper.find('.movie-detail-controls [data-action="watchlist"]').exists()).toBe(false);
        expect(wrapper.get('.movie-detail-controls').find('[data-action="watched"]').exists()).toBe(true);
        expect(wrapper.get('#modal-rating').text()).toBe('8.4/10');
        expect(wrapper.get('.movie-director').text()).toBe('Di David Fincher');
        expect(wrapper.get('.modal-close').attributes('aria-label')).toBe('Chiudi');
        expect(wrapper.get('.modal-close').classes()).not.toContain('back-btn');
        expect(document.activeElement).toBe(wrapper.get('.modal-close').element);
        expect(loadVideos).toHaveBeenCalledWith(550);
    });

    it('mantiene la sezione Trailer senza video e usa il trailer già presente nei dati del film', async () => {
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(), props: { loadVideos: async () => [] }
        });
        const exposed = wrapper.vm as unknown as DetailExposed;
        await exposed.show(movie);
        expect(wrapper.get('#trailer-container').isVisible()).toBe(true);
        expect(wrapper.get('#trailer-container [role="status"]').text()).toBe('Trailer non disponibile per questo film.');
        expect(wrapper.find('#youtube-player iframe').exists()).toBe(false);

        await exposed.show({ ...movie, trailerKey: 'existing-trailer' });
        expect(wrapper.get('#youtube-player iframe').attributes('src')).toContain('existing-trailer');
        expect(wrapper.find('#trailer-container [role="status"]').exists()).toBe(false);
        exposed.hide();
        await flushPromises();
        expect(wrapper.find('#youtube-player iframe').exists()).toBe(false);
        wrapper.unmount();
    });

    it('non segnala come Da Vedere un film senza stato e aggiorna il flag solo dopo conferma', async () => {
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(),
            props: { loadVideos: vi.fn().mockResolvedValue([]) }
        });
        const exposed = wrapper.vm as unknown as DetailExposed;

        await exposed.show(movie, null);
        expect(wrapper.find('.movie-detail-heading [data-action="watchlist"]').exists()).toBe(false);
        expect(wrapper.get('.movie-detail-heading .movie-collection-status').text()).toContain('Non in lista');
        expect(wrapper.get('.movie-detail-heading .movie-collection-status').attributes('data-list-status')).toBe('none');
        expect(wrapper.find('.movie-detail-heading [data-action="watchlist"]').exists()).toBe(false);
        const addButton = wrapper.get('.movie-detail-controls [data-action="watchlist"]');
        expect(addButton.text()).toContain('Aggiungi a Da Vedere');
        expect(addButton.attributes('aria-pressed')).toBe('false');
        expect(addButton.attributes('disabled')).toBeUndefined();
        expect(wrapper.get('[data-action="watched"]').attributes('disabled')).toBeUndefined();
        expect(wrapper.get('[data-action="watched"]').classes()).toContain('is-secondary');

        await addButton.trigger('click');
        expect(wrapper.emitted('movieAction')?.at(-1)?.[0]).toMatchObject({ movieId: 550, action: 'watchlist' });
        expect(wrapper.find('.movie-detail-heading [data-action="watchlist"]').exists()).toBe(false);
        expect(wrapper.find('.movie-detail-controls [data-action="watchlist"]').exists()).toBe(true);

        exposed.updateActionButtons('watchlist');
        await flushPromises();
        expect(wrapper.get('.movie-detail-heading [data-action="watchlist"]').text()).toBe('Da vedere');
        expect(wrapper.get('.movie-detail-heading [data-action="watchlist"]').attributes('aria-pressed')).toBe('true');
        expect(wrapper.find('.movie-detail-controls [data-action="watchlist"]').exists()).toBe(false);
        wrapper.unmount();
    });

    it('rimuove il flag Da Vedere quando cambia film e offre lo spostamento per i film Visti', async () => {
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(),
            props: { loadVideos: vi.fn().mockResolvedValue([]) }
        });
        const exposed = wrapper.vm as unknown as DetailExposed;

        await exposed.show(movie, 'watchlist');
        expect(wrapper.find('.movie-detail-heading [data-action="watchlist"]').exists()).toBe(true);
        await exposed.show({ ...movie, id: 551, title: 'Se7en' }, null);
        expect(wrapper.find('.movie-detail-heading [data-action="watchlist"]').exists()).toBe(false);
        expect(wrapper.get('.movie-detail-controls [data-action="watchlist"]').text()).toContain('Aggiungi a Da Vedere');

        await exposed.show(movie, 'watched');
        expect(wrapper.find('.movie-detail-heading [data-action="watchlist"]').exists()).toBe(false);
        expect(wrapper.get('.movie-detail-heading .movie-collection-status').text()).toContain('Visto');
        expect(wrapper.get('.movie-detail-heading .movie-collection-status').attributes('data-list-status')).toBe('watched');
        expect(wrapper.find('[data-action="watched"]').exists()).toBe(false);
        const moveButton = wrapper.get('.movie-detail-controls [data-action="watchlist"]');
        expect(moveButton.text()).toContain('Sposta in Da Vedere');
        expect(moveButton.attributes('aria-pressed')).toBe('false');
        await moveButton.trigger('click');
        expect(wrapper.emitted('movieAction')?.at(-1)?.[0]).toMatchObject({ movieId: 550, action: 'watchlist' });
        expect(wrapper.find('.movie-detail-heading [data-action="watchlist"]').exists()).toBe(false);
        wrapper.unmount();
    });

    it('aggiorna tutti i controlli dopo il salvataggio e ignora conferme di un altro film', async () => {
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(), props: { loadVideos: async () => [] }
        });
        const exposed = wrapper.vm as unknown as DetailExposed;
        await exposed.show(movie, 'watchlist');
        exposed.updateActionButtons('watched', 999, 9);
        await flushPromises();
        expect(wrapper.get('[data-list-status]').attributes('data-list-status')).toBe('watchlist');
        expect(wrapper.find('[data-action="watched"]').exists()).toBe(true);

        exposed.updateActionButtons('watched', String(movie.id), 0);
        await flushPromises();
        expect(wrapper.get('[data-list-status]').text()).toBe('Visto');
        expect(wrapper.find('[data-action="watched"]').exists()).toBe(false);
        expect(wrapper.get('[data-action="watchlist"]').text()).toContain('Sposta in Da Vedere');
        expect(wrapper.get('[data-action="view-rating"]').exists()).toBe(true);
        expect(wrapper.get('.movie-personal-rating').text()).toBe('0.0/10');
        expect(wrapper.get('.movie-rating-summary dt').text()).toBe('Il tuo voto');
        expect(wrapper.get('#modal-rating').text()).toBe('8.4/10');

        exposed.updateActionButtons('watchlist', movie.id);
        await flushPromises();
        expect(wrapper.get('[data-list-status]').text()).toBe('Da vedere');
        expect(wrapper.find('.movie-detail-controls [data-action="watchlist"]').exists()).toBe(false);
        expect(wrapper.get('[data-action="watched"]').text()).toContain('Segna come visto');
        expect(wrapper.find('[data-action="view-rating"]').exists()).toBe(false);
        wrapper.unmount();
    });

    it('emette un contratto azione tipizzato e non interpreta HTML esterno', async () => {
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(),
            props: { loadVideos: vi.fn().mockResolvedValue([]) }
        });
        const exposed = wrapper.vm as unknown as DetailExposed;
        await exposed.show({
            ...movie,
            title: '<img src=x onerror=alert(1)>',
            overview: '<script>alert(1)</script>'
        });

        await wrapper.get('[data-action="watched"]').trigger('click');
        const detail = wrapper.emitted('movieAction')?.[0]?.[0] as { movieId: number; action: string };
        expect(detail).toMatchObject({ movieId: 550, action: 'watched' });
        expect(wrapper.get('#modal-title').text()).toBe('<img src=x onerror=alert(1)>');
        expect(wrapper.find('#modal-title img').exists()).toBe(false);
        expect(wrapper.find('#modal-overview script').exists()).toBe(false);
    });

    it('mostra un voto personale pari a zero e inoltra la rimozione', async () => {
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(),
            props: { loadVideos: vi.fn().mockResolvedValue([]) }
        });
        const exposed = wrapper.vm as unknown as DetailExposed;
        await exposed.show({ ...movie, userRating: 0 }, 'watched');

        expect(wrapper.get('.movie-personal-rating').text()).toBe('0.0/10');
        await wrapper.get('[data-action="remove"]').trigger('click');
        expect(wrapper.emitted('movieAction')?.at(-1)?.[0]).toMatchObject({ movieId: 550, action: 'remove' });
        exposed.updateActionButtons(null);
        await flushPromises();
        expect(wrapper.get('.movie-personal-rating').text()).toBe('Non ancora valutato');
        wrapper.unmount();
    });

    it('mostra i suggerimenti con il poster quando manca lo sfondo e apre il film', async () => {
        prepareModal();
        const selected = vi.fn();
        window.addEventListener('movieSelected', selected);
        const controller = new MovieDetailController({
            loadVideos: vi.fn().mockResolvedValue([]),
            loadRecommendations: vi.fn().mockResolvedValue([{
                id: 551, title: 'Se7en', posterPath: '/se7en.jpg', backdropPath: null
            }])
        });
        await controller.show(movie);
        await flushPromises();

        const recommendation = document.querySelector<HTMLButtonElement>('.movie-similar button')!;
        expect(recommendation.querySelector('img')?.src).toContain('/w500/se7en.jpg');
        recommendation.click();
        expect(selected).toHaveBeenCalledOnce();
        expect(selected.mock.calls[0][0]).toMatchObject({ detail: { movieId: 551 } });
        window.removeEventListener('movieSelected', selected);
    });

    it('ignora suggerimenti obsoleti dopo un cambio film e dopo la chiusura', async () => {
        type Recommendation = { id: number; title: string; posterPath?: string; backdropPath?: string | null };
        const pending = new Map<number, (films: Recommendation[]) => void>();
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(),
            props: {
                loadVideos: vi.fn().mockResolvedValue([]),
                loadRecommendations: (movieId: number | string) => new Promise<Recommendation[]>(resolve => {
                    pending.set(Number(movieId), resolve);
                })
            }
        });
        const exposed = wrapper.vm as unknown as DetailExposed;

        await exposed.show(movie);
        await exposed.show({ ...movie, id: 551, title: 'Se7en' });
        pending.get(550)?.([{ id: 552, title: 'Old suggestion' }]);
        await flushPromises();
        expect(wrapper.find('.movie-similar').exists()).toBe(false);

        pending.get(551)?.([{ id: 553, title: 'Current suggestion' }]);
        await flushPromises();
        expect(wrapper.get('.movie-similar').text()).toContain('Current suggestion');

        await exposed.show({ ...movie, id: 554, title: 'Arrival' });
        exposed.hide();
        pending.get(554)?.([{ id: 555, title: 'Late suggestion' }]);
        await flushPromises();
        expect(wrapper.find('.movie-similar').exists()).toBe(false);
        expect(document.getElementById('movie-modal')?.classList.contains('show')).toBe(false);
        wrapper.unmount();
    });

    it('mostra gli stati di tutti i CineClub insieme allo stato personale, anche senza club aperto', async () => {
        const loadCineClubStatuses = vi.fn().mockResolvedValue([
            { clubId:'club-a',clubName:'Il cinema del venerdì',proposed:true,watched:false },
            { clubId:'club-b',clubName:'Sala <img src=x>',proposed:false,watched:true }
        ]);
        const wrapper = mount(MovieDetail, {
            attachTo:prepareModal(), props:{loadVideos:async () => [],loadCineClubStatuses}
        });
        try {
            await (wrapper.vm as unknown as DetailExposed).show(movie, 'watchlist');
            await flushPromises();
            expect(loadCineClubStatuses).toHaveBeenCalledWith(550);
            expect(wrapper.get('[data-list-status="watchlist"]').text()).toContain('Da vedere');
            expect(wrapper.get('[data-club-status="proposed"]').text()).toContain('Proposto al CineClub · Il cinema del venerdì');
            expect(wrapper.get('[data-club-status="watched"]').text()).toContain('Visto con CineClub · Sala <img src=x>');
            expect(wrapper.get('[data-club-status="watched"]').find('img').exists()).toBe(false);
        } finally { wrapper.unmount(); }
    });

    it('scarta gli stati di una scheda precedente e le risposte arrivate dopo la chiusura', async () => {
        type Statuses = Array<{clubId:string;clubName:string;proposed:boolean;watched:boolean}>;
        const pending = new Map<number | string, (statuses:Statuses) => void>();
        const loadCineClubStatuses = vi.fn((id:number | string) => new Promise<Statuses>(resolve => { pending.set(id,resolve); }));
        const wrapper = mount(MovieDetail, { attachTo:prepareModal(),props:{loadVideos:async () => [],loadCineClubStatuses} });
        const exposed = wrapper.vm as unknown as DetailExposed;
        try {
            await exposed.show(movie);
            await exposed.show({...movie,id:551,title:'Altro film'});
            pending.get(551)?.([{clubId:'new',clubName:'Club corretto',proposed:false,watched:true}]);
            await flushPromises();
            pending.get(550)?.([{clubId:'old',clubName:'Risposta vecchia',proposed:true,watched:false}]);
            await flushPromises();
            expect(wrapper.find('[data-club-id="old"]').exists()).toBe(false);
            expect(wrapper.get('[data-club-id="new"]').text()).toContain('Club corretto');
            await exposed.show({...movie,id:552});
            expect(wrapper.find('.movie-club-status').exists()).toBe(false);
            exposed.hide();
            pending.get(552)?.([{clubId:'closed',clubName:'Risposta chiusa',proposed:true,watched:true}]);
            await flushPromises();
            expect(wrapper.find('.movie-club-status').exists()).toBe(false);
        } finally { wrapper.unmount(); }
    });

    it('aggiorna i tag dopo le azioni sul film corrente e ignora gli altri film', async () => {
        const loadCineClubStatuses = vi.fn()
            .mockResolvedValueOnce([{clubId:'a',clubName:'Sala A',proposed:true,watched:false}])
            .mockResolvedValue([{clubId:'a',clubName:'Sala A',proposed:false,watched:true}]);
        const wrapper = mount(MovieDetail, { attachTo:prepareModal(),props:{loadVideos:async () => [],loadCineClubStatuses} });
        try {
            await (wrapper.vm as unknown as DetailExposed).show(movie, 'watched');
            await flushPromises();
            document.dispatchEvent(new CustomEvent('cineclubFilmChanged',{detail:{tmdbId:999,clubId:'a'}}));
            await flushPromises();
            expect(loadCineClubStatuses).toHaveBeenCalledTimes(1);
            document.dispatchEvent(new CustomEvent('cineclubFilmChanged',{detail:{tmdbId:550,clubId:'a'}}));
            await flushPromises();
            expect(wrapper.find('[data-club-status="proposed"]').exists()).toBe(false);
            expect(wrapper.get('[data-club-status="watched"]').text()).toContain('Sala A');
            expect(wrapper.get('[data-list-status="watched"]').text()).toContain('Visto');
        } finally { wrapper.unmount(); }
    });

    it('mostra proposta CineClub e relativo stato per i film Da Vedere', async () => {
        window.cineclubMembership = {
            isMember: true,
            proposedTmdbIds: new Set<number>()
        } as never;
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(),
            props: { loadVideos: vi.fn().mockResolvedValue([]) }
        });
        const exposed = wrapper.vm as unknown as DetailExposed;

        await exposed.show(movie, 'watchlist');
        expect(wrapper.get('.movie-state-panel--watchlist').text()).toContain('Puoi proporre questo film');
        expect(wrapper.find('.movie-state-panel__status').exists()).toBe(false);
        expect(wrapper.get('[data-action="proponi-club"]').text()).toContain('Proponi al CineClub');

        await wrapper.get('[data-action="proponi-club"]').trigger('click');
        const emitted = wrapper.emitted('movieAction')?.at(-1)?.[0] as { action: string };
        expect(emitted.action).toBe('proponi-club');

        exposed.updateCineClubProposalState(true);
        await flushPromises();
        expect(wrapper.get('.movie-state-panel--watchlist').text()).toContain('Questo film è già stato proposto');
        expect(wrapper.get('[data-action="proponi-club"]').attributes()).not.toHaveProperty('disabled');
        await wrapper.get('[data-action="proponi-club"]').trigger('click');
        expect(wrapper.emitted('movieAction')).toHaveLength(2);
    });

    it('permette ai membri di proporre anche un film trovato nella ricerca globale', async () => {
        window.cineclubMembership = { isMember: false, hasClubs: true, proposedTmdbIds: new Set<number>() } as never;
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(), props: { loadVideos: async () => [] }
        });
        const exposed = wrapper.vm as unknown as DetailExposed;
        await exposed.show(movie);
        await wrapper.get('[data-action="proponi-club"]').trigger('click');
        expect(wrapper.emitted('movieAction')?.at(-1)?.[0]).toMatchObject({ movieId: 550, action: 'proponi-club' });
        await exposed.show(movie, 'watched');
        expect(wrapper.find('[data-action="proponi-club"]').exists()).toBe(true);
        expect(wrapper.find('[data-action="view-rating"]').exists()).toBe(true);
        wrapper.unmount();
    });

    it('offre l’accesso alla recensione per i film Visti', async () => {
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(),
            props: { loadVideos: vi.fn().mockResolvedValue([]) }
        });
        const exposed = wrapper.vm as unknown as DetailExposed;

        await exposed.show(movie, 'watched');
        expect(wrapper.get('.movie-state-panel--watched').text()).toContain('Visualizza recensione');
        await wrapper.get('[data-action="view-rating"]').trigger('click');
        const emitted = wrapper.emitted('movieAction')?.at(-1)?.[0] as { action: string };
        expect(emitted.action).toBe('view-rating');
    });

    it('rispetta il ritorno al chiamante e chiude con Escape', async () => {
        const callback = vi.fn();
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(),
            props: { loadVideos: vi.fn().mockResolvedValue([]) }
        });
        const exposed = wrapper.vm as unknown as DetailExposed;
        await exposed.show(movie, null, { shouldHide: true, callback });

        expect(wrapper.get('.modal-close').classes()).toContain('back-btn');
        await wrapper.get('.modal-close').trigger('click');
        expect(callback).toHaveBeenCalledOnce();
        expect(document.getElementById('movie-modal')?.classList.contains('show')).toBe(false);

        await exposed.show(movie);
        expect(wrapper.get('.modal-close').attributes('aria-label')).toBe('Chiudi');
        await wrapper.get('.modal-close').trigger('click');
        expect(document.getElementById('movie-modal')?.classList.contains('show')).toBe(false);

        await exposed.show(movie);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(document.getElementById('movie-modal')?.classList.contains('show')).toBe(false);
        expect(document.body.style.overflow).toBe('');
    });

    it('non riattiva il dialogo quando un trailer termina dopo la chiusura', async () => {
        let finishVideos!: (videos: MovieVideo[]) => void;
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(),
            props: { loadVideos: () => new Promise(resolve => { finishVideos = resolve; }) }
        });
        const exposed = wrapper.vm as unknown as DetailExposed;
        const showing = exposed.show(movie);
        await flushPromises();
        exposed.hide();
        finishVideos([{ key: 'late-trailer', site: 'YouTube', type: 'Trailer' }]);
        await showing;
        expect(document.getElementById('movie-modal')?.getAttribute('aria-hidden')).toBe('true');
        expect(document.getElementById('movie-modal')?.classList.contains('show')).toBe(false);
        expect(wrapper.find('#youtube-player iframe').exists()).toBe(false);
        wrapper.unmount();
    });

    it('aggiorna scheda tecnica e sinossi al cambio lingua e rimuove il listener', async () => {
        let english = false;
        const listeners = new Set<(language: string) => void>();
        const englishText: Record<string, string> = { 'redesign.detail.synopsis': 'Synopsis', 'redesign.detail.facts': 'Film facts', 'modal.director': 'Director' };
        window.i18n = {
            t: (key: string) => english ? (englishText[key] ?? key) : key,
            addListener: (listener: (language: string) => void) => { listeners.add(listener); },
            removeListener: (listener: (language: string) => void) => { listeners.delete(listener); }
        } as never;
        const wrapper = mount(MovieDetail, {
            attachTo: prepareModal(), props: { loadVideos: async () => [] }
        });
        await (wrapper.vm as unknown as DetailExposed).show(movie);
        expect(wrapper.get('#movie-synopsis-title').text()).toBe('Sinossi');
        english = true;
        listeners.forEach(listener => listener('en'));
        await flushPromises();
        expect(wrapper.get('#movie-synopsis-title').text()).toBe('Synopsis');
        expect(wrapper.get('.movie-facts > summary').text()).toBe('Film facts');
        expect(wrapper.get('.movie-metadata dt').text()).toBe('Director');
        wrapper.unmount();
        expect(listeners.size).toBe(0);
    });

    it('rimonta il componente se il modal condiviso è stato usato dalla filmografia', async () => {
        prepareModal();
        const controller = new MovieDetailController({
            loadVideos: vi.fn().mockResolvedValue([])
        });
        controller.init();
        await controller.show(movie, 'watched');

        const content = document.querySelector('#movie-modal .modal-content') as HTMLElement;
        content.innerHTML = '<div class="person-detail">Filmografia</div>';
        await controller.show({ ...movie, id: 551, title: 'Se7en' });

        expect(content.querySelector('#movie-detail-vue-root')).not.toBeNull();
        expect(content.querySelector('#modal-title')?.textContent).toBe('Se7en');
        expect(content.querySelector('.person-detail')).toBeNull();
    });
});
