import { createApp, type App, type ComponentPublicInstance } from 'vue';
import MovieDetail from './MovieDetail.vue';
import type {
    MovieActionDetail,
    MovieDetailDependencies,
    MovieDetailModel,
    MovieId,
    MovieReferer,
    MovieUserStatus
} from './movie.contract';

interface MovieDetailExposed extends ComponentPublicInstance {
    show(
        movie: MovieDetailModel,
        userStatus?: MovieUserStatus | null,
        referer?: MovieReferer | null
    ): Promise<void>;
    hide(): void;
    updateActionButtons(status: MovieUserStatus | null, movieId?: MovieId, userRating?: number | null): void;
    updateCineClubProposalState(proposed: boolean): void;
    showActionFeedback(action: MovieUserStatus): void;
}

export class MovieDetailController {
    private app: App<Element> | null = null;
    private page: MovieDetailExposed | null = null;
    private host: HTMLElement | null = null;

    constructor(private readonly dependencies: MovieDetailDependencies) {}

    init(): void {
        this.ensureMounted();
    }

    async show(
        movie: MovieDetailModel,
        userStatus: MovieUserStatus | null = null,
        referer: MovieReferer | null = null
    ): Promise<void> {
        this.ensureMounted();
        await this.page?.show(movie, userStatus, referer);
    }

    hide(): void {
        this.page?.hide();
    }

    updateActionButtons(status: MovieUserStatus | null, movieId?: MovieId, userRating?: number | null): void {
        this.page?.updateActionButtons(status, movieId, userRating);
    }

    updateCineClubProposalState(proposed: boolean): void {
        this.page?.updateCineClubProposalState(proposed);
    }

    showActionFeedback(_button: HTMLButtonElement | null, action: MovieUserStatus): void {
        this.page?.showActionFeedback(action);
    }

    private ensureMounted(): void {
        const modal = document.getElementById('movie-modal');
        const modalContent = modal?.querySelector<HTMLElement>('.modal-content');
        if (!modal || !modalContent) throw new Error('Movie detail modal host not found');

        let nextHost = modalContent.querySelector<HTMLElement>('#movie-detail-vue-root');
        if (!nextHost) {
            this.unmount();
            modalContent.innerHTML = '<div id="movie-detail-vue-root"></div>';
            nextHost = modalContent.querySelector<HTMLElement>('#movie-detail-vue-root');
        }
        if (!nextHost) throw new Error('Movie detail Vue root not found');

        if (this.app && this.host === nextHost && nextHost.isConnected) return;
        this.unmount();

        this.app = createApp(MovieDetail, {
            loadVideos: this.dependencies.loadVideos,
            loadRecommendations: this.dependencies.loadRecommendations,
            loadCineClubStatuses: this.dependencies.loadCineClubStatuses,
            onOpenMovie: (movieId: number | string) => {
                window.dispatchEvent(new CustomEvent('movieSelected', { detail: { movieId } }));
            },
            onMovieAction: (detail: MovieActionDetail) => {
                window.dispatchEvent(new CustomEvent<MovieActionDetail>('movieAction', { detail }));
            }
        });
        this.host = nextHost;
        this.page = this.app.mount(nextHost) as MovieDetailExposed;
    }

    private unmount(): void {
        if (this.app) {
            try {
                this.app.unmount();
            } catch (error) {
                console.warn('Movie detail Vue cleanup failed:', error);
            }
        }
        this.app = null;
        this.page = null;
        this.host = null;
    }
}
