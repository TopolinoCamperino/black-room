import { describe, expect, it, vi } from 'vitest';
import { onRequest } from '../functions/_middleware.js';

const environment = {
    BASIC_AUTH_USERNAME: 'lucas',
    BASIC_AUTH_PASSWORD: 'password-sicura'
};

const context = (authorization, env = environment) => ({
    env,
    next: vi.fn(async () => new Response('app', { status: 200 })),
    request: {
        headers: new Headers(authorization ? { Authorization: authorization } : {})
    }
});

describe('protezione Cloudflare Pages', () => {
    it('rifiuta richieste senza credenziali', async () => {
        const result = await onRequest(context());

        expect(result.status).toBe(401);
        expect(result.headers.get('WWW-Authenticate')).toContain('Basic');
    });

    it('inoltra solo credenziali corrette', async () => {
        const credentials = btoa('lucas:password-sicura');
        const requestContext = context(`Basic ${credentials}`);

        const result = await onRequest(requestContext);

        expect(result.status).toBe(200);
        expect(requestContext.next).toHaveBeenCalledOnce();
    });

    it('rifiuta una password errata', async () => {
        const credentials = btoa('lucas:password-errata');
        const result = await onRequest(context(`Basic ${credentials}`));

        expect(result.status).toBe(401);
    });

    it('resta chiuso se le variabili non sono configurate', async () => {
        const result = await onRequest(context(undefined, {}));

        expect(result.status).toBe(503);
    });
});
