// @vitest-environment jsdom

import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';
import StatisticsPage from '../src/app/features/statistics/StatisticsPage.vue';
import { STATISTICS_DATA_SOURCE } from '../src/app/features/statistics/statistics.contract';
import { useSessionStore } from '../src/app/stores/session';

const currentYear = new Date().getFullYear();
const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');

const dashboard = {
    overview: { totalWatched: 12, totalRuntimeMinutes: 1_085, undatedWatched: 6 },
    directors: [{
        director: 'Jane Campion',
        watchedCount: 3,
        filmographyCount: 20,
        directorId: 10_757,
        profilePath: '/jane.jpg'
    }],
    watching: [
        {
            month: `${currentYear}-${currentMonth}`,
            moviesWatched: 2,
            totalRuntimeMinutes: 210
        },
        {
            month: `${currentYear - 1}-${currentMonth}`,
            moviesWatched: 4,
            totalRuntimeMinutes: 400
        }
    ],
    releaseYears: [
        { releaseYear: 2024, moviesWatched: 7 },
        { releaseYear: 1998, moviesWatched: 5 }
    ],
    currentYearReleaseYears: [
        { releaseYear: 2024, moviesWatched: 2 }
    ],
    topYear: [{
        tmdbId: 550,
        title: 'Fight Club',
        year: '1999',
        rating: 9,
        posterPath: '/poster.jpg'
    }],
    topAll: Array.from({ length: 6 }, (_, index) => ({
        tmdbId: 601 + index,
        title: `Movie ${index + 1}`,
        year: '2000',
        rating: 10 - (index * 0.5),
        posterPath: null
    }))
};

function mountPage(
    authenticated: boolean,
    getDashboard = vi.fn().mockResolvedValue(dashboard),
    localize?: (movies: Array<{ id: number | string; title: string; posterPath?: string | null }>, language: string) => Promise<Array<{ id: number | string; title: string; posterPath?: string | null }>>
) {
    const pinia = createPinia();
    useSessionStore(pinia).setSession(authenticated, authenticated ? 'user-1' : null);
    const wrapper = mount(StatisticsPage, {
        global: {
            plugins: [pinia],
            provide: { [STATISTICS_DATA_SOURCE as symbol]: { getDashboard, localize } }
        }
    });
    return { wrapper, getDashboard };
}

