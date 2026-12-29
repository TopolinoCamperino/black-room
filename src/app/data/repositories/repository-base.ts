import type {
    CachePolicy,
    UserScopedCache
} from '../../cache/cache.contract';
import type { DataGateway } from '../contracts';
import type { UserContext } from '../user-context';

export abstract class RepositoryBase {
    constructor(
        protected readonly gateway: DataGateway,
        protected readonly cache: UserScopedCache,
        protected readonly users: UserContext
    ) {}

    protected async cached<T>(
        namespace: string,
        key: string,
        policy: CachePolicy,
        load: () => Promise<T>
    ): Promise<T> {
        const userId = this.users.require();
        try {
            const cached = await this.cache.get<T>(namespace, key, userId, policy);
            if (cached !== null) return cached;
        } catch (error) {
            console.warn(`Cache ${namespace} non leggibile:`, error);
        }

        const fresh = await load();
        try {
            await this.cache.set({
                namespace,
                key,
                userId,
                value: fresh,
                expiresAt: Date.now() + policy.ttlMs,
                version: policy.version
            });
        } catch (error) {
            console.warn(`Cache ${namespace} non aggiornabile:`, error);
        }
        return fresh;
    }

    protected async invalidate(...namespaces: string[]): Promise<void> {
        const userId = this.users.current();
        if (!userId) return;
        await Promise.all(namespaces.map(async (namespace) => {
            try {
                await this.cache.clearNamespace(namespace, userId);
            } catch (error) {
                console.warn(`Cache ${namespace} non invalidabile:`, error);
            }
        }));
    }
}
