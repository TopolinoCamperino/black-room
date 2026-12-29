import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = (path) => readFileSync(resolve(process.cwd(), path), 'utf8');
const packageJson = JSON.parse(source('package.json'));
const electronMain = source('electron-main.js');
const migration = source('supabase/migrations/20260731190000_renderer_direct_data_contracts.sql');
const metadataFunction = source('supabase/functions/movie-metadata/index.ts');

describe('contratto fase 5 senza adapter locale', () => {
    it('rimuove server, database locale e dipendenze HTTP legacy', () => {
        expect(existsSync(resolve(process.cwd(), 'server'))).toBe(false);
        for (const dependency of [
            'express', 'cors', 'body-parser', 'better-sqlite3', 'axios', 'wait-on'
        ]) {
            expect(packageJson.dependencies?.[dependency]).toBeUndefined();
            expect(packageJson.devDependencies?.[dependency]).toBeUndefined();
        }
    });

    it('carica Vite o il renderer compilato senza avviare localhost', () => {
        expect(electronMain).not.toContain('startServer');
        expect(electronMain).not.toContain('serverPort');
        expect(electronMain).toContain("path.join(this.rendererRoot(), 'index.html')");
    });

    it('vincola le mutazioni alle RPC che derivano auth.uid()', () => {
        for (const name of ['set_movie_status', 'remove_movie_status', 'save_movie_rating', 'get_user_stats']) {
            expect(migration).toContain(`FUNCTION public.${name}`);
        }
        expect(migration).toContain('auth.uid()');
        expect(migration).toContain('TO authenticated');
    });

    it('protegge le chiavi metadata con autenticazione e allowlist', () => {
        expect(metadataFunction).toContain('userClient.auth.getUser()');
        expect(metadataFunction).toContain('tmdbPaths');
        expect(metadataFunction).toContain('tmdbParams');
        expect(metadataFunction).not.toMatch(/api\.themoviedb\.org\/3\/\$\{payload\.path/);
    });
});
