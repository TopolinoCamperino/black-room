import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = (path) => readFileSync(resolve(process.cwd(), path), 'utf8');
const sourceFiles = (directory, extensions) => readdirSync(
    resolve(process.cwd(), directory),
    { withFileTypes: true }
).flatMap((entry) => {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(path, extensions);
    return entry.isFile() && extensions.some(extension => entry.name.endsWith(extension)) ? [path] : [];
});

describe('confine del data layer', () => {
    it('espone repository distinti per i domini previsti', () => {
        const dataLayer = source('src/app/data/app-data-layer.ts');
        for (const repository of [
            'MovieRepository',
            'RatingRepository',
            'ProfileRepository',
            'FriendshipRepository',
            'CineClubRepository',
            'StatisticsRepository'
        ]) {
            expect(dataLayer).toContain(repository);
        }
    });

    it('impedisce fetch diretti nei componenti, in app.js e nella feature CineClub', () => {
        const files = [
            'src/js/app.js',
            'src/js/features/application-runtime.js',
            'src/js/features/feedback.js',
            'src/js/features/friends.js',
            'src/js/features/home.js',
            'src/js/features/movie-actions.js',
            'src/js/features/people.js',
            ...sourceFiles('src/js/components', ['.js']),
            ...sourceFiles('src/app/features/cineclub', ['.ts', '.vue'])
        ];
        for (const file of files) {
            expect(source(file), file).not.toMatch(/\bfetch\s*\(/);
        }
    });

    it('non introduce outbox o code di scrittura offline', () => {
        const files = [
            'src/app/data/app-data-layer.ts',
            'src/app/data/repositories/repository-base.ts',
            'src/app/cache/indexeddb-user-cache.ts'
        ];
        const combined = files.map(source).join('\n');
        expect(combined).not.toMatch(/outbox|offlineQueue|pendingWrites/i);
    });

    it('non dipende piu da API applicative sulla porta 3000', () => {
        const files = [
            'electron-main.js',
            'vite.config.mts',
            'src/app/config/runtime-config.ts',
            'src/app/data/app-data-layer.ts',
            'src/app/data/supabase-data-gateway.ts'
        ];
        const combined = files.map(source).join('\n');
        expect(combined).not.toMatch(/(?:localhost|127\.0\.0\.1):3000/);
        expect(combined).not.toMatch(/HttpDataGateway|apiOrigin|apiUrl/);
    });

    it('non invoca metadata protetti prima del login', () => {
        const app = source('src/js/app.js');
        expect(app).toMatch(/if \(authManager\.user\) \{\s*await this\.loadHomePage\(\)/);
    });
});
