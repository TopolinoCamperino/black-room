// @vitest-environment jsdom

import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CineClubDashboard from '../src/app/features/cineclub/CineClubDashboard.vue';
import CineClubFeature from '../src/app/features/cineclub/CineClubFeature.vue';
import CineClubCalendarDialog from '../src/app/features/cineclub/CineClubCalendarDialog.vue';
import CineClubCalendar from '../src/app/features/cineclub/CineClubCalendar.vue';
import CineClubProposals from '../src/app/features/cineclub/CineClubProposals.vue';
import CineClubUsers from '../src/app/features/cineclub/CineClubUsers.vue';
import CineClubRatingModal from '../src/app/features/cineclub/CineClubRatingModal.vue';
import {
    CINECLUB_DATA_SOURCE,
    CINECLUB_MOVIE_LOADER,
    CINECLUB_MOVIE_LOCALIZER,
    type CineClubDataSource,
    type CineClubDirectoryDataSource
} from '../src/app/features/cineclub/cineclub.contract';
import type { CineClubSummary } from '../src/app/data/repositories/cineclub-repository';
import type { MovieMetadataPatch } from '../src/app/features/movies/movie.contract';
import { useSessionStore } from '../src/app/stores/session';
import { calendarSource, screening } from './cineclub-calendar-fixtures';

const testClub: CineClubSummary = {
    id: 'club-test', name: 'Club di test', inviteCode: 'STATIC-TEST', createdBy: 'user-1',
    role: 'admin', joinedAt: '2026-10-23T10:00:00Z'
};

