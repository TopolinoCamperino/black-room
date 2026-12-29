import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { IndexedDbUserCache } from '../src/app/cache/indexeddb-user-cache';

const policy = { ttlMs: 30_000, scope: 'user' as const, version: 1 };

describe('cache IndexedDB separata per utente', () => {
    it('non condivide valori tra utenti e cancella un solo ambito utente', async () => {
        const cache = new IndexedDbUserCache(new IDBFactory());

        await cache.set({
            namespace: 'movies',
            key: 'watchlist',
            userId: 'user-a',
            value: ['A'],
            expiresAt: Date.now() + policy.ttlMs,
            version: policy.version
        });
        await cache.set({
            namespace: 'movies',
            key: 'watchlist',
            userId: 'user-b',
            value: ['B'],
            expiresAt: Date.now() + policy.ttlMs,
            version: policy.version
        });

        await expect(cache.get('movies', 'watchlist', 'user-a', policy))
            .resolves.toEqual(['A']);
        await expect(cache.get('movies', 'watchlist', 'user-b', policy))
            .resolves.toEqual(['B']);

        await cache.clearUser('user-a');
        await expect(cache.get('movies', 'watchlist', 'user-a', policy))
            .resolves.toBeNull();
        await expect(cache.get('movies', 'watchlist', 'user-b', policy))
            .resolves.toEqual(['B']);
    });

    it('scarta valori scaduti o creati con una versione diversa', async () => {
        const cache = new IndexedDbUserCache(new IDBFactory());
        await cache.set({
            namespace: 'profile',
            key: 'current',
            userId: 'user-a',
            value: { name: 'Expired' },
            expiresAt: Date.now() - 1,
            version: 1
        });
        await expect(cache.get('profile', 'current', 'user-a', policy))
            .resolves.toBeNull();

        await cache.set({
            namespace: 'profile',
            key: 'current',
            userId: 'user-a',
            value: { name: 'Old schema' },
            expiresAt: Date.now() + policy.ttlMs,
            version: 1
        });
        await expect(cache.get('profile', 'current', 'user-a', {
            ...policy,
            version: 2
        })).resolves.toBeNull();
    });
});
