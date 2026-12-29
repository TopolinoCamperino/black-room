import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    authCallbackParameters,
    authRedirectUrl,
    webPageUrl
} from '../src/js/utils/runtime-urls.js';
import { SupabaseElectronClient } from '../src/js/utils/supabase-electron.js';

describe('URL runtime per Auth', () => {
    beforeEach(() => {
        vi.mocked(fetch).mockReset();
        localStorage.clear();
        window.history.replaceState({}, '', '/');
    });

    afterEach(() => {
        delete window.electronAPI;
    });

    it('genera callback HTTPS relative alla cartella del sito', () => {
        expect(webPageUrl('reset-password.html', 'https://black-room.pages.dev/index.html'))
            .toBe('https://black-room.pages.dev/reset-password.html');
        expect(authRedirectUrl('signup')).toMatch(/^http:\/\/localhost(?::\d+)?\/index\.html$/);
    });

    it('mantiene i deep link nella versione Electron', () => {
        window.electronAPI = {};
        expect(authRedirectUrl('signup')).toBe('watchtracker://auth/callback');
        expect(authRedirectUrl('recovery')).toBe('watchtracker://reset-password');
    });

    it('legge parametri Supabase sia dalla query sia dal frammento', () => {
        const parameters = authCallbackParameters(
            'https://black-room.pages.dev/index.html?type=signup#access_token=abc&refresh_token=def'
        );
        expect(parameters.get('type')).toBe('signup');
        expect(parameters.get('access_token')).toBe('abc');
        expect(parameters.get('refresh_token')).toBe('def');
    });

    it('invia a Supabase la callback web nella query di registrazione', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            json: async () => ({ user: { id: 'user-1' }, session: null })
        });
        const client = new SupabaseElectronClient({
            url: 'https://project.supabase.co',
            anonKey: 'public-key'
        });

        await client.signUp({ email: 'test@example.com', password: 'password' });

        const requestUrl = new URL(vi.mocked(fetch).mock.calls[0][0].toString());
        expect(requestUrl.searchParams.get('redirect_to')).toBe(authRedirectUrl('signup'));
    });

    it('blocca il nickname occupato prima di inviare la registrazione', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({ ok: true, json: async () => true });
        const client = new SupabaseElectronClient({ url: 'https://project.supabase.co', anonKey: 'public-key' });
        await expect(client.signUp({ email: 'new@example.test', password: 'password', options: {
            data: { display_name: ' Cinema ' }
        } })).rejects.toThrow('Display name already taken');
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][0]).toContain('/rpc/check_display_name_exists');
    });

    it('riconosce un nickname riservato da una registrazione concorrente', async () => {
        vi.mocked(fetch)
            .mockResolvedValueOnce({ ok: true, json: async () => false })
            .mockResolvedValueOnce({ ok: false, json: async () => ({ message: 'Database error saving new user' }) })
            .mockResolvedValueOnce({ ok: true, json: async () => true });
        const client = new SupabaseElectronClient({ url: 'https://project.supabase.co', anonKey: 'public-key' });
        const result = await client.signUp({ email: 'new@example.test', password: 'password', options: {
            data: { display_name: 'Cinema' }
        } });
        expect(result.error.message).toBe('Display name already taken');
        expect(result.user).toBeNull();
        expect(fetch).toHaveBeenCalledTimes(3);
    });

    it('converte un callback HTTPS valido in una sessione applicativa', async () => {
        const expiresAt = Math.floor(Date.now() / 1000) + 3600;
        window.history.replaceState(
            {},
            '',
            `/index.html#access_token=abc&refresh_token=def&expires_at=${expiresAt}&type=signup`
        );
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            json: async () => ({ id: 'user-1', email: 'test@example.com' })
        });
        const client = new SupabaseElectronClient({
            url: 'https://project.supabase.co',
            anonKey: 'public-key'
        });

        const result = await client.consumeAuthCallbackFromUrl();

        expect(result.error).toBeNull();
        expect(result.session.user.id).toBe('user-1');
        expect(JSON.parse(localStorage.getItem('supabase_session')).access_token).toBe('abc');
        expect(window.location.hash).toBe('');
        clearTimeout(client._refreshTimer);
    });
});
