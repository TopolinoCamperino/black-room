import { createApp, type ComponentPublicInstance } from 'vue';
import { appDataLayer } from '../../data/app-data-layer';
import { getMovieTracker } from '../../legacy/movie-tracker-bridge';
import { appPinia } from '../../vue-runtime';
import ShellHeader from './ShellHeader.vue';
import SidebarNavigation from './SidebarNavigation.vue';
import { SHELL_DATA_SOURCE, type AppPage, type NavigationTarget, type ShellDataSource } from './shell.contract';
import { NOTIFICATIONS_DATA_SOURCE, type AppNotification } from '../notifications/notifications.contract';
import { translate } from '../movies/movie-format';

interface NavigationExposed extends ComponentPublicInstance {
    setActive(page: NavigationTarget): void;
}

export interface ShellFeatureController {
    navigate(page: AppPage): Promise<void>;
    readonly currentPage: AppPage;
}

export const shellDataSource: ShellDataSource = {
    async search(query, signal) {
        const api = (await getMovieTracker()).api;
        if (!api?.searchMovies) throw new Error('Servizio ricerca non disponibile');
        const results = await api.searchMovies(query, { signal, maxResults: 12 });
        return Array.isArray(results) ? results : [];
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
const navigations: NavigationExposed[] = [];

/** Segna la destinazione attiva nella barra principale e nel menu del profilo. */
export function markActivePage(page: NavigationTarget): void {
    navigations.forEach(navigation => navigation.setActive(page));
}

function mountNavigation(hostId: string, variant: 'bar' | 'menu'): void {
    const host = document.getElementById(hostId);
    if (!host || host.hasChildNodes()) return;
    const app = createApp(SidebarNavigation, {
        variant,
        onNavigate: (page: AppPage) => void controller?.navigate(page),
        onOpenMore: () => document.getElementById('user-menu-btn')?.click(),
        onOpenCineClub: () => void getMovieTracker()
            .then(() => window.appFeatureLoader?.cineClub())
            .then(feature => {
                if (!feature) return;
                document.dispatchEvent(new Event('movieDetailNavigation'));
                return feature.open();
            })
            .catch(error => console.error('CineClub load failed:', error))
    });
    configure(app);
    navigations.push(app.mount(host) as NavigationExposed);
}

export function mountShellNavigation(): void {
    if (!controller) return;
    mountNavigation('shell-nav-vue-root', 'bar');
    mountNavigation('shell-sidebar-vue-root', 'menu');
    markActivePage(controller.currentPage);
}

export function mountShellFeature(): ShellFeatureController | null {
    if (controller) return controller;
    const headerHost = document.getElementById('shell-header-vue-root');
    if (!headerHost) return null;

    const headerApp = createApp(ShellHeader, {
        onGoHome: () => void controller?.navigate('home'),
        onOpenNotification: async (notification: AppNotification) => {
            try {
                const { openNotification } = await import('../notifications/open-notification');
                document.dispatchEvent(new Event('movieDetailNavigation'));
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
            .catch(error => console.error('Person detail load failed:', error))
    });
    configure(headerApp);
    headerApp.mount(headerHost);

    let currentPage: AppPage = 'home';
    controller = {
        async navigate(page) {
            const target = document.getElementById(`${page}-page`);
            if (!target) {
                console.error(`Page not found: ${page}`);
                return;
            }
            document.dispatchEvent(new Event('movieDetailNavigation'));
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
            markActivePage(page);
            const tracker = await getMovieTracker();
            tracker.currentPage = page;
            await tracker.loadPageContent?.(page);
        },
        get currentPage() {
            return currentPage;
        }
    };

    window.shellFeature = controller;
    return controller;
}
