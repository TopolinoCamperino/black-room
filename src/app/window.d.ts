import type { SupabasePublicConfig } from './config/runtime-config';
import type { AppDataLayer } from './data/app-data-layer';
import type { AuthFeatureController } from './features/auth/mount-auth';
import type {
    AuthFeatureUser,
    EmailConfirmationPayload,
    PasswordResetPayload
} from './features/auth/auth.contract';
import type { CineClubFeatureController } from './features/cineclub/mount-cineclub';
import type { AppFeatureLoader } from './features/lazy-features';
import type { MovieDetailModel, MovieSummary } from './features/movies/movie.contract';
import type { PersonalMovieListsFeatureController } from './features/personal-lists/mount-personal-movie-lists';
import type { PersonalMovieListActionContext } from './features/personal-lists/personal-lists.contract';
import type { StatisticsFeatureController } from './features/statistics/mount-statistics';
import type { FriendsFeatureController } from './features/friends/mount-friends';
import type { ShellFeatureController } from './features/shell/mount-shell';
import type { AppPage, ShellSearchResult } from './features/shell/shell.contract';

interface AuthManagerBridge {
    user?: AuthFeatureUser | null;
    isUserAuthenticated?: () => boolean;
    getDisplayName?: () => string;
    getAccessToken?: () => Promise<string | null>;
    refreshAuthState?: () => Promise<unknown>;
}

interface MovieTrackerBridge {
    readonly isInitialized?: boolean;
    currentPage?: string | null;
    api?: {
        getMovieDetails?: (movieId: number) => Promise<MovieDetailModel>;
        searchMovies?: (
            query: string,
            options?: { signal?: AbortSignal; maxResults?: number }
        ) => Promise<ShellSearchResult[]>;
        getDirectorFilmographySummaries?: (directorNames: string[]) => Promise<Array<{
            director: string;
            directorId: number | null;
            filmographyCount: number | null;
            profilePath: string | null;
        }>>;
    };
    showDirectorFilmography?: (directorName: string) => Promise<void>;
    showMovieDetail?: (movieId: number) => Promise<void> | void;
    showPersonDetail?: (personId: number) => Promise<void> | void;
    handlePersonalMovieListAction?: (
        context: PersonalMovieListActionContext
    ) => Promise<boolean | void> | boolean | void;
    showRandomWatchlistMovie?: (movie?: MovieSummary | null, excludedId?: string | number | null) => Promise<void> | void;
    navigateToPage?: (page: string) => Promise<void> | void;
    loadPageContent?: (page: AppPage) => Promise<void> | void;
    reloadMovieContent?: () => Promise<void> | void;
    showBugReportModal?: () => Promise<void> | void;
    openFriendFromVue?: (
        friend: import('./data/repositories/friendship-repository').FriendDirectoryEntry,
        button?: HTMLElement
    ) => Promise<void> | void;
    showNotification?: (
        message: string,
        type?: 'info' | 'success' | 'warning' | 'error'
    ) => void;
    showRandomLoadingOverlay?: (options?: {
        sourceLabel?: string;
        candidates?: MovieSummary[];
        onReroll?: (() => void) | null;
        onRetry?: (() => void) | null;
    }) => number | null;
    setRandomDrawCandidates?: (candidates: MovieSummary[], requestId?: number | null) => void;
    revealRandomMovie?: (movie: MovieDetailModel | MovieSummary, requestId?: number | null) => void;
    showRandomFeedback?: (kind: 'empty' | 'error', requestId?: number | null) => void;
    hideRandomOverlay?: () => void;
}

declare global {
    interface Window {
        supabaseConfig?: SupabasePublicConfig;
        movieTracker?: MovieTrackerBridge;
        movieTrackerReady?: Promise<MovieTrackerBridge>;
        performanceManager?: {
            getSettings?: () => { imageQuality?: string; cacheSize?: number; [key: string]: unknown };
            isLowPerformance?: () => boolean;
        };
        authManager?: AuthManagerBridge;
        i18n?: unknown;
        burstConfetti?: (...args: number[]) => void;
        _wfx?: unknown;
        appDataLayer?: AppDataLayer;
        appFeatureLoader?: AppFeatureLoader;
        statisticsFeature?: StatisticsFeatureController;
        friendsFeature?: FriendsFeatureController;
        cineclubFeature?: CineClubFeatureController;
        cineclubMembership?: CineClubFeatureController;
        personalMovieListsFeature?: PersonalMovieListsFeatureController;
        authFeature?: AuthFeatureController;
        shellFeature?: ShellFeatureController;
        electronAPI?: {
            getSupabaseConfig?: () => Promise<unknown>;
            openExternal?: (url: string) => Promise<void>;
            onAuthConfirmed?: (callback: (payload: EmailConfirmationPayload) => void) => unknown;
            onPasswordResetReceived?: (callback: (payload: PasswordResetPayload) => void) => unknown;
            [key: string]: unknown;
        };
    }
}

export {};
