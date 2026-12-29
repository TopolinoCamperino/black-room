import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const packageJson = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const workflow = readFileSync(resolve(root, '.github/workflows/ci.yml'), 'utf8');

describe('automazione e documentazione della release', () => {
    it('espone un controllo locale completo e bloccante', () => {
        expect(packageJson.scripts.check).toContain('npm run lint');
        expect(packageJson.scripts.check).toContain('npm run typecheck');
        expect(packageJson.scripts.check).toContain('npm test');
        expect(packageJson.scripts.check).toContain('npm run build:renderer');
        expect(packageJson.scripts.check).toContain('npm audit --audit-level=high');
    });

    it('verifica drift Supabase', () => {
        expect(packageJson.scripts['supabase:db:diff:check']).toBeTruthy();
        expect(packageJson.scripts['test:phase2:ci']).toContain('supabase:test:functions:ci');
    });

    it('separa qualita e Supabase nella CI', () => {
        expect(workflow).toContain('quality:');
        expect(workflow).toContain('supabase:');
        expect(workflow).toContain('supabase/functions/.env.example');
        expect(workflow).toContain('npm run supabase:db:diff:check');
    });

    it('versiona le guide operative essenziali', () => {
        for (const path of [
            'docs/guide/DEVELOPMENT.md',
            'docs/guide/RELEASE_CHECKLIST.md',
            'docs/guide/ROLLBACK.md',
            'docs/security/renderer-hardening.md'
        ]) {
            expect(existsSync(resolve(root, path)), path).toBe(true);
        }
    });
});
