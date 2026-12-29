// @vitest-environment jsdom

import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CineClubDashboard from '../src/app/features/cineclub/CineClubDashboard.vue';
import CineClubFeature from '../src/app/features/cineclub/CineClubFeature.vue';
import CineClubProposalPicker from '../src/app/features/cineclub/CineClubProposalPicker.vue';
import CineClubProposals from '../src/app/features/cineclub/CineClubProposals.vue';
import CineClubCarousel from '../src/app/features/cineclub/CineClubCarousel.vue';
import {
    CINECLUB_DATA_SOURCE,
    type CineClubDataSource,
    type CineClubDirectoryDataSource
} from '../src/app/features/cineclub/cineclub.contract';
import type { CineClubSummary } from '../src/app/data/repositories/cineclub-repository';
import { useSessionStore } from '../src/app/stores/session';

const clubA: CineClubSummary = {
    id: 'club-a', name: 'Venerdì al cinema', inviteCode: 'STATIC-A', createdBy: 'user-1',
    role: 'admin', joinedAt: '2026-10-23T10:00:00Z'
};
const clubB: CineClubSummary = {
    id: 'club-b', name: 'Cinema del quartiere', inviteCode: 'STATIC-B', createdBy: 'user-2',
    role: 'member', joinedAt: '2026-10-23T11:00:00Z'
};

function createDataSource(): CineClubDataSource {
    return {
        getDashboard: vi.fn().mockResolvedValue({
            members: [{ userId: 'user-1', displayName: 'Luca', sessionCount: 3, role: 'admin' }],
            topFilms: [{ tmdbId: 550, title: 'Fight Club', posterPath: null, avgRating: 8.75, ratingCount: 2 }],
            daVedereCount: 4,
            vistiCount: 7
        }),
        getUsers: vi.fn().mockResolvedValue([]),
        getProposals: vi.fn().mockResolvedValue([]),
        vote: vi.fn().mockResolvedValue({ success: true }),
        removeVote: vi.fn().mockResolvedValue({ success: true }),
        getWatchedFilms: vi.fn().mockResolvedValue([{ id: 'watched-550', tmdbId: 550, title: 'Fight Club',
            posterPath: null, watchDate: '2026-10-23', avgRating: 8.75, ratingCount: 2 }]),
        getWatchedFilmRatings: vi.fn().mockResolvedValue(null),
        createProposal: vi.fn().mockResolvedValue({ data: {}, status: 201 }),
        deleteProposal: vi.fn().mockResolvedValue({ success: true }),
        getMyProposals: vi.fn().mockResolvedValue({ tmdbIds: [] }),
        markWatched: vi.fn().mockResolvedValue({ data: {}, status: 201 }),
        updateWatchedDate: vi.fn().mockResolvedValue({}),
        removeWatchedFilm: vi.fn().mockResolvedValue({}),
        getMyFilmRating: vi.fn().mockResolvedValue({ found: false }),
        rateFilm: vi.fn().mockResolvedValue({}),
        removeUserFilm: vi.fn().mockResolvedValue({})
    };
}

function createDirectory(clubs: CineClubSummary[] = [clubA]) {
    const sources = new Map<string, CineClubDataSource>();
    const directory: CineClubDirectoryDataSource = {
        listClubs: vi.fn().mockResolvedValue(clubs),
        createClub: vi.fn().mockResolvedValue(clubA),
        join: vi.fn().mockResolvedValue(clubB),
        forClub: vi.fn((clubId: string) => {
            const source = sources.get(clubId);
            if (!source) throw new Error(`No fixture for ${clubId}`);
            return source;
        })
    };
    return { directory, sources };
}

async function openFeature(wrapper: ReturnType<typeof mount>): Promise<void> {
    await (wrapper.vm as unknown as { open(): Promise<void> }).open();
    await flushPromises();
}

async function selectClub(wrapper: ReturnType<typeof mount>, id = clubA.id): Promise<void> {
    await wrapper.get(`[data-club-id="${id}"]`).trigger('click');
    await flushPromises();
}

beforeEach(() => {
    document.body.innerHTML = '<div class="main-content"></div>';
    localStorage.clear();
});