describe('pagina Vue Statistiche', () => {
    it('non interroga Supabase quando la sessione non e autenticata', async () => {
        const { wrapper, getDashboard } = mountPage(false);

        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        await flushPromises();

        expect(wrapper.get('[data-testid="stats-auth-required"]').exists()).toBe(true);
        expect(getDashboard).not.toHaveBeenCalled();
    });

    it('renderizza riepilogo, registi e classifiche dal repository', async () => {
        const { wrapper, getDashboard } = mountPage(true);

        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        await flushPromises();

        expect(getDashboard).toHaveBeenCalledOnce();
        expect(wrapper.get('#total-watched').text()).toBe('12');
        expect(wrapper.get('#total-runtime').text()).toBe('18h 5m');
        const emptyMonth = wrapper.findAll('.statistics-month').find(month => month.get('strong').text() === '0');
        expect(emptyMonth?.get('.statistics-month-bar').attributes('style')).toContain('height: 0%');
        expect(wrapper.get(`[data-month="${currentYear}-${currentMonth}"] .statistics-month-bar`).attributes('style')).toContain('height: 100%');
        expect(wrapper.get('[data-testid="undated-watched-notice"]').text()).toContain('6 film');
        expect(wrapper.findAll('.statistics-period button').map(button => button.attributes('data-testid')))
            .toEqual(['period-all', 'period-year']);
        expect(wrapper.findAll('.stats-card .statistics-period')).toHaveLength(0);
        const director = wrapper.get('[data-director-name="Jane Campion"]');
        expect(director.text()).toContain('Jane Campion');
        expect(director.text()).toContain('3 / 20');
        expect(director.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('15');
        expect(wrapper.get('[data-movie-id="550"]').text()).toContain('Fight Club');
    });

    it('apre la lista dei film da completare dall’avviso', async () => {
        const { wrapper } = mountPage(true);
        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        await flushPromises();

        await wrapper.get('[data-testid="undated-watched-notice"]').trigger('click');
        expect(wrapper.emitted('openUndatedWatched')).toHaveLength(1);
    });

    it('mostra un messaggio esplicito quando il periodo non contiene date', async () => {
        const onlyUndated = {
            ...dashboard,
            overview: { totalWatched: 3, totalRuntimeMinutes: 300, undatedWatched: 3 },
            watching: []
        };
        const { wrapper } = mountPage(true, vi.fn().mockResolvedValue(onlyUndated));
        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        await flushPromises();

        expect(wrapper.get('[data-testid="activity-empty"]').text()).toContain('Nessun film');
    });

    it('applica un solo periodo a tutti i riquadri', async () => {
        const { wrapper } = mountPage(true);
        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        await flushPromises();
        expect(wrapper.get('[data-testid="period-all"]').attributes('aria-pressed')).toBe('true');
        expect(wrapper.get(`[data-month="${currentYear}-${currentMonth}"] strong`).text()).toBe('3');

        await wrapper.get('[data-testid="period-year"]').trigger('click');
        expect(wrapper.get('[data-testid="period-year"]').attributes('aria-pressed')).toBe('true');
        expect(wrapper.get('#total-watched').text()).toBe('2');
        expect(wrapper.get('#total-runtime').text()).toBe('3h 30m');
        expect(wrapper.get('.statistics-decade').text()).toContain('2 film');
        expect(wrapper.get('#top-year-movies').attributes('style') ?? '').not.toContain('none');
        expect(wrapper.get('#top-all-movies').attributes('style')).toContain('none');
    });

    it('limita a cinque elementi anche la classifica assoluta', async () => {
        const { wrapper } = mountPage(true);
        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        await flushPromises();

        await wrapper.get('[data-testid="period-all"]').trigger('click');
        expect(wrapper.findAll('#top-all-movies [data-movie-id]')).toHaveLength(5);
    });

    it('localizza titoli e poster in entrambe le classifiche lasciando invariati dati e ordinamento', async () => {
        const localize = vi.fn(async (movies, language: string) => movies.map(movie => ({
            id: movie.id,
            title: `${language}:${movie.title}`,
            posterPath: `/localized-${language}-${movie.id}.jpg`
        })));
        const { wrapper } = mountPage(true, vi.fn().mockResolvedValue(dashboard), localize);
        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        await flushPromises();

        expect(wrapper.get('#top-year-movies [data-movie-id="550"] .movie-title').text()).toBe('it:Fight Club');
        expect(wrapper.get('#top-year-movies [data-movie-id="550"] img').attributes('src')).toContain('/localized-it-550.jpg');
        await wrapper.get('[data-testid="period-all"]').trigger('click');
        expect(wrapper.get('#top-all-movies [data-movie-id="601"] .movie-title').text()).toBe('it:Movie 1');
        expect(wrapper.get('#top-all-movies [data-movie-id="601"] .movie-user-rating').text()).toContain('10');
        expect(wrapper.get('#top-all-movies [data-movie-id="601"] .movie-year').text()).toBe('2000');
        expect(wrapper.findAll('#top-all-movies [data-movie-id]').map(item => item.attributes('data-movie-id')))
            .toEqual(['601', '602', '603', '604', '605']);
        expect(localize).toHaveBeenCalledWith(expect.any(Array), 'it');
    });

    it('aggiorna le classifiche quando cambia lingua, preservando scheda selezionata e contatori', async () => {
        let language = 'it';
        let listener: ((value: string) => void) | undefined;
        window.i18n = {
            getCurrentLanguage: () => language,
            addListener: (callback: (value: string) => void) => { listener = callback; },
            removeListener: (callback: (value: string) => void) => { if (listener === callback) listener = undefined; }
        };
        const localize = vi.fn(async (movies, locale: string) => movies.map(movie => ({
            id: movie.id, title: `${locale}:${movie.title}`, posterPath: `/poster-${locale}.jpg`
        })));
        const { wrapper } = mountPage(true, vi.fn().mockResolvedValue(dashboard), localize);
        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        await flushPromises();
        await wrapper.get('[data-testid="period-all"]').trigger('click');

        language = 'en';
        listener?.(language);
        await flushPromises();

        expect(wrapper.get('#top-all-movies [data-movie-id="601"] .movie-title').text()).toBe('en:Movie 1');
        expect(wrapper.get('[data-testid="period-all"]').attributes('aria-pressed')).toBe('true');
        expect(wrapper.get('#total-watched').text()).toBe('12');
        wrapper.unmount();
        expect(listener).toBeUndefined();
        delete window.i18n;
    });

    it('mantiene metadati italiani se traduzioni non sono disponibili e ignora risposte di lingua superata', async () => {
        let language = 'it';
        let listener: ((value: string) => void) | undefined;
        window.i18n = {
            getCurrentLanguage: () => language,
            addListener: (callback: (value: string) => void) => { listener = callback; },
            removeListener: () => { listener = undefined; }
        };
        let resolveEnglish: ((value: Array<{ id: number | string; title: string }>) => void) | undefined;
        const localize = vi.fn((movies, locale: string) => {
            if (locale === 'en') return new Promise(resolve => { resolveEnglish = resolve; });
            if (locale === 'it') return Promise.reject(new Error('unavailable'));
            return Promise.resolve(movies.map(movie => ({ id: movie.id, title: `${locale}:${movie.title}` })));
        });
        const { wrapper } = mountPage(true, vi.fn().mockResolvedValue(dashboard), localize);
        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        await flushPromises();
        expect(wrapper.get('#top-year-movies [data-movie-id="550"] .movie-title').text()).toBe('Fight Club');

        language = 'en';
        listener?.(language);
        await flushPromises();
        language = 'it';
        listener?.(language);
        await flushPromises();
        resolveEnglish?.([{ id: 550, title: 'Fight Club (English)' }]);
        await flushPromises();
        expect(wrapper.get('#top-year-movies [data-movie-id="550"] .movie-title').text()).toBe('Fight Club');
        wrapper.unmount();
        delete window.i18n;
    });

    it('mostra la nuova locandina anche se quella precedente fallisce durante il cambio lingua', async () => {
        let language = 'it';
        let listener: ((value: string) => void) | undefined;
        let finishEnglish!: (items: Array<{ id: number; title: string; posterPath: string }>) => void;
        window.i18n = { getCurrentLanguage: () => language,
            addListener: (callback: (value: string) => void) => { listener = callback; },
            removeListener: () => { listener = undefined; } };
        const english = new Promise<Array<{ id: number; title: string; posterPath: string }>>(resolve => { finishEnglish = resolve; });
        const localize = vi.fn((_movies, locale: string) => locale === 'en' ? english : Promise.resolve([{ id:550,title:'Film italiano',posterPath:'/italian.jpg' }]));
        const { wrapper } = mountPage(true, vi.fn().mockResolvedValue(dashboard), localize);
        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        await flushPromises();
        await wrapper.get('#top-year-movies img').trigger('error');
        language = 'en';
        listener?.(language);
        await flushPromises();
        await wrapper.get('#top-year-movies img').trigger('error');
        finishEnglish([{ id:550,title:'English title',posterPath:'/english.jpg' }]);
        await flushPromises();
        expect(wrapper.get('#top-year-movies img').attributes('src')).toContain('/english.jpg');
        expect(wrapper.get('#top-year-movies .movie-user-rating').text()).toContain('9');
        wrapper.unmount();
        delete window.i18n;
    });

    it('ordina i registi per completamento, ne mostra dieci e apre la graduatoria completa', async () => {
        const manyDirectors = {
            ...dashboard,
            directors: Array.from({ length: 12 }, (_, index) => ({
                director: `Director ${index + 1}`,
                watchedCount: index + 1,
                filmographyCount: 20,
                directorId: 1_000 + index,
                profilePath: `/director-${index + 1}.jpg`
            }))
        };
        const { wrapper } = mountPage(true, vi.fn().mockResolvedValue(manyDirectors));
        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        await flushPromises();

        const summaryNames = wrapper.findAll('[data-testid="director-summary"] [data-director-name]')
            .map(item => item.attributes('data-director-name'));
        expect(summaryNames).toHaveLength(10);
        expect(summaryNames[0]).toBe('Director 12');
        expect(summaryNames.at(-1)).toBe('Director 3');
        expect(wrapper.get('[data-testid="view-all-directors"]').text()).toBe('Vedi tutto');
        expect(wrapper.get('[data-testid="view-all-directors"]').attributes('aria-label')).toContain('2');

        await wrapper.get('[data-testid="view-all-directors"]').trigger('click');
        await flushPromises();
        expect(wrapper.findAll('[data-testid="director-directory"] [data-director-name]')).toHaveLength(12);
        expect(wrapper.find('.statistics-overview').exists()).toBe(false);

        await wrapper.get('[data-testid="director-directory-back"]').trigger('click');
        await flushPromises();
        expect(wrapper.findAll('[data-testid="director-summary"] [data-director-name]')).toHaveLength(10);
    });

    it('emette eventi tipizzati per aprire film e registi nella shell legacy', async () => {
        const { wrapper } = mountPage(true);
        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        await flushPromises();

        await wrapper.get('[data-director-name="Jane Campion"]').trigger('click');
        await wrapper.get('[data-movie-id="550"]').trigger('click');

        expect(wrapper.emitted('openDirector')?.[0]).toEqual(['Jane Campion']);
        expect(wrapper.emitted('openMovie')?.[0]).toEqual([550]);
    });
});
