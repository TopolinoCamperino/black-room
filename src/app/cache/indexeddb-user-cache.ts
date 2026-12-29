import type {
    CacheEntry,
    CachePolicy,
    UserScopedCache
} from './cache.contract';

interface StoredCacheEntry<T = unknown> extends CacheEntry<T> {
    id: string;
}

const DATABASE_NAME = 'black-room-user-cache';
const STORE_NAME = 'entries';
const DATABASE_VERSION = 1;

function entryId(namespace: string, key: string, userId: string): string {
    return `${userId}\u0000${namespace}\u0000${key}`;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}

export class IndexedDbUserCache implements UserScopedCache {
    private databasePromise?: Promise<IDBDatabase>;

    constructor(private readonly factory: IDBFactory = globalThis.indexedDB) {}

    async get<T>(
        namespace: string,
        key: string,
        userId: string,
        policy: CachePolicy
    ): Promise<T | null> {
        const database = await this.open();
        const transaction = database.transaction(STORE_NAME, 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const id = entryId(namespace, key, userId);
        const entry = await requestResult(
            store.get(id) as IDBRequest<StoredCacheEntry<T> | undefined>
        );

        if (!entry) {
            await transactionDone(transaction);
            return null;
        }

        if (entry.expiresAt <= Date.now() || entry.version !== policy.version) {
            store.delete(id);
            await transactionDone(transaction);
            return null;
        }

        await transactionDone(transaction);
        return entry.value;
    }

    async set<T>(entry: CacheEntry<T>): Promise<void> {
        const database = await this.open();
        const transaction = database.transaction(STORE_NAME, 'readwrite');
        transaction.objectStore(STORE_NAME).put({
            ...entry,
            id: entryId(entry.namespace, entry.key, entry.userId)
        } satisfies StoredCacheEntry<T>);
        await transactionDone(transaction);
    }

    async delete(namespace: string, key: string, userId: string): Promise<void> {
        const database = await this.open();
        const transaction = database.transaction(STORE_NAME, 'readwrite');
        transaction.objectStore(STORE_NAME).delete(entryId(namespace, key, userId));
        await transactionDone(transaction);
    }

    async clearNamespace(namespace: string, userId: string): Promise<void> {
        await this.deleteMatching(
            (entry) => entry.userId === userId && entry.namespace === namespace
        );
    }

    async clearUser(userId: string): Promise<void> {
        await this.deleteMatching((entry) => entry.userId === userId);
    }

    async clearAll(): Promise<void> {
        const database = await this.open();
        const transaction = database.transaction(STORE_NAME, 'readwrite');
        transaction.objectStore(STORE_NAME).clear();
        await transactionDone(transaction);
    }

    private async deleteMatching(
        predicate: (entry: StoredCacheEntry) => boolean
    ): Promise<void> {
        const database = await this.open();
        const transaction = database.transaction(STORE_NAME, 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const entries = await requestResult(
            store.getAll() as IDBRequest<StoredCacheEntry[]>
        );
        for (const entry of entries) {
            if (predicate(entry)) store.delete(entry.id);
        }
        await transactionDone(transaction);
    }

    private open(): Promise<IDBDatabase> {
        if (!this.databasePromise) {
            this.databasePromise = new Promise((resolve, reject) => {
                const request = this.factory.open(DATABASE_NAME, DATABASE_VERSION);
                request.onupgradeneeded = () => {
                    const database = request.result;
                    if (!database.objectStoreNames.contains(STORE_NAME)) {
                        database.createObjectStore(STORE_NAME, { keyPath: 'id' });
                    }
                };
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
                request.onblocked = () => reject(
                    new Error('Apertura cache IndexedDB bloccata')
                );
            });
        }
        return this.databasePromise;
    }
}
