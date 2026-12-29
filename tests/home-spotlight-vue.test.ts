// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import type { MovieMetadataPatch, MovieSummary } from '../src/app/features/movies/movie.contract';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HomeSpotlight from '../src/app/features/home/HomeSpotlight.vue';
import { renderHomeSpotlight } from '../src/app/features/home/render-home-spotlight';

const movie = { id: 42, title: 'Arrival', releaseDate: '2016-11-11', backdropPath: '/arrival.jpg', rating: 7.9 };
beforeEach(() => { vi.useFakeTimers(); Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.body.innerHTML = '<div id="hero-spotlight" hidden></div>'; window.i18n = undefined; });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('scoperta editoriale', () => {
    const actions = () => ({ onOpenMovie: vi.fn(), onMarkWatched: vi.fn() });

    it('traduce il film corrente e prepara il successivo senza resettare la posizione', async () => {
        let language = 'it';
        const listeners = new Set<() => void>();
        window.i18n = { t: (key: string) => key, getCurrentLanguage: () => language,
            addListener: (listener: () => void) => listeners.add(listener), removeListener: (listener: () => void) => listeners.delete(listener) };
        const localizeMovies = vi.fn(async (items: MovieSummary[], locale: string) => items.map(item => ({ id:item.id,title:`${locale}:${item.id}` })));
        const callbacks = actions();
        const wrapper = mount(HomeSpotlight, { props: { movies:[movie,{ ...movie,id:43,title:'Secondo' },{ ...movie,id:44,title:'Terzo' }],localizeMovies,...callbacks } });
        await flushPromises();
        expect(localizeMovies.mock.calls[0][0].map(item => item.id)).toEqual([42,43]);
        await wrapper.get('[aria-label="Film successivo"]').trigger('click');
        await flushPromises();
        language = 'en';
        listeners.forEach(listener => listener());
        await flushPromises();
        expect(wrapper.get('h2').text()).toBe('en:43');
        expect(wrapper.text()).toContain('2 / 3');
        await wrapper.get('.btn-secondary').trigger('click');
        expect(callbacks.onMarkWatched).toHaveBeenCalledWith(expect.objectContaining({ id:43,title:'en:43',rating:7.9 }));
        wrapper.unmount();
        expect(listeners.size).toBe(0);
    });

    it('ignora una traduzione tardiva della lingua precedente', async () => {
        let language = 'it';
        const listeners = new Set<() => void>();
        let finishItalian!: (items: MovieMetadataPatch[]) => void;
        window.i18n = { t: (key: string) => key, getCurrentLanguage: () => language,
            addListener: (listener: () => void) => listeners.add(listener), removeListener: (listener: () => void) => listeners.delete(listener) };
        const italian = new Promise<MovieMetadataPatch[]>(resolve => { finishItalian = resolve; });
        const localizeMovies = vi.fn((_items: MovieSummary[], locale: string) => locale === 'it' ? italian : Promise.resolve([{ id:42,title:'English title' }]));
        const wrapper = mount(HomeSpotlight, { props: { movies:[movie],localizeMovies,...actions() } });
        language = 'en';
        listeners.forEach(listener => listener());
        await flushPromises();
        finishItalian([{ id:42,title:'Titolo italiano obsoleto' }]);
        await flushPromises();
        expect(wrapper.get('h2').text()).toBe('English title');
        wrapper.unmount();
    });

    it('ripristina le immagini localizzate dopo un errore della vecchia locandina', async () => {
        let language = 'it';
        const listeners = new Set<() => void>();
        window.i18n = { t: (key: string) => key, getCurrentLanguage: () => language,
            addListener: (listener: () => void) => listeners.add(listener), removeListener: (listener: () => void) => listeners.delete(listener) };
        const localizeMovies = vi.fn(async (_items: MovieSummary[], locale: string) => locale === 'en' ? [{ id:42,title:'English title',backdropPath:'/english.jpg' }] : []);
        const wrapper = mount(HomeSpotlight, { props: { movies:[movie],localizeMovies,...actions() } });
        await flushPromises();
        await wrapper.get('.home-spotlight-image').trigger('error');
        expect(wrapper.find('.home-spotlight-image').exists()).toBe(false);
        language = 'en';
        listeners.forEach(listener => listener());
        await flushPromises();
        expect(wrapper.get('.home-spotlight-image').attributes('src')).toContain('/english.jpg');
        wrapper.unmount();
    });

    it('mantiene carosello e azioni utilizzabili se la traduzione non è disponibile', async () => {
        const callbacks = actions();
        const localizeMovies = vi.fn().mockRejectedValue(new Error('offline'));
        const wrapper = mount(HomeSpotlight, { props: { movies:[movie],localizeMovies,...callbacks } });
        await flushPromises();
        expect(wrapper.get('h2').text()).toBe('Arrival');
        await wrapper.get('.btn-primary').trigger('click');
        expect(callbacks.onOpenMovie).toHaveBeenCalledExactlyOnceWith(42);
        wrapper.unmount();
    });

    it('apre i dettagli e segna il film corrente come visto senza link alla raccolta', async () => {
        const callbacks = actions();
        const wrapper = mount(HomeSpotlight, { props: { movies: [movie], ...callbacks } });
        await wrapper.get('.btn-primary').trigger('click');
        await wrapper.get('.btn-secondary').trigger('click');
        expect(callbacks.onOpenMovie).toHaveBeenCalledWith(42);
        expect(callbacks.onMarkWatched).toHaveBeenCalledWith(movie);
        expect(wrapper.text()).toContain('Da Vedere');
        expect(wrapper.text()).not.toContain('Apri Da Vedere');
        expect(wrapper.text()).not.toContain('Il cinema, a modo tuo.');
        expect(wrapper.text()).not.toContain('Aggiungi a Da Vedere');
    });

    it('permette di sfogliare manualmente la watchlist', async () => {
        const second = { ...movie, id: 43, title: 'Dune' };
        const callbacks = actions();
        const wrapper = mount(HomeSpotlight, { props: { movies: [movie, second], ...callbacks } });
        expect(wrapper.text()).toContain('Arrival');
        await wrapper.get('[aria-label="Film successivo"]').trigger('click');
        expect(wrapper.text()).toContain('Dune');
        await wrapper.get('[aria-label="Film precedente"]').trigger('click');
        expect(wrapper.text()).toContain('Arrival');
        expect(wrapper.findAll('.home-spotlight-carousel button')).toHaveLength(3);
    });

    it('usa esclusivamente la raccolta ricevuta e nasconde lo spotlight vuoto', () => {
        const callbacks = actions();
        renderHomeSpotlight([{ id: 'person-7', title: 'Una persona' }, { id: 1, title: 'Senza foto' }, movie], callbacks);
        const host = document.getElementById('hero-spotlight')!;
        expect(host.hidden).toBe(false);
        expect(host.textContent).toContain('Senza foto');
        expect(host.querySelector('img')).toBeNull();
        renderHomeSpotlight([], callbacks);
        expect(host.hidden).toBe(true);
        expect(host.childElementCount).toBe(0);
    });

    it('mantiene leggibili testo e azioni se la fotografia non si carica', async () => {
        const wrapper = mount(HomeSpotlight, { props: { movies: [movie], ...actions() } });
        await wrapper.get('img').trigger('error');
        expect(wrapper.find('img').exists()).toBe(false);
        expect(wrapper.text()).toContain('Arrival');
        expect(wrapper.findAll('button')).toHaveLength(2);
    });

    it('ripiega sul poster se il backdrop non si carica', async () => {
        const wrapper = mount(HomeSpotlight, { props: { movies: [{ ...movie, posterPath: '/poster.jpg' }], ...actions() } });
        await wrapper.get('img').trigger('error');
        expect(wrapper.get('img').attributes('src')).toContain('/w500/poster.jpg');
        await wrapper.get('img').trigger('error');
        expect(wrapper.find('img').exists()).toBe(false);
        expect(wrapper.text()).toContain('Arrival');
    });

    it('avanza automaticamente ogni sei secondi e si ferma su hover e focus', async () => {
        const second = { ...movie, id: 43, title: 'Dune' };
        const wrapper = mount(HomeSpotlight, { props: { movies: [movie, second], ...actions() } });
        await vi.advanceTimersByTimeAsync(5999);
        expect(wrapper.text()).toContain('Arrival');
        await vi.advanceTimersByTimeAsync(1);
        await wrapper.vm.$nextTick();
        expect(wrapper.text()).toContain('Dune');
        await wrapper.get('.home-spotlight').trigger('mouseenter');
        await vi.advanceTimersByTimeAsync(12000);
        expect(wrapper.text()).toContain('Dune');
        await wrapper.get('.home-spotlight').trigger('mouseleave');
        await vi.advanceTimersByTimeAsync(6000);
        expect(wrapper.text()).toContain('Arrival');
        await wrapper.get('.home-spotlight').trigger('focusin');
        await vi.advanceTimersByTimeAsync(12000);
        expect(wrapper.text()).toContain('Arrival');
        await wrapper.get('.home-spotlight').trigger('focusout', { relatedTarget: null });
        await vi.advanceTimersByTimeAsync(6000);
        expect(wrapper.text()).toContain('Dune');
    });

    it('offre pausa e ripresa accessibili e non crea timer multipli', async () => {
        const second = { ...movie, id: 43, title: 'Dune' };
        const wrapper = mount(HomeSpotlight, { props: { movies: [movie, second], ...actions() } });
        const pause = wrapper.get('[aria-label="Metti in pausa la riproduzione automatica"]');
        await wrapper.vm.$nextTick();
        expect(wrapper.get('.home-spotlight-carousel span').attributes('aria-live')).toBe('off');
        await pause.trigger('click');
        expect(wrapper.get('.home-spotlight-carousel span').attributes('aria-live')).toBe('polite');
        await vi.advanceTimersByTimeAsync(12000);
        expect(wrapper.text()).toContain('Arrival');
        await wrapper.get('[aria-label="Riprendi riproduzione automatica"]').trigger('click');
        await vi.advanceTimersByTimeAsync(6000);
        expect(wrapper.text()).toContain('Dune');
    });

    it('non avanza con un solo film e disattiva autoplay iniziale con movimento ridotto', async () => {
        const one = mount(HomeSpotlight, { props: { movies: [movie], ...actions() } });
        await vi.advanceTimersByTimeAsync(12000);
        expect(one.text()).toContain('Arrival');
        one.unmount();

        vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
        const second = { ...movie, id: 43, title: 'Dune' };
        const reduced = mount(HomeSpotlight, { props: { movies: [movie, second], ...actions() } });
        await vi.advanceTimersByTimeAsync(12000);
        expect(reduced.text()).toContain('Arrival');
        await reduced.get('[aria-label="Riprendi riproduzione automatica"]').trigger('click');
        await vi.advanceTimersByTimeAsync(6000);
        expect(reduced.text()).toContain('Dune');
    });

    it('azzera il timer allo smontaggio', async () => {
        const second = { ...movie, id: 43, title: 'Dune' };
        const wrapper = mount(HomeSpotlight, { props: { movies: [movie, second], ...actions() } });
        expect(vi.getTimerCount()).toBe(1);
        wrapper.unmount();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('pausa quando il documento è nascosto e riprende quando torna visibile', async () => {
        const second = { ...movie, id: 43, title: 'Dune' };
        const wrapper = mount(HomeSpotlight, { props: { movies: [movie, second], ...actions() } });
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        expect(vi.getTimerCount()).toBe(0);
        await vi.advanceTimersByTimeAsync(12000);
        expect(wrapper.text()).toContain('Arrival');
        Object.defineProperty(document, 'hidden', { configurable: true, value: false });
        document.dispatchEvent(new Event('visibilitychange'));
        await vi.advanceTimersByTimeAsync(6000);
        expect(wrapper.text()).toContain('Dune');
    });

    it('pausa fuori viewport e riprende quando la sezione torna visibile', async () => {
        let reportIntersection!: IntersectionObserverCallback;
        class MockIntersectionObserver {
            constructor(callback: IntersectionObserverCallback) { reportIntersection = callback; }
            observe = vi.fn();
            disconnect = vi.fn();
        }
        vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
        const second = { ...movie, id: 43, title: 'Dune' };
        const wrapper = mount(HomeSpotlight, { props: { movies: [movie, second], ...actions() } });
        await wrapper.vm.$nextTick();
        reportIntersection([{ isIntersecting: false, intersectionRatio: 0 } as IntersectionObserverEntry], {} as IntersectionObserver);
        await wrapper.vm.$nextTick();
        await vi.advanceTimersByTimeAsync(12000);
        expect(wrapper.text()).toContain('Arrival');
        reportIntersection([{ isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry], {} as IntersectionObserver);
        await wrapper.vm.$nextTick();
        await vi.advanceTimersByTimeAsync(6000);
        expect(wrapper.text()).toContain('Dune');
        wrapper.unmount();
    });
});
