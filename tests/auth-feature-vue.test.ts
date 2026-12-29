// @vitest-environment jsdom

import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AuthGate from '../src/app/features/auth/AuthGate.vue';
import AuthMenu from '../src/app/features/auth/AuthMenu.vue';
import ProfilePage from '../src/app/features/auth/ProfilePage.vue';
import {
    AUTH_FEATURE_SERVICE,
    AUTH_NOTIFICATION,
    AUTH_PROFILE_DATA_SOURCE,
    type AuthFeatureService
} from '../src/app/features/auth/auth.contract';
import { profileExportToCsv } from '../src/app/features/auth/profile-export';
import { useSessionStore } from '../src/app/stores/session';
import { ApiError } from '../src/app/data/api-error';

function authService(overrides: Partial<AuthFeatureService> = {}): AuthFeatureService {
    return {
        getCurrentUser: () => ({
            id: 'user-1',
            email: 'utente@example.com',
            created_at: '2025-01-10T00:00:00Z',
            user_metadata: { display_name: 'Nome locale' }
        }),
        isUserAuthenticated: () => true,
        signIn: vi.fn().mockResolvedValue({ success: true }),
        signUp: vi.fn().mockResolvedValue({ success: true, emailConfirmationRequired: true }),
        resetPasswordForEmail: vi.fn().mockResolvedValue({ success: true }),
        updatePassword: vi.fn().mockResolvedValue({ success: true }),
        updateEmail: vi.fn().mockResolvedValue(null),
        updateUserMetadata: vi.fn().mockResolvedValue(null),
        deleteAccount: vi.fn().mockResolvedValue({ success: true }),
        logout: vi.fn().mockResolvedValue({ success: true }),
        checkAuthState: vi.fn().mockResolvedValue(true),
        refreshAuthState: vi.fn().mockResolvedValue(undefined),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        ...overrides
    };
}

function profileSource(coverId?: string) {
    return {
        get: vi.fn().mockResolvedValue({
            display_name: 'Profilo remoto',
            avatar_data: 'data:image/png;base64,avatar',
            privacy_settings: { public_lists: false, show_movie_details: true, cover_id: coverId }
        }),
        update: vi.fn().mockImplementation(async changes => ({ ...changes })),
        updateAvatar: vi.fn().mockResolvedValue({ success: true }),
        exportData: vi.fn().mockResolvedValue({ watched: [], watchlist: [], favorites: [] })
    };
}

beforeEach(() => {
    localStorage.clear();
    window.i18n = undefined;
});

