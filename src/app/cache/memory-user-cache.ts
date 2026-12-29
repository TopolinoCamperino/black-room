import type {
    CacheEntry,
    CachePolicy,
    UserScopedCache
} from './cache.contract';

function entryId(namespace: string, key: string, userId: string): string {
    return `${userId}\u0000${namespace}\u0000${key}`;
}

export class MemoryUserCache implements UserScopedCache {
    private readonly entries = new Map<string, CacheEntry<unknown>>();

    async get<T>(
        namespace: string,
        key: string,
        userId: string,
        policy: CachePolicy
    ): Promise<T | null> {
        const id = entryId(namespace, key, userId);
        const entry = this.entries.get(id);
        if (!entry) return null;

        if (entry.expiresAt <= Date.now() || entry.version !== policy.version) {
            this.entries.delete(id);
            return null;
        }
        return entry.value as T;
    }

    async set<T>(entry: CacheEntry<T>): Promise<void> {
        this.entries.set(
            entryId(entry.namespace, entry.key, entry.userId),
            entry
        );
    }

    async delete(namespace: string, key: string, userId: string): Promise<void> {
        this.entries.delete(entryId(namespace, key, userId));
    }

    async clearNamespace(namespace: string, userId: string): Promise<void> {
        for (const [id, entry] of this.entries) {
            if (entry.userId === userId && entry.namespace === namespace) {
                this.entries.delete(id);
            }
        }
    }

    async clearUser(userId: string): Promise<void> {
        for (const [id, entry] of this.entries) {
            if (entry.userId === userId) this.entries.delete(id);
        }
    }

    async clearAll(): Promise<void> {
        this.entries.clear();
    }
}
