import { createApp, type ComponentPublicInstance } from 'vue';
import { appDataLayer } from '../../data/app-data-layer';
import { getMovieTracker } from '../../legacy/movie-tracker-bridge';
import { useSessionStore } from '../../stores/session';
import { appPinia } from '../../vue-runtime';
import CineClubFeature from './CineClubFeature.vue';
import type { CineClubSummary } from '../../data/repositories/cineclub-repository';
import {
    CINECLUB_DATA_SOURCE,
    CINECLUB_MOVIE_LOADER,
    type CineClubSection,
    type CineClubDataSource,
    type CineClubActionContext
} from './cineclub.contract';

interface CineClubExposed extends ComponentPublicInstance {
    openActivity(clubId: string, section: CineClubSection, screeningId?: string): Promise<void>;
    initialize(): Promise<void>;
    open(): Promise<void>;
    enter(): void;
    exit(): void;
    navigateTo(section: CineClubSection): void;
    reset(): void;
    readonly isMember: boolean;
    readonly activeClub: CineClubSummary | null;
    readonly dataSource: CineClubDataSource | null;
    readonly clubs: CineClubSummary[];
    readonly hasClubs: boolean;
    contextForClub(clubId: string): CineClubActionContext | null;
    chooseProposalClub(movie: { tmdbId: number; title: string }): Promise<CineClubActionContext | null>;
}

export interface CineClubFeatureController {
    openActivity(clubId: string, section: CineClubSection, screeningId?: string): Promise<void>;
    initialize(): Promise<void>;
    open(): Promise<void>;
    handleCineClubButtonClick(): Promise<void>;
    enter(): void;
    exit(): void;
    navigateTo(section: CineClubSection): void;
    reset(): void;
    readonly isMember: boolean;
    readonly activeClub: CineClubSummary | null;
    readonly dataSource: CineClubDataSource | null;
    readonly clubs: CineClubSummary[];
    readonly hasClubs: boolean;
    contextForClub(clubId: string): CineClubActionContext | null;
    chooseProposalClub(movie: { tmdbId: number; title: string }): Promise<CineClubActionContext | null>;
    proposedTmdbIds: Set<number>;
}

let controller: CineClubFeatureController | null = null;

function synchronizeSession(): void {
    const manager = window.authManager;
    const authenticated = manager?.isUserAuthenticated?.() ?? false;
    useSessionStore(appPinia).setSession(
        authenticated,
        authenticated ? manager?.user?.id ?? null : null
    );
}

function showCineClubShell(): void {
    document.querySelectorAll<HTMLElement>('.page-content .page').forEach(page => {
        page.style.display = 'none';
        page.classList.remove('active');
    });
    const home = document.getElementById('cineclub-home');
    if (home) {
        home.style.display = '';
        home.classList.add('active');
    }
    document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
    document.querySelector('.cineclub-btn')?.classList.add('active');
    document.querySelector('.sidebar')?.classList.add('sidebar--collapsed');
    document.body.classList.add('cineclub-active');
}

function updateSectionClass(section: CineClubSection): void {
    document.body.classList.toggle('cineclub-subpage', section !== 'dashboard' && section !== 'calendario');
}

function leaveCineClubShell(navigateHome: boolean): void {
    document.querySelector('.sidebar')?.classList.remove('sidebar--collapsed');
    document.querySelector('.cineclub-btn')?.classList.remove('active');
    document.body.classList.remove('cineclub-active', 'cineclub-subpage');
    document.querySelectorAll<HTMLElement>('.page-content .page').forEach(page => {
        page.style.display = '';
    });
    if (!navigateHome) return;
    if (window.movieTracker) window.movieTracker.currentPage = null;
    const homeNavItem = document.querySelector<HTMLElement>('[data-page="home"]');
    homeNavItem?.click();
}

