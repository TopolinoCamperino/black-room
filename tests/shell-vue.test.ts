// @vitest-environment jsdom

import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GlobalSearch from '../src/app/features/shell/GlobalSearch.vue';
import SidebarNavigation from '../src/app/features/shell/SidebarNavigation.vue';
import { shellDataSource } from '../src/app/features/shell/mount-shell';
import { SHELL_DATA_SOURCE, type ShellDataSource } from '../src/app/features/shell/shell.contract';
import { I18n } from '../src/js/utils/i18n.js';
import itTranslations from '../src/js/translations/it.js';
import enTranslations from '../src/js/translations/en.js';

function source(overrides: Partial<ShellDataSource> = {}): ShellDataSource {
    return {
        search: vi.fn().mockResolvedValue([]),
        ...overrides
    };
}

beforeEach(() => {
    vi.useFakeTimers();
    window.i18n = undefined;
});

afterEach(() => vi.useRealTimers());

describe('shell Vue', () => {
    it('aggiorna la ricerca montata quando le traduzioni iniziali sono pronte', async () => {
        localStorage.setItem('movietracker_language', 'en');
        const i18n = new I18n();
        window.i18n = i18n;
        const wrapper = mount(GlobalSearch, {
            props: { onOpenMovie: vi.fn(), onOpenPerson: vi.fn() },
            global: { provide: { [SHELL_DATA_SOURCE as symbol]: source() } }
        });
        expect(wrapper.get('.search-input').attributes('placeholder')).toBe(itTranslations.search.placeholder);

        await i18n.init();
        await wrapper.vm.$nextTick();

        expect(wrapper.get('.search-input').attributes('placeholder')).toBe(enTranslations.search.placeholder);
        expect(wrapper.get('.search-input').attributes('aria-label')).toBe(enTranslations.search.placeholder);
        expect(document.documentElement.lang).toBe('en');
        expect(i18n.listeners).toHaveLength(1);
        wrapper.unmount();
        expect(i18n.listeners).toHaveLength(0);
        localStorage.removeItem('movietracker_language');
    });

    it.each(['minQuery', 'searching', 'noResults', 'error'] as const)(
        'aggiorna etichetta e stato %s al cambio lingua senza modificare la ricerca', async state => {
            const i18n = new I18n();
            await i18n.init();
            i18n.currentLanguage = 'it';
            window.i18n = i18n;
            const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
            let finishSearch: (results: []) => void = () => {};
            const search = vi.fn(() => state === 'error'
                ? Promise.reject(new Error('Search unavailable'))
                : new Promise<[]>((resolve) => { finishSearch = resolve; }));
            const wrapper = mount(GlobalSearch, {
                props: { onOpenMovie: vi.fn(), onOpenPerson: vi.fn() },
                global: { provide: { [SHELL_DATA_SOURCE as symbol]: source({ search }) } }
            });
            const query = state === 'minQuery' ? 'a' : 'arrival';
            await wrapper.get('.search-input').setValue(query);
            if (state !== 'minQuery') {
                await vi.advanceTimersByTimeAsync(300);
                if (state === 'noResults') finishSearch([]);
                await flushPromises();
            }
            expect(wrapper.get('.search-status span').text()).toBe(itTranslations.search[state]);
            const callCount = search.mock.calls.length;

            await i18n.setLanguage('en');
            await wrapper.vm.$nextTick();
            expect(wrapper.get('.search-input').attributes('placeholder')).toBe(enTranslations.search.placeholder);
            expect(wrapper.get('.search-input').attributes('aria-label')).toBe(enTranslations.search.placeholder);
            expect(wrapper.get('.search-status span').text()).toBe(enTranslations.search[state]);
            await i18n.setLanguage('it');
            await wrapper.vm.$nextTick();
            expect(wrapper.get('.search-status span').text()).toBe(itTranslations.search[state]);
            expect((wrapper.get('.search-input').element as HTMLInputElement).value).toBe(query);
            expect(search).toHaveBeenCalledTimes(callCount);
            wrapper.unmount();
            expect(i18n.listeners).toHaveLength(0);
            consoleError.mockRestore();
            localStorage.removeItem('movietracker_language');
        }
    );

    it('mantiene il contesto dell’API durante la ricerca generale', async () => {
        const searchMovies = vi.fn().mockResolvedValue([
            { personId: 138, type: 'person', name: 'Quentin Tarantino' }
        ]);
        const api = { searchMovies };
        Object.defineProperty(window, 'movieTracker', {
            configurable: true,
            writable: true,
            value: { api }
        });

        await expect(shellDataSource.search('tarantino')).resolves.toEqual([
            { personId: 138, type: 'person', name: 'Quentin Tarantino' }
        ]);
        expect(searchMovies).toHaveBeenCalledWith('tarantino', {
            signal: undefined,
            maxResults: 12
        });
        expect(searchMovies.mock.contexts[0]).toBe(api);
    });

    it('ricerca film e persone con debounce e apre il risultato selezionato', async () => {
        const dataSource = source({
            search: vi.fn().mockResolvedValue([
                { id: 42, type: 'movie', title: 'Arrival', year: 2016 },
                { personId: 7, type: 'person', name: 'Amy Adams', department: 'Acting' }
            ])
        });
        const onOpenMovie = vi.fn();
        const onOpenPerson = vi.fn();
        const wrapper = mount(GlobalSearch, {
            props: { onOpenMovie, onOpenPerson },
            global: { provide: { [SHELL_DATA_SOURCE as symbol]: dataSource } }
        });

        await wrapper.get('.search-input').setValue('arr');
        await vi.advanceTimersByTimeAsync(300);
        await flushPromises();
        expect(dataSource.search).toHaveBeenCalledWith('arr', expect.any(AbortSignal));
        expect(wrapper.findAll('.search-result-item')).toHaveLength(2);

        await wrapper.get('.search-input').trigger('keydown', { key: 'ArrowDown' });
        await wrapper.get('.search-input').trigger('keydown', { key: 'Enter' });
        expect(onOpenMovie).toHaveBeenCalledWith(42);
        expect(onOpenPerson).not.toHaveBeenCalled();
    });

    it('tratta titoli esterni come testo e non come markup eseguibile', async () => {
        const dataSource = source({
            search: vi.fn().mockResolvedValue([
                { id: 1, type: 'movie', title: '<img src=x onerror=alert(1)>', year: 2026 }
            ])
        });
        const wrapper = mount(GlobalSearch, {
            props: { onOpenMovie: vi.fn(), onOpenPerson: vi.fn() },
            global: { provide: { [SHELL_DATA_SOURCE as symbol]: dataSource } }
        });
        await wrapper.get('.search-input').setValue('xx');
        await vi.advanceTimersByTimeAsync(300);
        await flushPromises();
        expect(wrapper.get('.search-result-title').text()).toContain('<img');
        expect(wrapper.find('.search-result-title img').exists()).toBe(false);
    });

    it('annulla la ricerca superata quando l’utente continua a digitare', async () => {
        const signals: AbortSignal[] = [];
        const search = vi.fn((query: string, signal?: AbortSignal) => {
            if (signal) signals.push(signal);
            if (query === 'arrival') return Promise.resolve([]);
            return new Promise((resolve, reject) => signal?.addEventListener('abort', () => {
                reject(new DOMException('Ricerca annullata', 'AbortError'));
            }, { once: true }));
        });
        const wrapper = mount(GlobalSearch, {
            props: { onOpenMovie: vi.fn(), onOpenPerson: vi.fn() },
            global: { provide: { [SHELL_DATA_SOURCE as symbol]: source({ search }) } }
        });

        await wrapper.get('.search-input').setValue('arr');
        await vi.advanceTimersByTimeAsync(300);
        await wrapper.get('.search-input').setValue('arrival');
        expect(signals[0].aborted).toBe(true);
        await vi.advanceTimersByTimeAsync(300);
        await flushPromises();

        expect(search).toHaveBeenCalledTimes(2);
        expect(wrapper.findAll('.search-result-item')).toHaveLength(0);
    });

    it('mantiene navigazione e azioni del menu senza contatori', async () => {
        const onNavigate = vi.fn();
        const onOpenCineClub = vi.fn();
        const wrapper = mount(SidebarNavigation, {
            props: { onNavigate, onOpenCineClub }
        });
        const exposed = wrapper.vm as unknown as {
            setActive(page: 'watched'): void;
        };
        exposed.setActive('watched');
        await wrapper.vm.$nextTick();

        expect(wrapper.get('[data-page="watched"]').classes()).toContain('active');
        expect(wrapper.get('[data-page="watchlist"]').text()).toBe('Da Vedere');
        expect(wrapper.get('[data-page="watched"]').text()).toBe('Visti');
        await wrapper.get('[data-page="stats"]').trigger('click');
        await wrapper.get('.cineclub-btn').trigger('click');
        expect(onNavigate).toHaveBeenCalledWith('stats');
        expect(onOpenCineClub).toHaveBeenCalledOnce();
    });

    it('la barra principale mostra tutte le sezioni e apre il menu con Altro', async () => {
        const onOpenMore = vi.fn();
        const onOpenCineClub = vi.fn();
        const wrapper = mount(SidebarNavigation, {
            props: { variant: 'bar', onNavigate: vi.fn(), onOpenCineClub, onOpenMore }
        });
        const labels = wrapper.findAll('[data-page]').map(item => item.attributes('data-page'));
        expect(labels).toEqual(['home', 'watchlist', 'watched', 'cineclub', 'stats', 'friendlist']);

        (wrapper.vm as unknown as { setActive(page: 'cineclub'): void }).setActive('cineclub');
        await wrapper.vm.$nextTick();
        expect(wrapper.findAll('[aria-current="page"]').map(item => item.attributes('data-page'))).toEqual(['cineclub']);

        const more = wrapper.get('.shell-nav-more');
        await more.trigger('click');
        expect(onOpenMore).toHaveBeenCalledOnce();
        document.dispatchEvent(new CustomEvent('userMenuToggle', { detail: true }));
        await wrapper.vm.$nextTick();
        expect(more.attributes('aria-expanded')).toBe('true');
        wrapper.unmount();
    });

    it('apre la ricerca con la scorciatoia / ma non mentre si scrive', async () => {
        const wrapper = mount(GlobalSearch, {
            attachTo: document.body,
            props: { onOpenMovie: vi.fn(), onOpenPerson: vi.fn() },
            global: { provide: { [SHELL_DATA_SOURCE as symbol]: source() } }
        });
        const field = document.createElement('input');
        document.body.append(field);
        field.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
        await flushPromises();
        expect(wrapper.classes()).not.toContain('expandable-search--open');

        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
        await flushPromises();
        expect(wrapper.classes()).toContain('expandable-search--open');
        expect(document.activeElement).toBe(wrapper.get('.search-input').element);
        field.remove();
        wrapper.unmount();
    });
});
