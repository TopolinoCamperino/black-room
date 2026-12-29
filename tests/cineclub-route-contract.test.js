import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const repository = readFileSync(
    resolve(process.cwd(), 'src/app/data/repositories/cineclub-repository.ts'),
    'utf8'
);

describe('confini Supabase del repository CineClub', () => {
    it('inoltra il codice invito alla Edge Function autenticata', () => {
        expect(repository).toContain("gateway.invoke<JsonObject>('cineclub-join'");
        expect(repository).not.toContain("from('cineclub_config')");
    });

    it('legge la directory membri soltanto tramite la RPC autorizzata', () => {
        expect(repository).toContain("client.rpc('get_cineclub_members', { club_id_param: clubId })");
        expect(repository).toContain("client.rpc('get_my_cineclubs')");
        expect(repository).toContain("client.rpc('create_cineclub', { name_param: trimmed })");
        expect(repository).not.toMatch(/service.role|service_role|supabaseAdmin/i);
    });
});