afterEach(() => {
    document.body.innerHTML = '';
});

describe('feature Vue CineClub', () => {
    it('opens notification activity in the target club after rechecking membership', async () => {
        const { directory, sources } = createDirectory([clubA, clubB]);
        sources.set(clubA.id, createDataSource());
        sources.set(clubB.id, createDataSource());
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(CineClubFeature, { global: { plugins: [pinia], provide: {
            [CINECLUB_DATA_SOURCE as symbol]: directory
        } } });
        await openFeature(wrapper);
        await selectClub(wrapper, clubA.id);
        const feature = wrapper.vm as unknown as { openActivity(id: string, section: 'visti'): Promise<void> };
        await feature.openActivity(clubB.id, 'visti');
        await flushPromises();
        expect(directory.listClubs).toHaveBeenCalledTimes(2);
        expect(wrapper.get('[data-active-club]').attributes('data-active-club')).toBe(clubB.id);
        expect(wrapper.findComponent({ name: 'CineClubWatched' }).exists()).toBe(true);
        vi.mocked(directory.listClubs).mockResolvedValueOnce([clubB]);
        await expect(feature.openActivity(clubA.id, 'visti')).rejects.toThrow('CineClub non disponibile');
        expect(wrapper.get('[data-active-club]').attributes('data-active-club')).toBe(clubB.id);
        wrapper.unmount();
    });

    it('teleporta il picker dal root nascosto, aggiorna il default dopo il retry e restituisce il focus', async () => {
        const opener = document.createElement('button');
        opener.textContent = 'Proponi';
        const hiddenHost = document.createElement('div');
        hiddenHost.style.display = 'none';
        document.body.append(opener, hiddenHost);
        opener.focus();
        const wrapper = mount(CineClubProposalPicker, {
            attachTo: hiddenHost,
            props: { clubs: [], activeClubId: null, loading: true, error: null, confirming: false, movieTitle: 'Arrival' }
        });
        await flushPromises();
        expect(document.body.querySelector('#cineclub-proposal-picker')).not.toBeNull();
        expect((document.activeElement as HTMLElement).closest('#cineclub-proposal-picker')).not.toBeNull();
        expect(document.querySelector<HTMLElement>('#cineclub-proposal-picker [role="status"]')?.textContent).toContain('Caricamento');

        await wrapper.setProps({ loading: false, error: 'offline' });
        expect(document.querySelector('#cineclub-proposal-picker [role="alert"]')).not.toBeNull();
        document.querySelector<HTMLButtonElement>('#cineclub-proposal-picker [role="alert"] button')!.click();
        expect(wrapper.emitted('retry')).toHaveLength(1);
        await wrapper.setProps({ error: null, clubs: [clubA, clubB] });
        expect(document.querySelector<HTMLSelectElement>('#cineclub-proposal-club')!.value).toBe('');
        await wrapper.setProps({ clubs: [clubA] });
        expect(document.querySelector<HTMLSelectElement>('#cineclub-proposal-club')!.value).toBe(clubA.id);

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(wrapper.emitted('cancel')).toHaveLength(1);
        wrapper.unmount();
        expect(document.activeElement).toBe(opener);
        hiddenHost.remove(); opener.remove();
    });

    it('sceglie un club per la proposta senza cambiare quello attivo e ricarica la membership', async () => {
        document.body.innerHTML = '<div class="page-content"></div>';
        const sourceA = createDataSource();
        const sourceB = createDataSource();
        const { directory, sources } = createDirectory([clubA, clubB]);
        sources.set(clubA.id, sourceA);
        sources.set(clubB.id, sourceB);
        vi.mocked(directory.listClubs).mockResolvedValueOnce([clubA, clubB]).mockResolvedValueOnce([clubA, clubB]);
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(CineClubFeature, { attachTo: document.querySelector('.page-content')!, global: {
            plugins: [pinia], provide: { [CINECLUB_DATA_SOURCE as symbol]: directory }
        } });
        await openFeature(wrapper);
        await selectClub(wrapper, clubA.id);
        const choose = (wrapper.vm as unknown as { chooseProposalClub(movie: { tmdbId: number; title: string }): Promise<unknown> })
            .chooseProposalClub({ tmdbId: 1, title: 'Arrival' });
        await flushPromises();
        const select = document.querySelector<HTMLSelectElement>('#cineclub-proposal-club')!;
        expect(select.value).toBe(clubA.id);
        select.value = clubB.id;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        document.querySelector<HTMLButtonElement>('#cineclub-proposal-confirm')!.click();
        const context = await choose as { clubId: string; dataSource: CineClubDataSource; isValid(): boolean };
        expect(directory.listClubs).toHaveBeenCalledTimes(2);
        expect(context.clubId).toBe(clubB.id);
        expect(context.dataSource).toBe(sourceB);
        expect(context.isValid()).toBe(true);
        expect((wrapper.vm as unknown as { activeClub: CineClubSummary }).activeClub.id).toBe(clubA.id);
        wrapper.unmount();
    });

    it('risolve null su Escape e reset senza lasciare promesse appese', async () => {
        document.body.innerHTML = '<div class="page-content"></div>';
        const source = createDataSource();
        const { directory, sources } = createDirectory([clubA]);
        sources.set(clubA.id, source);
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(CineClubFeature, { attachTo: document.querySelector('.page-content')!, global: {
            plugins: [pinia], provide: { [CINECLUB_DATA_SOURCE as symbol]: directory }
        } });
        await openFeature(wrapper);
        const choose = (wrapper.vm as unknown as { chooseProposalClub(movie: { tmdbId: number; title: string }): Promise<unknown> })
            .chooseProposalClub({ tmdbId: 1, title: 'Arrival' });
        await flushPromises();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(await choose).toBeNull();
        const second = (wrapper.vm as unknown as { chooseProposalClub(movie: { tmdbId: number; title: string }): Promise<unknown> })
            .chooseProposalClub({ tmdbId: 2, title: 'Dune' });
        await flushPromises();
        (wrapper.vm as unknown as { reset(): void }).reset();
        expect(await second).toBeNull();
        wrapper.unmount();
    });

    it('filtra le raccolte complete della dashboard e inoltra dettagli e recensioni', async () => {
        localStorage.setItem('cineclub-da-vedere-view', 'list');
        localStorage.setItem('cineclub-visti-view', 'list');
        const dataSource = createDataSource();
        vi.mocked(dataSource.getProposals).mockResolvedValue([{ id: '1', tmdbId: 550, title: 'Fight Club', posterPath: null, proposedBy: '2', proposedAt: null,
            votes: { like: 1, neutral: 0, dislike: 0 }, voters: { like: [], neutral: [], dislike: [] }, myVote: null }]);
        vi.mocked(dataSource.getWatchedFilms).mockResolvedValue([{ id: '2', tmdbId: 551, title: 'Arrival', posterPath: null, watchDate: '2026-09-01', avgRating: 8, ratingCount: 2 }]);
        const { directory, sources } = createDirectory();
        sources.set(clubA.id, dataSource);
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(CineClubFeature, { global: { plugins: [pinia], stubs: { Teleport: true },
            provide: { [CINECLUB_DATA_SOURCE as symbol]: directory } } });
        await openFeature(wrapper); await selectClub(wrapper);
        await wrapper.get('#cineclub-da-vedere-counter').trigger('click'); await flushPromises();
        expect(wrapper.get('.collection-table').text()).toContain('Fight Club');
        await wrapper.get('.collection-inspector-quiet-actions button').trigger('click');
        expect(wrapper.emitted('openMovie')?.[0]).toEqual([550]);
        await wrapper.get('#cineclub-section-back-button').trigger('click');
        await wrapper.get('#cineclub-visti-counter').trigger('click'); await flushPromises();
        await wrapper.get('.collection-inspector-primary').trigger('click'); await flushPromises();
        expect(dataSource.getWatchedFilmRatings).toHaveBeenCalledWith(551);
        await wrapper.get('#cineclub-watched-search').setValue('  ARRIVAL  ');
        expect(wrapper.get('.collection-table').text()).toContain('Arrival');
        await wrapper.get('#cineclub-section-back-button').trigger('click');
        await wrapper.get('#cineclub-da-vedere-counter').trigger('click'); await flushPromises();
        expect(wrapper.find('.collection-table').exists()).toBe(false);
        expect(wrapper.text()).toContain('Nessun film trovato');
        wrapper.unmount();
    });

    it('mantiene utilizzabili le altre sezioni se una raccolta fallisce e permette di riprovare', async () => {
        const dataSource = createDataSource();
        vi.mocked(dataSource.getProposals).mockRejectedValueOnce(new Error('offline'));
        const wrapper = mount(CineClubDashboard, { props: { dataSource } });
        await flushPromises();
        expect(wrapper.get('[role="alert"]').text()).toContain('Impossibile caricare i film del club');
        expect(wrapper.text()).toContain('Fight Club');
        await wrapper.get('[role="alert"] button').trigger('click');
        await flushPromises();
        expect(wrapper.find('[role="alert"]').exists()).toBe(false);
        expect(dataSource.getProposals).toHaveBeenCalledTimes(2);
        wrapper.unmount();
    });

    it('mantiene ricerca, ordinamento e posizione tornando dalla griglia alla dashboard', async () => {
        document.body.innerHTML = '<div class="main-content"><header class="header"><input class="search-input"></header><div class="page-content"></div></div>';
        const dataSource = createDataSource();
        const { directory, sources } = createDirectory();
        sources.set(clubA.id, dataSource);
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(CineClubFeature, { attachTo: document.querySelector('.page-content')!, global: {
            plugins: [pinia], provide: { [CINECLUB_DATA_SOURCE as symbol]: directory }
        } });
        await openFeature(wrapper);
        await selectClub(wrapper);
        const header = wrapper.get('.club-identity').text();
        expect(wrapper.find('#cineclub-dashboard-search').exists()).toBe(false);
        const content = document.querySelector<HTMLElement>('.page-content')!;
        content.scrollTop = 420;
        const expand = wrapper.get('#cineclub-da-vedere-counter');
        (expand.element as HTMLButtonElement).focus();
        await expand.trigger('click');
        await flushPromises();
        expect((wrapper.get('#cineclub-proposals-search').element as HTMLInputElement).value).toBe('');
        expect(content.scrollTop).toBe(0);
        expect(wrapper.get('.club-identity').text()).toBe(header);
        expect(wrapper.get('#cineclub-section-back-button').text()).toBe('Home');
        await wrapper.get('#cineclub-da-vedere-sort').trigger('click');
        await wrapper.get('#cineclub-da-vedere-sort-options [data-value="fewest-votes"]').trigger('click');
        await wrapper.get('#cineclub-proposals-search').setValue('Dune');
        content.scrollTop = 170;
        await wrapper.get('#cineclub-section-back-button').trigger('click');
        await flushPromises();
        expect(content.scrollTop).toBe(420);
        expect(document.activeElement).toBe(expand.element);
        expect(wrapper.find('#cineclub-dashboard-search').exists()).toBe(false);
        expect(wrapper.get('#cineclub-back-button').text()).toBe('I tuoi club');
        expect(wrapper.find('.club-library-link').exists()).toBe(false);
        await expand.trigger('click');
        await flushPromises();
        expect(wrapper.get('#cineclub-da-vedere-sort-options [data-value="fewest-votes"]').attributes('aria-pressed')).toBe('true');
        expect(content.scrollTop).toBe(170);
        expect((wrapper.get('#cineclub-proposals-search').element as HTMLInputElement).value).toBe('Dune');
        await wrapper.get('#cineclub-section-back-button').trigger('click');
        await flushPromises();
        expect(wrapper.get('#cineclub-back-button').text()).toBe('I tuoi club');
        await wrapper.get('#cineclub-back-button').trigger('click');
        await flushPromises();
        expect(wrapper.find('[data-testid="cineclub-lobby"]').exists()).toBe(true);
        expect(wrapper.find('.cineclub-navigation').exists()).toBe(false);
        expect(wrapper.find('#cineclub-back-button').exists()).toBe(false);
        expect(wrapper.emitted('exit')).toBeUndefined();
        expect(wrapper.find('.cineclub-pull-tabs-group').exists()).toBe(false);
        wrapper.unmount();
    });

    it('consente di sfogliare le card con la tastiera e disabilita le frecce ai limiti', async () => {
        const wrapper = mount(CineClubCarousel, { attachTo: document.body, props: {
            section: 'visti', title: 'Visti insieme', loading: false, failed: false, searching: false,
            films: [{ tmdbId: 1, title: 'Arrival', posterPath: null, subtitle: '8' }, { tmdbId: 2, title: 'Dune', posterPath: null, subtitle: '7' }]
        } });
        const track = wrapper.get('.cineclub-carousel-track');
        Object.defineProperties(track.element, { clientWidth: { value: 300 }, scrollWidth: { value: 600 } });
        await track.trigger('scroll');
        expect(wrapper.findAll('.cineclub-carousel-arrow')[0].attributes('disabled')).toBeDefined();
        expect(wrapper.findAll('.cineclub-carousel-arrow')[1].attributes('disabled')).toBeUndefined();
        const cards = wrapper.findAll('.cineclub-preview-card');
        (cards[0].element as HTMLButtonElement).focus();
        await cards[0].trigger('keydown', { key: 'ArrowRight' });
        expect(document.activeElement).toBe(cards[1].element);
        await cards[1].trigger('keydown', { key: 'Home' });
        expect(document.activeElement).toBe(cards[0].element);
        track.element.scrollLeft = 300;
        await track.trigger('scroll');
        expect(wrapper.findAll('.cineclub-carousel-arrow')[1].attributes('disabled')).toBeDefined();
        wrapper.unmount();
    });

    it('renderizza il dashboard e naviga tramite eventi tipizzati', async () => {
        const dataSource = createDataSource();
        const wrapper = mount(CineClubDashboard, { props: { dataSource } });
        await flushPromises();

        expect(wrapper.get('#cineclub-da-vedere-counter').text()).toBe('Vedi tutti');
        expect(wrapper.text()).toContain('Fight Club');
        await wrapper.get('#cineclub-da-vedere-counter').trigger('click');
        expect(wrapper.emitted('navigate')?.[0]).toEqual(['da-vedere']);
        wrapper.unmount();
    });

    it('salva un voto e aggiorna la proposta senza query dirette dalla UI', async () => {
        const dataSource = createDataSource();
        vi.mocked(dataSource.getProposals).mockResolvedValue([{
            id: 'proposal-1',
            tmdbId: 550,
            title: 'Fight Club',
            posterPath: null,
            proposedBy: 'user-1',
            proposedAt: '2026-08-07T10:00:00Z',
            votes: { like: 1, neutral: 0, dislike: 0 },
            voters: { like: ['Luca'], neutral: [], dislike: [] },
            myVote: null
        }]);
        const wrapper = mount(CineClubProposals, {
            props: { dataSource, displayName: 'Mario' }
        });
        await flushPromises();

        await wrapper.get('[data-vote-type="like"]').trigger('click');
        await flushPromises();

        expect(dataSource.vote).toHaveBeenCalledWith({
            proposal_id: 'proposal-1',
            vote_type: 'like'
        });
        expect(wrapper.get('[data-vote-type="like"]').text()).toContain('2');
        wrapper.unmount();
    });

    it('gestisce join fallito e retry dal form inline accessibile', async () => {
        const dataSource = createDataSource();
        const { directory, sources } = createDirectory([]);
        sources.set(clubB.id, dataSource);
        vi.mocked(directory.join).mockRejectedValueOnce(new Error('codice errato')).mockResolvedValue(clubB);
        vi.mocked(directory.join).mockResolvedValue(clubB);
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(CineClubFeature, {
            attachTo: document.body,
            global: {
                plugins: [pinia],
                provide: { [CINECLUB_DATA_SOURCE as symbol]: directory }
            }
        });
        await openFeature(wrapper);
        await wrapper.get('#cineclub-add-button').trigger('click');
        await wrapper.get('[data-entry-action="join"]').trigger('click');
        const input = document.querySelector<HTMLInputElement>('#cineclub-invite-input');
        const form = document.querySelector<HTMLFormElement>('#cineclub-invite-form');
        expect(input).not.toBeNull();
        expect(form).not.toBeNull();
        await wrapper.get('#cineclub-invite-input').setValue('CINECLUB2026');
        await wrapper.get('#cineclub-invite-form').trigger('submit');
        await flushPromises();

        expect(wrapper.get('#cineclub-invite-error').text()).toContain('Controlla il codice');
        expect(wrapper.get('#cineclub-invite-input').attributes('aria-invalid')).toBe('true');
        expect(wrapper.find('#cineclub-invite-code').exists()).toBe(false);

        await wrapper.get('#cineclub-invite-form').trigger('submit');
        await flushPromises();
        expect(directory.join).toHaveBeenCalledWith('CINECLUB2026');
        expect(directory.join).toHaveBeenCalledTimes(2);
        expect(directory.forClub).toHaveBeenCalledWith(clubB.id);
        vi.spyOn(wrapper.get('#cineclub-members-button').element, 'getBoundingClientRect').mockReturnValue(new DOMRect(300, 148, 44, 44));
        await wrapper.get('#cineclub-members-button').trigger('click');
        await flushPromises();
        document.querySelector<HTMLButtonElement>('#cineclub-invite-button')!.click();
        await flushPromises();
        expect(document.querySelector('#cineclub-invite-code')?.textContent).toBe(clubB.inviteCode);
        expect(wrapper.find('.club-role').exists()).toBe(false);
        expect(wrapper.find('[data-testid="cineclub-dashboard"]').exists()).toBe(true);
        wrapper.unmount();
    });

    it('crea un club come admin e mostra il suo codice invito statico', async () => {
        const source = createDataSource();
        const { directory, sources } = createDirectory([]);
        sources.set(clubA.id, source);
        vi.mocked(directory.createClub).mockResolvedValue(clubA);
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(CineClubFeature, {
            attachTo: document.body,
            global: { plugins: [pinia], provide: { [CINECLUB_DATA_SOURCE as symbol]: directory } }
        });

        await openFeature(wrapper);
        await wrapper.get('#cineclub-add-button').trigger('click');
        await wrapper.get('[data-entry-action="create"]').trigger('click');
        await wrapper.get('#cineclub-name-input').setValue('Club del Venerdì');
        await wrapper.get('#cineclub-create-form').trigger('submit');
        await flushPromises();

        expect(directory.createClub).toHaveBeenCalledWith('Club del Venerdì');
        expect(directory.forClub).toHaveBeenCalledWith(clubA.id);
        expect(wrapper.get('[data-active-club="club-a"] h1').text()).toBe(clubA.name);
        vi.spyOn(wrapper.get('#cineclub-members-button').element, 'getBoundingClientRect').mockReturnValue(new DOMRect(300, 148, 44, 44));
        await wrapper.get('#cineclub-members-button').trigger('click');
        await flushPromises();
        document.querySelector<HTMLButtonElement>('#cineclub-invite-button')!.click();
        await flushPromises();
        expect(document.querySelector('#cineclub-invite-code')?.textContent).toBe(clubA.inviteCode);
        expect(wrapper.get('.club-role').text()).toContain('Admin');
        expect((wrapper.vm as unknown as { isMember: boolean }).isMember).toBe(true);
        wrapper.unmount();
    });

    it('isola query, ricerca e modale valutazioni quando cambia club', async () => {
        const sourceA = createDataSource();
        const sourceB = createDataSource();
        const { directory, sources } = createDirectory([clubA, clubB]);
        sources.set(clubA.id, sourceA);
        sources.set(clubB.id, sourceB);
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(CineClubFeature, {
            attachTo: document.body,
            global: { plugins: [pinia], provide: { [CINECLUB_DATA_SOURCE as symbol]: directory } }
        });

        await openFeature(wrapper);
        await selectClub(wrapper, clubA.id);
        await wrapper.get('#cineclub-da-vedere-counter').trigger('click');
        await flushPromises();
        await wrapper.get('#cineclub-proposals-search').setValue('Arrival');
        await wrapper.get('#cineclub-section-back-button').trigger('click');
        await wrapper.get('#club-stats-title + button').trigger('click');
        await flushPromises();
        document.querySelector<HTMLButtonElement>('.cineclub-top-film-item')!.click();
        await flushPromises();
        expect(sourceA.getDashboard).toHaveBeenCalled();
        expect(sourceA.getWatchedFilmRatings).toHaveBeenCalledWith(550);
        expect(wrapper.findComponent({ name: 'CineClubRatingModal' }).exists()).toBe(true);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await flushPromises();

        await wrapper.get('#cineclub-back-button').trigger('click');
        await selectClub(wrapper, clubB.id);
        await flushPromises();

        expect(wrapper.attributes('data-active-club')).toBeUndefined();
        expect(wrapper.get('[data-active-club="club-b"]').exists()).toBe(true);
        expect(wrapper.findComponent({ name: 'CineClubRatingModal' }).exists()).toBe(false);
        expect(wrapper.find('#cineclub-dashboard-search').exists()).toBe(false);
        await wrapper.get('#cineclub-da-vedere-counter').trigger('click');
        await flushPromises();
        expect((wrapper.get('#cineclub-proposals-search').element as HTMLInputElement).value).toBe('');
        expect(sourceA.getProposals).toHaveBeenCalled();
        expect(sourceB.getDashboard).toHaveBeenCalled();
        expect(sourceB.getProposals).toHaveBeenCalled();
        expect(sourceB.getWatchedFilmRatings).not.toHaveBeenCalled();
        wrapper.unmount();
    });

    it('ignora una risposta della directory arrivata dopo reset', async () => {
        const source = createDataSource();
        const { directory, sources } = createDirectory([]);
        sources.set(clubA.id, source);
        let resolveList!: (value: CineClubSummary[]) => void;
        vi.mocked(directory.listClubs).mockReturnValue(new Promise(resolve => { resolveList = resolve; }));
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(CineClubFeature, {
            attachTo: document.body,
            global: { plugins: [pinia], provide: { [CINECLUB_DATA_SOURCE as symbol]: directory } }
        });
        const feature = wrapper.vm as unknown as { open(): Promise<void>; reset(): void };
        const opening = feature.open();
        feature.reset();
        resolveList([clubA]);
        await opening;
        await flushPromises();
        expect(wrapper.find('[data-club-id="club-a"]').exists()).toBe(false);
        expect(wrapper.find('[data-active-club="club-a"]').exists()).toBe(false);
        wrapper.unmount();
    });

    it('ritenta il caricamento dei club dopo un errore', async () => {
        const { directory } = createDirectory([]);
        vi.mocked(directory.listClubs).mockRejectedValueOnce(new Error('offline')).mockResolvedValue([clubA]);
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(CineClubFeature, {
            attachTo: document.body,
            global: { plugins: [pinia], provide: { [CINECLUB_DATA_SOURCE as symbol]: directory } }
        });
        await openFeature(wrapper);
        expect(wrapper.get('[role="alert"]').text()).toContain('Impossibile caricare i tuoi club');
        await wrapper.get('[role="alert"] button').trigger('click');
        await flushPromises();
        expect(directory.listClubs).toHaveBeenCalledTimes(2);
        expect(wrapper.get(`[data-club-id="${clubA.id}"]`).exists()).toBe(true);
        wrapper.unmount();
    });

    it('non controlla la membership remota senza una sessione autenticata', async () => {
        const { directory } = createDirectory();
        const pinia = createPinia();
        useSessionStore(pinia).setSession(false);
        const wrapper = mount(CineClubFeature, {
            global: {
                plugins: [pinia],
                provide: { [CINECLUB_DATA_SOURCE as symbol]: directory },
                stubs: { Teleport: true }
            }
        });

        await (wrapper.vm as unknown as { initialize(): Promise<void> }).initialize();
        expect(directory.listClubs).not.toHaveBeenCalled();
        wrapper.unmount();
    });
});
