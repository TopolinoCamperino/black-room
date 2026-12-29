import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const gatewaySource = readFileSync(
    resolve(process.cwd(), 'src/app/data/supabase-data-gateway.ts'),
    'utf8'
);

describe('contratto JWT del renderer Supabase-first', () => {
    it('invia il JWT utente senza modificare il Bearer token', () => {
        expect(gatewaySource).toContain('Authorization: `Bearer ${accessToken ?? config.anonKey}`');
        expect(gatewaySource).toContain('accessToken: async () => this.auth?.getAccessToken() ?? null');
        expect(gatewaySource).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
    });

    it('effettua al massimo un refresh centralizzato dopo un 401', () => {
        expect(gatewaySource).toContain('this.withRefreshRetry');
        expect(gatewaySource).toContain('error.status !== 401');
        expect(gatewaySource).toContain('await this.auth.refreshAuthState()');
    });
});
