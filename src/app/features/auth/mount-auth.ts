import { createApp, type ComponentPublicInstance } from 'vue';
import { appDataLayer } from '../../data/app-data-layer';
import { getMovieTracker } from '../../legacy/movie-tracker-bridge';
import { useSessionStore } from '../../stores/session';
import { appPinia } from '../../vue-runtime';
import { authManager } from '../../../js/utils/auth.js';
import AuthDialog from './AuthDialog.vue';
import AuthGate from './AuthGate.vue';
import AuthMenu from './AuthMenu.vue';
import {
    AUTH_FEATURE_SERVICE,
    AUTH_NOTIFICATION,
    AUTH_PROFILE_DATA_SOURCE,
    type AuthFeatureListener,
    type AuthFeatureService,
    type EmailConfirmationPayload,
    type PasswordResetPayload
} from './auth.contract';

type DialogMode = 'login' | 'register' | 'reset';

interface AuthGateExposed extends ComponentPublicInstance {
    show(form?: 'login' | 'register' | 'reset' | 'new-password'): void;
    reset(): void;
    handleResetPassword(payload: PasswordResetPayload): void;
    handleEmailConfirmation(payload: EmailConfirmationPayload): Promise<void>;
}

interface AuthMenuExposed extends ComponentPublicInstance {
    synchronize(): Promise<void>;
    reset(): void;
}

interface ProfilePageExposed extends ComponentPublicInstance {
    load(): Promise<void>;
    reset(): void;
}

interface AuthDialogExposed extends ComponentPublicInstance {
    open(): void;
    close(): void;
}

export interface AuthFeatureController {
    synchronize(): Promise<void>;
    loadProfile(): Promise<void>;
    refreshProfile(): Promise<void>;
    showLogin(): void;
    showRegister(): void;
    showResetPassword(): void;
    reset(): void;
}

const service = authManager as unknown as AuthFeatureService;
const notify = (message: string, type: 'info' | 'success' | 'warning' | 'error' = 'info') => {
    void getMovieTracker()
        .then(tracker => tracker.showNotification?.(message, type))
        .catch(error => console.error('Notification bridge failed:', error));
};

function configure(app: ReturnType<typeof createApp>): void {
    app.use(appPinia);
    app.provide(AUTH_FEATURE_SERVICE, service);
    app.provide(AUTH_PROFILE_DATA_SOURCE, appDataLayer.profile);
    app.provide(AUTH_NOTIFICATION, notify);
}

function setShellVisibility(authenticated: boolean): void {
    const gate = document.getElementById('auth-gate');
    const shell = document.getElementById('app');
    if (gate) gate.style.display = authenticated ? 'none' : 'flex';
    if (shell) shell.style.display = authenticated ? 'flex' : 'none';
}

let controller: AuthFeatureController | null = null;

export function mountAuthFeature(): AuthFeatureController | null {
    if (controller) return controller;

    const gateHost = document.getElementById('auth-gate');
    const menuHost = document.getElementById('auth-menu-vue-root');
    const profileHost = document.getElementById('profile-vue-root');
    if (!gateHost || !menuHost || !profileHost) return null;

    const gateApp = createApp(AuthGate);
    configure(gateApp);
    const gate = gateApp.mount(gateHost) as AuthGateExposed;

    let featureController: AuthFeatureController;
    const menuApp = createApp(AuthMenu, {
        onOpenProfile: () => void getMovieTracker()
            .then(tracker => tracker.navigateToPage?.('profile')),
        onReportIssue: () => void getMovieTracker()
            .then(tracker => tracker.showBugReportModal?.())
            .catch(error => console.error('Bug report load failed:', error)),
        onShowLogin: () => featureController.showLogin()
    });
    configure(menuApp);
    const menu = menuApp.mount(menuHost) as AuthMenuExposed;

    let profile: ProfilePageExposed | null = null;
    let profilePromise: Promise<ProfilePageExposed> | null = null;
    const ensureProfile = async (): Promise<ProfilePageExposed> => {
        if (profile) return profile;
        if (!profilePromise) {
            profilePromise = import('./ProfilePage.vue').then(({ default: ProfilePage }) => {
                const profileApp = createApp(ProfilePage, {
                    onProfileChanged: () => void menu.synchronize()
                });
                configure(profileApp);
                profile = profileApp.mount(profileHost) as ProfilePageExposed;
                return profile;
            }).catch(error => {
                profilePromise = null;
                throw error;
            });
        }
        return profilePromise;
    };

    const dialogs = new Map<DialogMode, AuthDialogExposed>();
    const openDialog = (mode: DialogMode) => dialogs.get(mode)?.open();
    for (const mode of ['login', 'register', 'reset'] as DialogMode[]) {
        const host = document.getElementById(`${mode === 'reset' ? 'reset-password' : mode}-modal`);
        if (!host) continue;
        const app = createApp(AuthDialog, {
            mode,
            onSwitch: openDialog,
            onVisibilityChange: (visible: boolean) => host.classList.toggle('show', visible)
        });
        configure(app);
        dialogs.set(mode, app.mount(host) as AuthDialogExposed);
    }

    featureController = {
        async synchronize() {
            const user = service.getCurrentUser();
            const authenticated = service.isUserAuthenticated() && !!user?.id;
            useSessionStore(appPinia).setSession(authenticated, user?.id ?? null);
            setShellVisibility(authenticated);
            if (authenticated) {
                await menu.synchronize();
            } else {
                menu.reset();
                profile?.reset();
                gate.show('login');
            }
        },
        async loadProfile() {
            await this.synchronize();
            await (await ensureProfile()).load();
        },
        async refreshProfile() {
            const mountedProfile = await ensureProfile();
            await Promise.all([mountedProfile.load(), menu.synchronize()]);
        },
        showLogin() {
            if (service.isUserAuthenticated()) {
                openDialog('login');
                return;
            }
            gate.show('login');
            setShellVisibility(false);
        },
        showRegister() {
            if (service.isUserAuthenticated()) openDialog('register');
            else {
                gate.show('register');
                setShellVisibility(false);
            }
        },
        showResetPassword() {
            if (service.isUserAuthenticated()) openDialog('reset');
            else {
                gate.show('reset');
                setShellVisibility(false);
            }
        },
        reset() {
            useSessionStore(appPinia).setSession(false);
            menu.reset();
            profile?.reset();
            gate.reset();
            dialogs.forEach(dialog => dialog.close());
            setShellVisibility(false);
        }
    };

    controller = featureController;
    window.authFeature = controller;

    const authListener: AuthFeatureListener = () => void controller?.synchronize();
    service.addListener(authListener);

    const electron = window.electronAPI;
    electron?.onAuthConfirmed?.((payload: EmailConfirmationPayload) => {
        void gate.handleEmailConfirmation(payload).then(() => controller?.synchronize());
    });
    electron?.onPasswordResetReceived?.((payload: PasswordResetPayload) => {
        setShellVisibility(false);
        gate.handleResetPassword(payload);
    });

    void controller.synchronize();
    return controller;
}