describe('feature Vue autenticazione e profilo', () => {
    it('mostra il nickname occupato sul campo nome in registrazione', async () => {
        const service = authService({ signUp: vi.fn().mockRejectedValue(new Error('Display name already taken')) });
        const wrapper = mount(AuthGate, { global: { provide: { [AUTH_FEATURE_SERVICE as symbol]: service } } });
        await wrapper.get('[data-tab="register"]').trigger('click');
        await wrapper.get('#auth-reg-name').setValue('Cinema');
        await wrapper.get('#auth-reg-email').setValue('new@example.test');
        await wrapper.get('#auth-reg-password').setValue('password');
        await wrapper.get('#auth-reg-confirm').setValue('password');
        await wrapper.get('#auth-register').trigger('submit');
        await flushPromises();
        expect(wrapper.get('#auth-reg-name-error').text()).toBe('Questo nickname è già in uso');
        expect(wrapper.get('#auth-reg-email-error').text()).toBe('');
        wrapper.unmount();
    });

    it('conserva il nome precedente e i metadati quando il database rifiuta un nickname duplicato', async () => {
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const profiles = profileSource();
        profiles.update.mockRejectedValueOnce(new ApiError(
            'duplicate key value violates unique constraint "user_profiles_display_name_normalized_key"', 409, { code: '23505' }
        ));
        const service = authService();
        const notify = vi.fn();
        const wrapper = mount(ProfilePage, { props: { onProfileChanged: vi.fn() }, global: {
            plugins: [pinia], provide: {
                [AUTH_FEATURE_SERVICE as symbol]: service, [AUTH_PROFILE_DATA_SOURCE as symbol]: profiles,
                [AUTH_NOTIFICATION as symbol]: notify
            }
        } });
        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        const nickname = wrapper.get('#profile-name');
        await nickname.trigger('focus');
        nickname.element.textContent = 'Nome occupato';
        await nickname.trigger('blur');
        await flushPromises();
        expect(nickname.text()).toBe('Profilo remoto');
        expect(service.updateUserMetadata).not.toHaveBeenCalled();
        expect(notify).toHaveBeenCalledWith('Questo nickname è già in uso', 'error');
        wrapper.unmount();
    });

    it('valida il login nel gate prima di chiamare Supabase', async () => {
        const service = authService();
        const wrapper = mount(AuthGate, {
            global: { provide: {
                [AUTH_FEATURE_SERVICE as symbol]: service,
                [AUTH_NOTIFICATION as symbol]: vi.fn()
            } }
        });

        await wrapper.get('#auth-login').trigger('submit');
        expect(wrapper.get('#auth-email-error').text()).toBe('Email non valida');
        expect(service.signIn).not.toHaveBeenCalled();

        await wrapper.get('#auth-email').setValue('utente@example.com');
        await wrapper.get('#auth-password').setValue('password');
        await wrapper.get('#auth-login').trigger('submit');
        await flushPromises();
        expect(service.signIn).toHaveBeenCalledWith('utente@example.com', 'password', true);
    });

    it('mostra la conferma email in un dialogo centrato e chiudibile via Escape', async () => {
        const service = authService();
        const wrapper = mount(AuthGate, {
            attachTo: document.body,
            global: { provide: {
                [AUTH_FEATURE_SERVICE as symbol]: service,
                [AUTH_NOTIFICATION as symbol]: vi.fn()
            } }
        });
        await wrapper.get('[data-tab="register"]').trigger('click');
        await wrapper.get('#auth-reg-name').setValue('Nome');
        await wrapper.get('#auth-reg-email').setValue('utente@example.com');
        await wrapper.get('#auth-reg-password').setValue('password');
        await wrapper.get('#auth-reg-confirm').setValue('password');
        await wrapper.get('#auth-register').trigger('submit');
        await flushPromises();

        const dialog = document.getElementById('email-confirmation-dialog');
        const closeButton = document.getElementById('email-confirmation-close');
        expect(service.signUp).toHaveBeenCalledWith('utente@example.com', 'password', { displayName: 'Nome' });
        expect(dialog?.getAttribute('role')).toBe('dialog');
        expect(dialog?.getAttribute('aria-modal')).toBe('true');
        expect(dialog?.textContent).toContain('utente@example.com');
        expect(document.querySelector('.auth-gate-subtitle')).toBeNull();
        expect(document.activeElement).toBe(closeButton);

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await flushPromises();
        expect(document.getElementById('email-confirmation-dialog')).toBeNull();
        wrapper.unmount();
    });

    it('gestisce il token recovery senza inserire HTML dinamico', async () => {
        const service = authService();
        const wrapper = mount(AuthGate, {
            global: { provide: {
                [AUTH_FEATURE_SERVICE as symbol]: service,
                [AUTH_NOTIFICATION as symbol]: vi.fn()
            } }
        });
        (wrapper.vm as unknown as { handleResetPassword(payload: unknown): void })
            .handleResetPassword({ access_token: 'token', type: 'recovery' });
        await wrapper.get('#new-password').setValue('nuova-password');
        await wrapper.get('#confirm-new-password').setValue('nuova-password');
        await wrapper.get('#auth-new-password-form').trigger('submit');
        await flushPromises();
        expect(service.updatePassword).toHaveBeenCalledWith('nuova-password', 'token');
    });

    it('carica menu, avatar e navigazione dal profilo Supabase-first', async () => {
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const profiles = profileSource();
        const onOpenProfile = vi.fn();
        const onReportIssue = vi.fn();
        const wrapper = mount(AuthMenu, {
            props: { onOpenProfile, onReportIssue, onShowLogin: vi.fn() },
            global: { plugins: [pinia], provide: {
                [AUTH_FEATURE_SERVICE as symbol]: authService(),
                [AUTH_PROFILE_DATA_SOURCE as symbol]: profiles,
                [AUTH_NOTIFICATION as symbol]: vi.fn()
            } }
        });

        await (wrapper.vm as unknown as { synchronize(): Promise<void> }).synchronize();
        await flushPromises();
        expect(wrapper.get('#user-name').text()).toBe('Profilo remoto');
        expect(wrapper.get('#header-user-avatar').attributes('src')).toContain('data:image/png');
        await wrapper.get('#user-menu-btn').trigger('click');
        expect(wrapper.get('#user-menu-content').classes()).toContain('active');
        expect(wrapper.findAll('[role="menuitem"]').map(item => item.attributes('id')))
            .toEqual(['user-profile', 'bug-report-btn', 'user-logout']);
        await wrapper.get('#user-profile').trigger('click');
        expect(onOpenProfile).toHaveBeenCalledOnce();
        await wrapper.get('#user-menu-btn').trigger('click');
        await wrapper.get('#bug-report-btn').trigger('click');
        expect(onReportIssue).toHaveBeenCalledOnce();
        expect(wrapper.get('#user-menu-btn').attributes('aria-expanded')).toBe('false');
    });

    it('carica e aggiorna le preferenze privacy dal repository', async () => {
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const profiles = profileSource('orbita');
        const wrapper = mount(ProfilePage, {
            props: { onProfileChanged: vi.fn() },
            global: { plugins: [pinia], provide: {
                [AUTH_FEATURE_SERVICE as symbol]: authService(),
                [AUTH_PROFILE_DATA_SOURCE as symbol]: profiles,
                [AUTH_NOTIFICATION as symbol]: vi.fn()
            } }
        });

        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        await flushPromises();
        expect(wrapper.get('#profile-name').text()).toBe('Profilo remoto');
        expect((wrapper.get('#lists-visibility').element as HTMLInputElement).checked).toBe(false);
        expect((wrapper.get('#movie-details-visibility').element as HTMLInputElement).checked).toBe(true);

        await wrapper.get('.cover-edit').trigger('click');
        const options = wrapper.findAll('#cover-gallery .cover-options button');
        expect(options).toHaveLength(26);
        expect(options[0].attributes('aria-pressed')).toBe('true');
        await options[1].trigger('click');
        expect(profiles.update).not.toHaveBeenCalled();
        await wrapper.get('.cover-actions .btn-primary').trigger('click');
        await flushPromises();
        expect(profiles.update).toHaveBeenCalledWith({ privacy_settings: { cover_id: 'poster-02' } });
        expect(wrapper.find('#cover-gallery').exists()).toBe(false);

        expect(wrapper.find('.poster-picker').exists()).toBe(false);

        await wrapper.get('#lists-visibility').setValue(true);
        await flushPromises();
        expect(profiles.update).toHaveBeenCalledWith({
            privacy_settings: { public_lists: true, show_movie_details: true }
        });
    });

    it('applica e memorizza la modalità Lite dal profilo', async () => {
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const wrapper = mount(ProfilePage, {
            props: { onProfileChanged: vi.fn() },
            global: { plugins: [pinia], provide: {
                [AUTH_FEATURE_SERVICE as symbol]: authService(),
                [AUTH_PROFILE_DATA_SOURCE as symbol]: profileSource(),
                [AUTH_NOTIFICATION as symbol]: vi.fn()
            } }
        });

        await wrapper.get('#performance-mode').setValue('lite');
        expect(localStorage.getItem('black-room-performance-mode')).toBe('lite');
        expect(document.documentElement.classList.contains('low-performance-mode')).toBe(true);
        expect(wrapper.get('.performance-mode-status').text()).toContain('Lite');

        await wrapper.get('#performance-mode').setValue('auto');
        document.documentElement.classList.remove('low-performance-mode');
    });

    it('salva il nickname sia nel profilo sia nei metadati Auth', async () => {
        const pinia = createPinia();
        useSessionStore(pinia).setSession(true, 'user-1');
        const profiles = profileSource();
        const service = authService();
        const onProfileChanged = vi.fn();
        const wrapper = mount(ProfilePage, {
            props: { onProfileChanged },
            global: { plugins: [pinia], provide: {
                [AUTH_FEATURE_SERVICE as symbol]: service,
                [AUTH_PROFILE_DATA_SOURCE as symbol]: profiles,
                [AUTH_NOTIFICATION as symbol]: vi.fn()
            } }
        });
        await (wrapper.vm as unknown as { load(): Promise<void> }).load();
        const nickname = wrapper.get('#profile-name');
        await nickname.trigger('focus');
        nickname.element.textContent = 'Nuovo nome';
        await nickname.trigger('blur');
        await flushPromises();
        expect(profiles.update).toHaveBeenCalledWith({ display_name: 'Nuovo nome' });
        expect(service.updateUserMetadata).toHaveBeenCalledWith({ display_name: 'Nuovo nome' });
        expect(onProfileChanged).toHaveBeenCalled();
    });

    it('esporta correttamente anche le righe con film annidato', () => {
        const csv = profileExportToCsv({
            watched: [{ movie_id: 42, rating: 9, review: 'Ottimo', movies_cache: { title: 'Arrival' } }],
            watchlist: []
        });
        expect(csv).toContain('"Arrival"');
        expect(csv).toContain('"Visto"');
        expect(csv).toContain('"9"');
    });
});
