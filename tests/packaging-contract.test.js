// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const packageJson = JSON.parse(
    readFileSync(resolve(import.meta.dirname, '..', 'package.json'), 'utf8')
);
const packagedFiles = packageJson.build.files;

describe('contratto di packaging', () => {
    it('non include file env o la cartella dati locale', () => {
        expect(packagedFiles).not.toContain('.env');
        expect(packagedFiles.some((entry) => entry.startsWith('data/'))).toBe(false);
    });

    it('include il renderer compilato e non i sorgenti frontend completi', () => {
        expect(packagedFiles).toContain('renderer-dist/**/*');
        expect(packagedFiles).not.toContain('src/**/*');
    });

    it('non include piu il server Express nel pacchetto', () => {
        expect(packagedFiles.some((entry) => entry.includes('server/'))).toBe(false);
        for (const dependency of [
            'express',
            'cors',
            'body-parser',
            'better-sqlite3',
            'axios'
        ]) {
            expect(packageJson.dependencies[dependency]).toBeUndefined();
        }
        expect(packageJson.devDependencies['wait-on']).toBeUndefined();
        expect(packageJson.scripts.server).toBeUndefined();
    });
});