function createDataSource(): CineClubDataSource {
    return {
        getDashboard: vi.fn().mockResolvedValue({ members: [], topFilms: [], daVedereCount: 1, vistiCount: 0 }),
        getUsers: vi.fn().mockResolvedValue([]),
        getProposals: vi.fn().mockResolvedValue([]),
        vote: vi.fn().mockResolvedValue({ success: true }),
        removeVote: vi.fn().mockResolvedValue({ success: true }),
        getWatchedFilms: vi.fn().mockResolvedValue([]),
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

function createDirectory(clubs: CineClubSummary[] = [testClub]) {
    const dataSource = createDataSource();
    const directory: CineClubDirectoryDataSource = {
        listClubs: vi.fn().mockResolvedValue(clubs),
        createClub: vi.fn().mockResolvedValue(testClub),
        join: vi.fn().mockResolvedValue(testClub),
        forClub: vi.fn(() => dataSource)
    };
    return { directory, dataSource };
}

const proposal = {
    id: 'proposal-1',
    tmdbId: 550,
    title: 'Fight Club',
    posterPath: null,
    proposedBy: 'user-1',
    proposedAt: null,
    votes: { like: 1, neutral: 0, dislike: 0 },
    voters: { like: ['Luca'], neutral: [], dislike: [] },
    myVote: null
};

beforeEach(() => {
    document.body.innerHTML = '<div class="main-content"></div>';
    localStorage.clear();
});

afterEach(() => {
    document.body.innerHTML = '';
    window.i18n = undefined;
});

describe('CineClub — voto accessibile nelle proposte', () => {
    it('espone aria-pressed e non apre il film quando il voto riceve Enter o Spazio', async () => {
        const dataSource = createDataSource();
        vi.mocked(dataSource.getProposals).mockResolvedValue([proposal]);
        const wrapper = mount(CineClubProposals, { props: { dataSource, displayName: 'Mario' } });
        await flushPromises();

        const vote = wrapper.get('[data-vote-type="like"]');
        expect(vote.attributes('aria-pressed')).toBe('false');

        await vote.trigger('keydown', { key: 'Enter' });
        await vote.trigger('keydown', { key: ' ' });
        expect(wrapper.emitted('openMovie')).toBeUndefined();
        expect(dataSource.vote).not.toHaveBeenCalled();

        await vote.trigger('click');
        await flushPromises();
        expect(dataSource.vote).toHaveBeenCalledWith({ proposal_id: 'proposal-1', vote_type: 'like' });
        expect(wrapper.get('[data-vote-type="like"]').attributes('aria-pressed')).toBe('true');
        wrapper.unmount();
    });

    it('usa pulsanti nativi per selezione e apertura senza azioni annidate', async () => {
        localStorage.setItem('cineclub-da-vedere-view', 'list');
        const dataSource = createDataSource();
        vi.mocked(dataSource.getProposals).mockResolvedValue([proposal]);
        const wrapper = mount(CineClubProposals, { props: { dataSource, displayName: 'Mario' } });
        await flushPromises();
        expect(wrapper.get('.movie-list-title-button').element.tagName).toBe('BUTTON');
        await wrapper.get('.collection-inspector-quiet-actions button').trigger('click');
        expect(wrapper.emitted('openMovie')).toEqual([[550]]);
        expect(dataSource.vote).not.toHaveBeenCalled();
        wrapper.unmount();
    });
});

describe('CineClub — voto diretto nella dashboard', () => {
    it('mostra proiezione e coda solo quando titolo, locandina e anno sono pronti', async () => {
        const dataSource = createDataSource();
        const savedFilm = { ...proposal, title: 'Il labirinto del fauno', posterPath: '/saved.jpg' };
        vi.mocked(dataSource.getProposals).mockResolvedValue([savedFilm]);
        const event = screening({ tmdbId: savedFilm.tmdbId, title: savedFilm.title, posterPath: savedFilm.posterPath,
            startsAt: '2035-06-15T18:30:00Z' });
        dataSource.calendar = calendarSource(event);
        let finishLocalization!: (movies: MovieMetadataPatch[]) => void;
        const localize = vi.fn(() => new Promise<MovieMetadataPatch[]>(resolve => { finishLocalization = resolve; }));
        const wrapper = mount(CineClubDashboard, { props: { dataSource }, global: {
            provide: { [CINECLUB_MOVIE_LOCALIZER as symbol]: localize }
        } });
        await flushPromises();
        expect(localize).toHaveBeenCalledExactlyOnceWith([{ id: 550, title: savedFilm.title, posterPath: '/saved.jpg' }], 'it');
        expect(wrapper.get('[role="status"]').text()).toBe('Caricamento...');
        expect(wrapper.find('.club-event-ticket').exists()).toBe(false);
        expect(wrapper.find('.club-queue-row').exists()).toBe(false);

        finishLocalization([{ id: 550, title: 'Pan’s Labyrinth', posterPath: '/localized.jpg', year: 2006 }]);
        await flushPromises();
        const ticket = wrapper.get('.club-event-ticket');
        expect(ticket.text()).toContain('Pan’s Labyrinth');
        expect(ticket.get('img').attributes('src')).toContain('/localized.jpg');
        expect(ticket.get('time').attributes('datetime')).toBe(event.startsAt);
        const row = wrapper.get('.club-queue-row');
        expect(row.text()).toContain('Pan’s Labyrinth');
        expect(row.get('img').attributes('src')).toContain('/localized.jpg');
        expect(row.get('small').text()).toBe('2006');
        expect(wrapper.find('#cineclub-dashboard-search').exists()).toBe(false);
        wrapper.unmount();
    });

    it('mostra i dati salvati quando la localizzazione dei film fallisce', async () => {
        const dataSource = createDataSource();
        vi.mocked(dataSource.getProposals).mockResolvedValue([{ ...proposal, posterPath: '/saved.jpg' }]);
        const localize = vi.fn().mockRejectedValue(new Error('TMDb unavailable'));
        const wrapper = mount(CineClubDashboard, { props: { dataSource }, global: {
            provide: { [CINECLUB_MOVIE_LOCALIZER as symbol]: localize }
        } });
        await flushPromises();
        const row = wrapper.get('.club-queue-row');
        expect(row.text()).toContain('Fight Club');
        expect(row.get('img').attributes('src')).toContain('/saved.jpg');
        expect(row.find('small').exists()).toBe(false);
        wrapper.unmount();
    });

    it('trova un film per titolo localizzato nella lista Da vedere', async () => {
        const previousI18n = window.i18n;
        window.i18n = { t: (key: string) => key, getCurrentLanguage: () => 'en' } as typeof window.i18n;
        const dataSource = createDataSource();
        vi.mocked(dataSource.getProposals).mockResolvedValue([{ ...proposal, title: 'Il labirinto del fauno' }]);
        const localize = vi.fn().mockResolvedValue([{ id: 550, title: 'Pan’s Labyrinth' }]);
        const wrapper = mount(CineClubProposals, {
            props: { dataSource },
            global: { provide: { [CINECLUB_MOVIE_LOCALIZER as symbol]: localize } }
        });
        try {
            await flushPromises();
            await wrapper.get('.collection-search-toggle').trigger('click');
            await wrapper.get('#cineclub-proposals-search').setValue('LABYRINTH');
            await flushPromises();
            expect(localize).toHaveBeenCalledWith([{ id: 550, title: 'Il labirinto del fauno', posterPath: null }], 'en');
            expect(wrapper.get('.cineclub-collection-page').text()).toContain('Pan’s Labyrinth');
        } finally {
            wrapper.unmount();
            window.i18n = previousI18n;
        }
    });

    it('riusa la raccolta completa e arricchisce elenco e inspector con i dettagli del film', async () => {
        localStorage.setItem('cineclub-da-vedere-view', 'list');
        const dataSource = createDataSource();
        vi.mocked(dataSource.getProposals).mockResolvedValue([{ ...proposal, posterPath: '/original-poster.jpg' }]);
        const loadMovie = vi.fn().mockResolvedValue({ id: 550, title: 'Fight Club', backdropPath: '/loaded-backdrop.jpg', overview: 'La trama completa.', director: 'David Fincher', runtime: 139, year: 1999 });
        const wrapper = mount(CineClubProposals, { props: { dataSource }, global: { provide: { [CINECLUB_MOVIE_LOADER as symbol]: loadMovie } } });
        await flushPromises();
        expect(loadMovie).toHaveBeenCalledWith(550);
        expect(wrapper.get('.collection-table').text()).toContain('David Fincher');
        expect(wrapper.get('.collection-table').text()).toContain('139 min');
        expect(wrapper.get('.collection-inspector-overview').text()).toBe('La trama completa.');
        expect(wrapper.get('.collection-inspector-image img').attributes('src')).toContain('/loaded-backdrop.jpg');
        await wrapper.get('.collection-inspector-quiet-actions button').trigger('click');
        expect(wrapper.emitted('openMovie')).toEqual([[550]]);
        wrapper.unmount();
    });

    it.each([0, 1])('mostra l’estrazione disabilitata solo in Da vedere con %s proposte', async count => {
        const dataSource = createDataSource();
        vi.mocked(dataSource.getProposals).mockResolvedValue(count ? [proposal] : []);
        const wrapper = mount(CineClubProposals, { props: { dataSource } });
        await flushPromises();
        expect(wrapper.get('#cineclub-da-vedere-random').attributes('disabled')).toBeDefined();
        wrapper.unmount();
    });
    it('estrae dal pool completo del club indipendentemente da ricerca e preferenze', async () => {
        const dataSource = createDataSource();
        vi.mocked(dataSource.getProposals).mockResolvedValue([proposal, { ...proposal, id: 'other', tmdbId: 42, title: 'Other', votes: { like: 0, neutral: 0, dislike: 0 } }]);
        const wrapper = mount(CineClubProposals, { props: { dataSource, searchQuery: 'Fight' } });
        await flushPromises();
        const random = vi.spyOn(Math, 'random').mockReturnValue(.99);
        try {
            await wrapper.get('#cineclub-da-vedere-random').trigger('click');
            expect(wrapper.emitted('randomMovie')).toEqual([[42]]);
        } finally { random.mockRestore(); wrapper.unmount(); }
    });
    it('calendarizza un film e apre il relativo evento dopo il salvataggio', async () => {
        localStorage.setItem('cineclub-da-vedere-view', 'list');
        const { directory } = createDirectory();
        const calendar = calendarSource(screening({ id: 'scheduled-film', clubId: testClub.id, tmdbId: 550, title: 'Fight Club', startsAt: '2035-06-15T18:30:00Z' }));
        vi.mocked(calendar.getUpcomingScreenings).mockResolvedValue([]);
        const source = { ...createDataSource(), calendar };
        vi.mocked(source.getProposals).mockResolvedValue([proposal]);
        vi.mocked(directory.forClub).mockReturnValue(source);
        const pinia = createPinia(); useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(CineClubFeature, { attachTo: document.body, global: { plugins: [pinia], stubs: { Teleport: true }, provide: { [CINECLUB_DATA_SOURCE as symbol]: directory } } });
        await (wrapper.vm as unknown as { open(): Promise<void> }).open();
        await flushPromises();
        await wrapper.get(`[data-club-id="${testClub.id}"]`).trigger('click');
        await flushPromises();
        await wrapper.get('.club-home-schedule').trigger('click');
        await flushPromises();
        await wrapper.get('#cineclub-screening-date').setValue('2035-06-15');
        await wrapper.get('#cineclub-screening-time').setValue('20:30');
        await wrapper.get('.schedule-modal form').trigger('submit');
        await flushPromises();
        expect(calendar.saveScreening).toHaveBeenCalledWith(expect.objectContaining({ tmdbId: 550, inviteAll: true, participantIds: [] }));
        expect(wrapper.find('.schedule-modal').exists()).toBe(false);
        expect(wrapper.get('#club-calendar-tab').attributes('aria-expanded')).toBe('false');
        expect(wrapper.get('#club-calendar-panel').attributes('role')).toBe('dialog');
        expect(calendar.getScreening).toHaveBeenCalledWith('scheduled-film');
        wrapper.unmount();
    });
    it('conferma il voto nella lista rapida della Home dopo la scrittura riuscita', async () => {
        const dataSource = createDataSource();
        const initialProposal = { ...proposal, votes: { ...proposal.votes }, voters: { ...proposal.voters }, myVote: null };
        vi.mocked(dataSource.getProposals).mockResolvedValueOnce([initialProposal])
            .mockResolvedValue([{ ...initialProposal, myVote: 'like', votes: { ...initialProposal.votes, like: initialProposal.votes.like + 1 } }]);
        const wrapper = mount(CineClubDashboard, { props: { dataSource } });
        await flushPromises();
        expect(wrapper.get('[data-vote-type="like"]').attributes('aria-pressed')).toBe('false');

        await wrapper.get('[data-vote-type="like"]').trigger('click');
        await flushPromises();

        expect(dataSource.vote).toHaveBeenCalledWith({ proposal_id: 'proposal-1', vote_type: 'like' });
        expect(dataSource.getProposals).toHaveBeenCalledTimes(2);
        expect(wrapper.get('[data-vote-type="like"]').attributes('aria-pressed')).toBe('true');
        expect(wrapper.get('[data-vote-type="like"]').attributes('aria-label')).toContain('Rimuovi preferenza');
        wrapper.unmount();
    });

    it('mostra l’errore e riabilita il voto quando la scrittura fallisce', async () => {
        const dataSource = createDataSource();
        const initialProposal = { ...proposal, votes: { ...proposal.votes }, voters: { ...proposal.voters }, myVote: null };
        vi.mocked(dataSource.getProposals).mockResolvedValue([initialProposal]);
        vi.mocked(dataSource.vote).mockRejectedValueOnce(new Error('offline'));
        const wrapper = mount(CineClubDashboard, { props: { dataSource } });
        await flushPromises();

        const vote = wrapper.get('[data-vote-type="like"]');
        expect(vote.attributes('aria-pressed')).toBe('false');
        await vote.trigger('click');
        await flushPromises();

        expect(wrapper.get('[role="alert"]').text()).toContain('Impossibile salvare il voto');
        expect(wrapper.get('[data-vote-type="like"]').attributes('disabled')).toBeUndefined();
        wrapper.unmount();
    });
});

describe('CineClub — calendario popup dall’intestazione', () => {
    async function openClub(withCalendar = true) {
        const { directory, dataSource } = createDirectory();
        if (withCalendar) vi.mocked(directory.forClub).mockReturnValue({ ...dataSource, calendar: calendarSource(screening({ clubId: testClub.id })) });
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(CineClubFeature, {
            attachTo: document.body,
            global: { plugins: [pinia], stubs: { Teleport: true }, provide: { [CINECLUB_DATA_SOURCE as symbol]: directory } }
        });
        await (wrapper.vm as unknown as { open(): Promise<void> }).open();
        await flushPromises();
        await wrapper.get(`[data-club-id="${testClub.id}"]`).trigger('click');
        await flushPromises();
        const anchor = wrapper.find('#club-calendar-tab');
        if (anchor.exists()) vi.spyOn(anchor.element, 'getBoundingClientRect').mockReturnValue(new DOMRect(300, 100, 44, 44));
        vi.spyOn(wrapper.get('#cineclub-members-button').element, 'getBoundingClientRect').mockReturnValue(new DOMRect(300, 148, 44, 44));
        return wrapper;
    }

    it('apre dalla home la finestra dell’evento programmato selezionato', async () => {
        const wrapper = await openClub();
        expect(wrapper.find('[role="tablist"]').exists()).toBe(false);
        await wrapper.get('[data-upcoming-screening="screening-1"]').trigger('click');
        await flushPromises();
        expect(wrapper.getComponent(CineClubCalendarDialog).props('initialScreeningId')).toBe('screening-1');
        expect(wrapper.get('#club-calendar-panel [data-screening-id="screening-1"]').isVisible()).toBe(true);
        expect(wrapper.find('#club-calendar-popover').exists()).toBe(false);
        wrapper.unmount();
    });

    it('apre membri e invito dall’icona accanto al calendario e passa alla directory completa', async () => {
        const wrapper = await openClub();
        const actions = wrapper.get('.club-header-actions');
        expect(actions.findAll('button').map(button => button.attributes('id'))).toEqual(['club-calendar-tab', 'cineclub-members-button']);
        const members = wrapper.get('#cineclub-members-button');
        expect(members.attributes('aria-label')).toBe('Membri del club');
        expect(members.attributes('aria-controls')).toBe('cineclub-members-panel');
        expect(members.attributes('aria-expanded')).toBe('false');
        expect(wrapper.find('#cineclub-members-panel').exists()).toBe(false);
        expect(wrapper.find('#cineclub-invite-button').exists()).toBe(false);
        expect(wrapper.find('.cineclub-members-column').exists()).toBe(false);

        await members.trigger('click');
        await flushPromises();
        expect(members.attributes('aria-expanded')).toBe('true');
        expect(wrapper.get('#cineclub-members-panel').attributes('role')).toBe('dialog');
        expect(wrapper.get('#cineclub-members-panel').attributes('aria-modal')).toBeUndefined();
        expect(wrapper.get('#cineclub-members-panel #cineclub-invite-button').text()).toBe('Invita');
        expect(document.body.style.overflow).toBe('');
        await wrapper.get('#cineclub-invite-button').trigger('click');
        await flushPromises();
        expect(wrapper.get('#cineclub-invite-code').text()).toBe(testClub.inviteCode);
        document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        await flushPromises();
        expect(wrapper.find('#cineclub-invite-panel').exists()).toBe(false);
        expect(wrapper.find('#cineclub-members-panel').exists()).toBe(true);

        await wrapper.get('#cineclub-members-card').trigger('click');
        await flushPromises();
        expect(wrapper.find('#cineclub-members-panel').exists()).toBe(false);
        expect(wrapper.get('#cineclub-utenti-page').isVisible()).toBe(true);
        expect(wrapper.emitted('sectionChange')?.at(-1)).toEqual(['utenti']);
        expect(document.activeElement).toBe(wrapper.get('#cineclub-section-back-button').element);
        wrapper.unmount();
    });

    it('alterna calendario e membri e chiude i pannelli quando si esce dal club', async () => {
        const wrapper = await openClub();
        const members = wrapper.get('#cineclub-members-button');
        const calendar = wrapper.get('#club-calendar-tab');
        await calendar.trigger('click');
        await flushPromises();
        expect(wrapper.find('#club-calendar-popover').exists()).toBe(true);
        await members.trigger('click');
        await flushPromises();
        expect(wrapper.find('#club-calendar-popover').exists()).toBe(false);
        expect(wrapper.find('#cineclub-members-panel').exists()).toBe(true);
        await calendar.trigger('click');
        await flushPromises();
        expect(wrapper.find('#cineclub-members-panel').exists()).toBe(false);
        expect(wrapper.find('#club-calendar-popover').exists()).toBe(true);
        await members.trigger('click');
        await flushPromises();
        await wrapper.get('#cineclub-back-button').trigger('click');
        await flushPromises();
        expect(wrapper.find('#cineclub-members-panel').exists()).toBe(false);
        expect(wrapper.get('[data-testid="cineclub-lobby"]').isVisible()).toBe(true);
        wrapper.unmount();
    });

    it('apre il popup senza cambiare pagina e ripristina il focus alla chiusura', async () => {
        const wrapper = await openClub();
        const calendar = wrapper.get('.club-identity #club-calendar-tab');
        expect(calendar.element.tagName).toBe('BUTTON');
        expect(calendar.attributes('type')).toBe('button');
        expect(calendar.attributes('aria-label')).toBe('Calendario del CineClub');
        expect(calendar.attributes('title')).toBe('Calendario del CineClub');
        expect(calendar.attributes('aria-controls')).toBe('club-calendar-popover');
        expect(calendar.attributes('aria-expanded')).toBe('false');
        expect(calendar.attributes('aria-haspopup')).toBe('dialog');
        expect(calendar.text()).toBe('');
        expect(calendar.findAll('.fa-calendar-alt')).toHaveLength(1);
        expect(wrapper.find('[role="tablist"] #club-calendar-tab').exists()).toBe(false);

        const sectionChanges = wrapper.emitted('sectionChange')?.length;
        (calendar.element as HTMLButtonElement).focus();
        await calendar.trigger('click');
        await flushPromises();
        expect(calendar.attributes('aria-expanded')).toBe('true');
        expect(wrapper.get('#club-calendar-popover').attributes('role')).toBe('dialog');
        expect(wrapper.get('#club-calendar-popover').attributes('aria-modal')).toBeUndefined();
        expect(wrapper.find('#club-calendar-panel').exists()).toBe(false);
        expect(wrapper.find('#club-calendar-popover .calendar-agenda').exists()).toBe(false);
        expect(wrapper.get('[data-testid="cineclub-dashboard"]').isVisible()).toBe(true);
        expect(wrapper.emitted('sectionChange')).toHaveLength(sectionChanges!);

        await wrapper.get('.calendar-popover-close').trigger('click');
        await flushPromises();
        expect(calendar.attributes('aria-expanded')).toBe('false');
        expect(wrapper.find('#club-calendar-popover').exists()).toBe(false);
        expect(wrapper.find('[role="tablist"]').exists()).toBe(false);
        expect(document.activeElement).toBe(calendar.element);
        wrapper.unmount();
    });

    it('conserva ricerca e scheda dei film visti dietro il popup', async () => {
        const wrapper = await openClub();
        await wrapper.get('#cineclub-visti-counter').trigger('click');
        await wrapper.get('#cineclub-watched-search').setValue('Arrival');
        await wrapper.get('#club-calendar-tab').trigger('click');
        await flushPromises();
        expect(wrapper.get('#cineclub-visti-page').isVisible()).toBe(true);
        await wrapper.get('.calendar-popover-close').trigger('click');
        await flushPromises();
        expect(wrapper.get('#club-calendar-tab').attributes('aria-expanded')).toBe('false');
        expect(wrapper.get('#cineclub-visti-page').isVisible()).toBe(true);
        expect((wrapper.get('#cineclub-watched-search').element as HTMLInputElement).value).toBe('Arrival');
        expect(wrapper.find('#club-calendar-popover').exists()).toBe(false);
        wrapper.unmount();
    });

    it('mantiene la sezione di provenienza anche aprendo e chiudendo il popup', async () => {
        const wrapper = await openClub();
        await (wrapper.vm as unknown as { navigateTo(section: string): Promise<void> }).navigateTo('utenti');
        await flushPromises();
        await wrapper.get('#club-calendar-tab').trigger('click');
        await flushPromises();
        expect(wrapper.get('#club-calendar-popover').isVisible()).toBe(true);
        expect(wrapper.get('#cineclub-utenti-page').isVisible()).toBe(true);
        await wrapper.get('.calendar-popover-close').trigger('click');
        await flushPromises();
        expect(wrapper.get('#cineclub-utenti-page').isVisible()).toBe(true);
        expect(wrapper.get('#club-calendar-tab').attributes('aria-expanded')).toBe('false');
        wrapper.unmount();
    });

    it('apre la finestra del giorno cliccando una data con eventi nel calendario compatto', async () => {
        const wrapper = await openClub();
        await wrapper.get('#club-calendar-tab').trigger('click');
        await flushPromises();
        expect(document.body.style.overflow).toBe('');
        await (wrapper.getComponent(CineClubCalendar).vm as unknown as { openScreening(id: string): Promise<void> }).openScreening('screening-1');
        await flushPromises();
        await wrapper.get('#club-calendar-popover [data-day="2030-06-15"]').trigger('click');
        await flushPromises();
        expect(wrapper.find('#club-calendar-popover').exists()).toBe(false);
        expect(wrapper.get('#club-calendar-panel').attributes('aria-modal')).toBe('true');
        expect(wrapper.getComponent(CineClubCalendarDialog).props('initialDate')).toBe('2030-06-15');
        expect(wrapper.find('#club-calendar-panel .calendar-grid').exists()).toBe(false);
        expect(wrapper.get('#club-calendar-panel [data-screening-id="screening-1"]').isVisible()).toBe(true);
        expect(wrapper.get('[data-testid="cineclub-dashboard"]').isVisible()).toBe(true);
        await wrapper.get('.screening-poster').trigger('click');
        await flushPromises();
        expect(wrapper.find('#club-calendar-panel').exists()).toBe(false);
        expect(document.body.style.overflow).toBe('');
        expect(wrapper.emitted('openMovie')).toEqual([[screening().tmdbId]]);
        wrapper.unmount();
    });

    it('apre dalla notifica la finestra con la proiezione corretta', async () => {
        const wrapper = await openClub();
        await (wrapper.vm as unknown as { openActivity(clubId: string, section: string, screeningId: string): Promise<void> })
            .openActivity(testClub.id, 'calendario', 'screening-1');
        await flushPromises();
        const source = wrapper.getComponent(CineClubCalendarDialog).props('source');
        expect(source.getScreening).toHaveBeenCalledWith('screening-1');
        expect(wrapper.get('#club-calendar-panel [data-screening-id="screening-1"]').isVisible()).toBe(true);
        expect(wrapper.get('[data-testid="cineclub-dashboard"]').isVisible()).toBe(true);
        await wrapper.get('.screening-poster').trigger('click');
        await flushPromises();
        expect(wrapper.find('#club-calendar-panel').exists()).toBe(false);
        expect(document.body.style.overflow).toBe('');
        expect(wrapper.emitted('openMovie')).toEqual([[screening().tmdbId]]);
        expect(wrapper.emitted('sectionChange')?.some(([section]) => section === 'calendario')).toBe(false);
        wrapper.unmount();
    });

    it('passa alla modifica e riapre il popup dopo Annulla senza bloccare lo scorrimento', async () => {
        const wrapper = await openClub();
        await (wrapper.vm as unknown as { openActivity(clubId: string, section: string, screeningId: string): Promise<void> })
            .openActivity(testClub.id, 'calendario', 'screening-1');
        await flushPromises();
        const edit = wrapper.findAll('.screening-tools button').find(button => button.text() === 'Modifica')!;
        expect(document.body.style.overflow).toBe('hidden');
        await edit.trigger('click');
        await flushPromises();
        expect(wrapper.find('#club-calendar-panel').exists()).toBe(false);
        expect(wrapper.get('.schedule-modal').isVisible()).toBe(true);
        expect(document.body.style.overflow).toBe('');
        await wrapper.get('.schedule-close').trigger('click');
        await flushPromises();
        expect(wrapper.find('.schedule-modal').exists()).toBe(false);
        expect(wrapper.get('#club-calendar-panel [data-screening-id="screening-1"]').isVisible()).toBe(true);
        expect(document.body.style.overflow).toBe('hidden');
        await wrapper.get('.calendar-popup-close').trigger('click');
        await flushPromises();
        expect(document.body.style.overflow).toBe('');
        wrapper.unmount();
    });

    it('non mostra il controllo calendario se la sorgente non lo supporta', async () => {
        const wrapper = await openClub(false);
        expect(wrapper.find('#club-calendar-tab').exists()).toBe(false);
        expect(wrapper.find('[role="tablist"]').exists()).toBe(false);
        expect(wrapper.find('#cineclub-visti-counter').exists()).toBe(true);
        wrapper.unmount();
    });
});

describe('CineClub — espansione dei membri', () => {
    it('ordina prima gli admin e poi i nickname alfabeticamente, ignorando le maiuscole', async () => {
        const dataSource = createDataSource();
        vi.mocked(dataSource.getUsers).mockResolvedValue([
            { userId: '1', displayName: 'Bruno', role: 'member', films: [] },
            { userId: '2', displayName: 'Zoe', role: 'admin', films: [] },
            { userId: '3', displayName: 'anna', role: 'member', films: [] },
            { userId: '4', displayName: 'Marco', role: 'admin', films: [] }
        ]);
        const wrapper = mount(CineClubUsers, { props: { dataSource } });
        await flushPromises();
        expect(wrapper.findAll('.cineclub-utenti-member-name > span:first-of-type').map(name => name.text()))
            .toEqual(['Marco', 'Zoe', 'anna', 'Bruno']);
        wrapper.unmount();
    });

    it('espande e richiude la riga dei film con aria-expanded', async () => {
        const dataSource = createDataSource();
        vi.mocked(dataSource.getUsers).mockResolvedValue([{
            userId: 'user-1',
            displayName: 'Luca',
            role: 'member',
            films: [{ tmdbId: 550, title: 'Fight Club', posterPath: null }]
        }]);
        const wrapper = mount(CineClubUsers, { props: { dataSource } });
        await flushPromises();

        const toggle = wrapper.get('.cineclub-utenti-member-name');
        expect(toggle.attributes('aria-expanded')).toBe('true');
        expect((wrapper.get('.cineclub-utenti-posters-row').element as HTMLElement).style.display).not.toBe('none');

        await toggle.trigger('click');
        expect(wrapper.get('.cineclub-utenti-member-name').attributes('aria-expanded')).toBe('false');
        expect((wrapper.get('.cineclub-utenti-posters-row').element as HTMLElement).style.display).toBe('none');
        wrapper.unmount();
    });
});

describe('CineClub — form inline invito accessibile', () => {
    it('associa label ed errore al campo e consente di ritentare', async () => {
        const { directory, dataSource } = createDirectory([]);
        vi.mocked(directory.join).mockRejectedValueOnce(new Error('codice errato')).mockResolvedValue(testClub);
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(CineClubFeature, {
            attachTo: document.body,
            global: { plugins: [pinia], provide: { [CINECLUB_DATA_SOURCE as symbol]: directory } }
        });
        await (wrapper.vm as unknown as { open(): Promise<void> }).open();
        await flushPromises();

        expect(wrapper.find('#cineclub-invite-dialog').exists()).toBe(false);
        await wrapper.get('#cineclub-add-button').trigger('click');
        await wrapper.get('[data-entry-action="join"]').trigger('click');
        expect(wrapper.get('label[for="cineclub-invite-input"]').text()).toContain('Codice invito');
        await wrapper.get('#cineclub-invite-input').setValue('INVITO-NON-VALIDO');
        await wrapper.get('#cineclub-invite-form').trigger('submit');
        await flushPromises();
        expect(wrapper.get('#cineclub-invite-input').attributes('aria-invalid')).toBe('true');
        expect(wrapper.get('#cineclub-invite-input').attributes('aria-describedby')).toBe('cineclub-invite-error');
        expect(wrapper.get('#cineclub-invite-error').attributes('role')).toBe('alert');
        expect(wrapper.find('[data-testid="cineclub-lobby"]').exists()).toBe(true);

        await wrapper.get('#cineclub-invite-form').trigger('submit');
        await flushPromises();
        expect(directory.join).toHaveBeenCalledTimes(2);
        expect(directory.forClub).toHaveBeenCalledWith(testClub.id);
        vi.spyOn(wrapper.get('#cineclub-members-button').element, 'getBoundingClientRect').mockReturnValue(new DOMRect(300, 148, 44, 44));
        await wrapper.get('#cineclub-members-button').trigger('click');
        await flushPromises();
        document.querySelector<HTMLButtonElement>('#cineclub-invite-button')!.click();
        await flushPromises();
        expect(document.querySelector('#cineclub-invite-code')?.textContent).toBe(testClub.inviteCode);
        expect(dataSource.getDashboard).toHaveBeenCalled();
        wrapper.unmount();
    });
});

describe('CineClub — recupero degli errori', () => {
    it('ritenta le valutazioni e mantiene disponibile la chiusura durante il caricamento', async () => {
        const dataSource = createDataSource();
        vi.mocked(dataSource.getWatchedFilmRatings).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({
            tmdbId: 550, title: 'Fight Club', posterPath: null, watchDate: '2026-09-01', avgRating: null, ratings: []
        });
        const wrapper = mount(CineClubRatingModal, {
            attachTo: document.body, props: { dataSource, tmdbId: 550 }, global: { stubs: { Teleport: true } }
        });
        expect(wrapper.text()).toContain('Chiudi');
        await flushPromises();
        expect(wrapper.get('[role="alert"]').text()).toContain('offline');
        await wrapper.findAll('button')[0].trigger('click');
        await flushPromises();
        expect(dataSource.getWatchedFilmRatings).toHaveBeenCalledTimes(2);
        expect(wrapper.find('[role="alert"]').exists()).toBe(false);
        expect(wrapper.text()).toContain('Fight Club');
        wrapper.unmount();
    });
});

describe('CineClub — lingua delle sezioni', () => {
    it('usa la lingua attiva per membri vuoti e recensioni vuote', async () => {
        const labels: Record<string, string> = {
            'cineclub.usersTitle': 'Members ({count})',
            'cineclub.memberNoFilms': 'No films watched with the club yet.',
            'cineclub.ratingsTitle': 'Ratings ({count})',
            'cineclub.noMemberRatings': 'No member has rated this film yet.',
            'cineclub.noRating': 'No rating'
        };
        window.i18n = { currentLanguage: 'en', t: (key: string) => labels[key] ?? key };
        const dataSource = createDataSource();
        vi.mocked(dataSource.getUsers).mockResolvedValue([{ userId: 'user-1', displayName: 'Luca', role: 'member', films: [] }]);
        vi.mocked(dataSource.getWatchedFilmRatings).mockResolvedValue({
            tmdbId: 550, title: 'Fight Club', posterPath: null, watchDate: '2026-09-01', avgRating: null, ratings: []
        });
        const users = mount(CineClubUsers, { props: { dataSource } });
        const ratings = mount(CineClubRatingModal, {
            attachTo: document.body, props: { dataSource, tmdbId: 550 }, global: { stubs: { Teleport: true } }
        });
        await flushPromises();
        expect(users.text()).toContain('Members (1)');
        expect(users.text()).toContain('No films watched with the club yet.');
        expect(ratings.text()).toContain('Ratings (0)');
        expect(ratings.text()).toContain('No member has rated this film yet.');
        expect(ratings.text()).toContain('No rating');
        users.unmount();
        ratings.unmount();
    });
});