async function showRandomMovie(tmdbId: number): Promise<void> {
    const tracker = await getMovieTracker();
    if (!tracker.api?.getMovieDetails || !tracker.showRandomLoadingOverlay || !tracker.revealRandomMovie) {
        await tracker.showMovieDetail?.(tmdbId);
        return;
    }
    const requestId = tracker.showRandomLoadingOverlay({
        sourceLabel: controller?.activeClub?.name || 'CineClub',
        onRetry: () => showRandomMovie(tmdbId)
    });
    try {
        let proposals;
        try {
            proposals = await controller?.dataSource?.getProposals();
        } catch {
            proposals = undefined;
        }
        const candidates = Array.isArray(proposals)
            ? proposals.map(proposal => ({
                id: proposal.tmdbId,
                title: proposal.title,
                posterPath: proposal.posterPath
            }))
            : [];
        tracker.setRandomDrawCandidates?.(candidates, requestId);
        const winner = candidates.find(movie => String(movie.id) === String(tmdbId));
        if (winner) {
            tracker.revealRandomMovie(winner, requestId);
            return;
        }
        const details = await tracker.api.getMovieDetails(tmdbId);
        tracker.revealRandomMovie(details, requestId);
    } catch {
        tracker.showRandomFeedback?.('error', requestId);
    }
}

export function mountCineClubFeature(): CineClubFeatureController | null {
    if (controller) return controller;
    const host = document.getElementById('cineclub-vue-root');
    if (!host) return null;

    let page: CineClubExposed;
    const app = createApp(CineClubFeature, {
        onEnter: () => showCineClubShell(),
        onExit: () => leaveCineClubShell(true),
        onSectionChange: (section: CineClubSection) => updateSectionClass(section),
        onClubChange: (club: CineClubSummary | null) => {
            controller?.proposedTmdbIds.clear();
            document.dispatchEvent(new CustomEvent('cineclubChanged', { detail: { clubId: club?.id ?? null } }));
        },
        onOpenMovie: (tmdbId: number) => void getMovieTracker()
            .then(tracker => tracker.showMovieDetail?.(tmdbId)),
        onRandomMovie: (tmdbId: number) => void showRandomMovie(tmdbId)
    });
    app.use(appPinia);
    app.provide(CINECLUB_DATA_SOURCE, appDataLayer.cineClub);
    app.provide(CINECLUB_MOVIE_LOADER, async movieId => {
        const tracker = await getMovieTracker();
        if (!tracker.api?.getMovieDetails) throw new Error('Caricamento film non disponibile');
        return tracker.api.getMovieDetails(movieId);
    });
    page = app.mount(host) as CineClubExposed;
    let initializedUserId: string | null = null;
    let initializationPromise: Promise<void> | null = null;

    controller = {
        proposedTmdbIds: new Set<number>(),
        async initialize() {
            synchronizeSession();
            const userId = window.authManager?.user?.id ?? null;
            if (initializedUserId === userId && initializationPromise) {
                await initializationPromise;
                return;
            }
            initializedUserId = userId;
            initializationPromise = page.initialize().catch(error => {
                initializedUserId = null;
                initializationPromise = null;
                throw error;
            });
            await initializationPromise;
        },
        async open() {
            await this.initialize();
            await page.open();
        },
        async openActivity(clubId, section, screeningId) {
            synchronizeSession();
            await page.openActivity(clubId, section, screeningId);
        },
        async handleCineClubButtonClick() {
            await this.open();
        },
        async chooseProposalClub(movie) {
            await this.initialize();
            synchronizeSession();
            const userId = useSessionStore(appPinia).userId;
            const context = await page.chooseProposalClub(movie);
            if (!context) return null;
            return {
                ...context,
                isValid() {
                    synchronizeSession();
                    return !!userId && useSessionStore(appPinia).userId === userId
                        && context.isValid();
                }
            };
        },
        enter() {
            page.enter();
        },
        exit() {
            page.exit();
            leaveCineClubShell(false);
        },
        navigateTo(section) {
            page.navigateTo(section);
        },
        reset() {
            initializedUserId = null;
            initializationPromise = null;
            useSessionStore(appPinia).setSession(false);
            page.reset();
            this.proposedTmdbIds.clear();
            leaveCineClubShell(false);
        },
        get isMember() {
            return page.isMember;
        },
        get activeClub() {
            return page.activeClub;
        },
        get dataSource() {
            return page.dataSource;
        },
        get clubs() {
            return page.clubs;
        },
        get hasClubs() {
            return page.hasClubs;
        },
        contextForClub(clubId) {
            synchronizeSession();
            const context = page.contextForClub(clubId);
            if (!context) return null;
            const userId = useSessionStore(appPinia).userId;
            return {
                ...context,
                isValid() {
                    synchronizeSession();
                    return !!userId && useSessionStore(appPinia).userId === userId
                        && context.isValid();
                }
            };
        }
    };

    window.cineclubFeature = controller;
    window.cineclubMembership = controller;
    return controller;
}
