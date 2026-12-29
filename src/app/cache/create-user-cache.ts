import type { UserScopedCache } from './cache.contract';
import { IndexedDbUserCache } from './indexeddb-user-cache';
import { MemoryUserCache } from './memory-user-cache';

export function createUserCache(
    factory: IDBFactory | undefined = globalThis.indexedDB
): UserScopedCache {
    return factory ? new IndexedDbUserCache(factory) : new MemoryUserCache();
}
