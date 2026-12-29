import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/app/data/api-error';
import { SupabaseDataGateway } from '../src/app/data/supabase-data-gateway';

function jsonResponse(payload: unknown, status = 200): Response {
    return new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json' }
    });
}

const publicConfig = {
    url: 'https://project.example.test',
    anonKey: 'public-anon-key'
};

describe('gateway Supabase autenticato', () => {
    it('invoca le Edge Function con chiave pubblica e JWT utente', async () => {
        const fetcher = vi.fn().mockResolvedValue(jsonResponse({ success: true }));
        const gateway = new SupabaseDataGateway({
            auth: { getAccessToken: vi.fn().mockResolvedValue('session-token') },
            configLoader: vi.fn().mockResolvedValue(publicConfig),
            fetcher
        });

        await expect(gateway.invoke('movie-metadata', {
            body: { provider: 'tmdb', path: 'movie/42', params: {} }
        })).resolves.toEqual({ success: true });

        const [url, options] = fetcher.mock.calls[0];
        expect(url).toBe('https://project.example.test/functions/v1/movie-metadata');
        expect(options.method).toBe('POST');
        expect(options.headers.get('apikey')).toBe('public-anon-key');
        expect(options.headers.get('Authorization')).toBe('Bearer session-token');
    });

    it('propaga un rifiuto remoto senza creare una scrittura locale', async () => {
        const fetcher = vi.fn().mockResolvedValue(
            jsonResponse({ error: 'Scrittura rifiutata' }, 403)
        );
        const gateway = new SupabaseDataGateway({
            configLoader: vi.fn().mockResolvedValue(publicConfig),
            fetcher
        });

        const error = await gateway.invoke('movie-cache', {
            body: { movieId: 42 }
        }).catch((caught) => caught);

        expect(error).toBeInstanceOf(ApiError);
        expect(error.status).toBe(403);
        expect(error.message).toBe('Scrittura rifiutata');
        expect(fetcher).toHaveBeenCalledOnce();
    });

    it('ritenta una sola volta dopo il refresh di un JWT scaduto', async () => {
        const refreshAuthState = vi.fn().mockResolvedValue(undefined);
        const fetcher = vi.fn()
            .mockResolvedValueOnce(jsonResponse({ error: 'JWT expired' }, 401))
            .mockResolvedValueOnce(jsonResponse({ ok: true }));
        const gateway = new SupabaseDataGateway({
            auth: {
                getAccessToken: vi.fn().mockResolvedValue('session-token'),
                refreshAuthState
            },
            configLoader: vi.fn().mockResolvedValue(publicConfig),
            fetcher
        });

        await expect(gateway.invoke('movie-cache', { body: { movieId: 42 } }))
            .resolves.toEqual({ ok: true });
        expect(refreshAuthState).toHaveBeenCalledOnce();
        expect(fetcher).toHaveBeenCalledTimes(2);
    });
});
