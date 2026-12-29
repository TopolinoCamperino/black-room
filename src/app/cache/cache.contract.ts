export interface CachePolicy {
    ttlMs: number;
    scope: 'user';
    version: number;
}

export interface CacheEntry<T> {
    value: T;
    userId: string;
    namespace: string;
    key: string;
    expiresAt: number;
    version: number;
}

export interface UserScopedCache {
    get<T>(
        namespace: string,
        key: string,
        userId: string,
        policy: CachePolicy
    ): Promise<T | null>;
    set<T>(entry: CacheEntry<T>): Promise<void>;
    delete(namespace: string, key: string, userId: string): Promise<void>;
    clearNamespace(namespace: string, userId: string): Promise<void>;
    clearUser(userId: string): Promise<void>;
    clearAll(): Promise<void>;
}
