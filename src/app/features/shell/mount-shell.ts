import { createApp, type ComponentPublicInstance } from 'vue';
import { appDataLayer } from '../../data/app-data-layer';
import { getMovieTracker } from '../../legacy/movie-tracker-bridge';
import { appPinia } from '../../vue-runtime';
import ShellHeader from './ShellHeader.vue';
import SidebarNavigation from './SidebarNavigation.vue';
import { SHELL_DATA_SOURCE, type AppPage, type ShellDataSource } from './shell.contract';
import { NOTIFICATIONS_DATA_SOURCE, type AppNotification } from '../notifications/notifications.contract';
import { translate } from '../movies/movie-format';

interface SidebarExposed extends ComponentPublicInstance {
    setActive(page: AppPage): void;
    setCounts(counts: { watchlist: number; watched: number }): void;
}

export interface ShellFeatureController {
    navigate(page: AppPage): Promise<void>;
    refreshCounts(): Promise<void>;
    readonly currentPage: AppPage;
}

export const shellDataSource: ShellDataSource = {
    async search(query, signal) {
        const api = (await getMovieTracker()).api;
        if (!api?.searchMovies) throw new Error('Servizio ricerca non disponibile');
        const results = await api.searchMovies(query, { signal, maxResults: 12 });
        return Array.isArray(results) ? results : [];
    },
    async counts() {
        if (!window.authManager?.isUserAuthenticated?.()) return { watchlist: 0, watched: 0 };
        const [watchlist, watched] = await Promise.all([
            appDataLayer.movies.list('watchlist'),
            appDataLayer.movies.list('watched')
        ]);
        return { watchlist: watchlist.length, watched: watched.length };
    }
};

function configure(app: ReturnType<typeof createApp>): void {
    app.use(appPinia);
    app.provide(SHELL_DATA_SOURCE, shellDataSource);
    app.provide(NOTIFICATIONS_DATA_SOURCE, {
        list: async options => (await appDataLayer.getNotifications()).list(options),
        markRead: async id => (await appDataLayer.getNotifications()).markRead(id),
        markAllRead: async () => (await appDataLayer.getNotifications()).markAllRead()
    });
}

let controller: ShellFeatureController | null = null;

export function mountShellFeature(): ShellFeatureController | null {
    if (controller) return controller;
    const sidebarHost = document.getElementById('shell-sidebar-vue-root');
    const headerHost = document.getElementById('shell-header-vue-root');
    if (!sidebarHost || !headerHost) return null;

    let shellController!: ShellFeatureController;
    const sidebarApp = createApp(SidebarNavigation, {
        onNavigate: (page: AppPage) => void shellController.navigate(page),
        onOpenCineClub: () => void getMovieTracker()
            .then(() => window.appFeatureLoader?.cineClub())
            .then(feature => feature?.open())
            .catch(error => console.error('CineClub load failed:', error)),
        onReportIssue: () => void getMovieTracker()
            .then(tracker => tracker.showBugReportModal?.())
            .catch(error => console.error('Bug report load failed:', error))
    });
    configure(sidebarApp);
    const sidebar = sidebarApp.mount(sidebarHost) as SidebarExposed;

    const headerApp = createApp(ShellHeader, {
        onOpenNotification: async (notification: AppNotification) => {
            try {
                const { openNotification } = await import('../notifications/open-notification');
                await openNotification(notification);
            } catch (error) {
                console.error('Notification navigation failed:', error);
                (await getMovieTracker()).showNotification?.(
                    translate('notifications.openError', 'Questo contenuto non è più disponibile. Riprova.'), 'error'
                );
            }
        },
        onOpenMovie: (movieId: number) => void getMovieTracker()
            .then(tracker => tracker.showMovieDetail?.(movieId))
            .catch(error => console.error('Movie detail load failed:', error)),
        onOpenPerson: (personId: number) => void getMovieTracker()
            .then(tracker => tracker.showPersonDetail?.(personId))
            .catch(error => console.error('Person detail load failed:', error)),
        onLanguageChanged: () => window.setTimeout(
            () => void getMovieTracker()
                .then(tracker => tracker.reloadMovieContent?.())
                .catch(error => console.error('Movie content reload failed:', error)),
            0
        )
    });
    configure(headerApp);
    headerApp.mount(headerHost);

    let currentPage: AppPage = 'home';
    shellController = {
        async navigate(page) {
            const target = document.getElementById(`${page}-page`);
            if (!target) {
                console.error(`Page not found: ${page}`);
                return;
            }
            if (currentPage === page && target.classList.contains('active')) return;

            document.querySelectorAll<HTMLElement>('.page').forEach(element => {
                element.classList.remove('active');
                element.style.display = '';
            });
            const cineclubHome = document.getElementById('cineclub-home');
            if (cineclubHome) {
                cineclubHome.style.display = 'none';
                cineclubHome.classList.remove('active');
            }
            window.cineclubFeature?.exit();
            target.classList.add('active');
            currentPage = page;
            sidebar.setActive(page);
            const tracker = await getMovieTracker();
            tracker.currentPage = page;
            await tracker.loadPageContent?.(page);
        },
        async refreshCounts() {
            try {
                sidebar.setCounts(await shellDataSource.counts());
            } catch (error) {
                console.error('Shell counters load failed:', error);
            }
        },
        get currentPage() {
            return currentPage;
        }
    };

    controller = shellController;
    window.shellFeature = controller;
    sidebar.setActive(currentPage);
    void controller.refreshCounts();
    return controller;
}
