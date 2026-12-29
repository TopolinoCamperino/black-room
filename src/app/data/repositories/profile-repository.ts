import type { Json } from '../../../types/database.generated';
import { CACHE_POLICIES } from '../cache-policies';
import type { UserProfileRow as DatabaseProfile } from '../contracts';
import { RepositoryBase } from './repository-base';

export interface UserProfile extends Record<string, unknown> {
    display_name?: string | null;
    email?: string | null;
    avatar_url?: string | null;
    avatar_data?: string | null;
    avatar_type?: string | null;
    created_at?: string | null;
    privacy_settings?: Json;
}

const DEFAULT_PRIVACY = {
    public_lists: true,
    show_movie_details: true
};

export class ProfileRepository extends RepositoryBase {
    async get(): Promise<UserProfile> {
        return this.cached('profile', 'current', CACHE_POLICIES.profile, async () => {
            const userId = this.users.require();
            const profile = await this.gateway.execute<DatabaseProfile | null>(client => client
                .from('user_profiles')
                .select('*')
                .eq('user_id', userId)
                .maybeSingle());
            return profile ?? {
                display_name: null,
                email: null,
                avatar_data: null,
                avatar_type: null,
                privacy_settings: DEFAULT_PRIVACY
            };
        });
    }

    async update(changes: Partial<UserProfile>): Promise<UserProfile> {
        const userId = this.users.require();
        const allowed = {
            display_name: changes.display_name,
            avatar_url: changes.avatar_url,
            avatar_data: changes.avatar_data as string | null | undefined,
            avatar_type: changes.avatar_type as string | null | undefined,
            privacy_settings: changes.privacy_settings as Json | undefined
        };
        const payload = Object.fromEntries(
            Object.entries(allowed).filter(([, value]) => value !== undefined)
        );
        // Cover and privacy controls edit different keys of the same JSON object.
        // Compare the previous value before writing so another device's change survives.
        const settings = changes.privacy_settings;
        if (settings && typeof settings === 'object' && !Array.isArray(settings)) {
            for (let attempt = 0; attempt < 3; attempt += 1) {
                const previous = await this.gateway.execute<Pick<DatabaseProfile, 'privacy_settings'> | null>(client => client.from('user_profiles')
                    .select('privacy_settings').eq('user_id', userId).maybeSingle());
                const before = previous?.privacy_settings;
                const merged = { ...(before && typeof before === 'object' && !Array.isArray(before) ? before : {}), ...settings };
                const values = { ...payload, privacy_settings: merged };
                const updated = await this.gateway.execute<DatabaseProfile | null>(client => {
                    if (!previous) return client.from('user_profiles')
                        .upsert({ ...values, user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true })
                        .select('*').maybeSingle();
                    const write = client.from('user_profiles').update(values).eq('user_id', userId);
                    return (before == null ? write.is('privacy_settings', null)
                        : write.filter('privacy_settings', 'eq', JSON.stringify(before))).select('*').maybeSingle();
                });
                if (updated) {
                    await this.invalidate('profile');
                    return updated;
                }
            }
            throw new Error('Profile settings changed concurrently');
        }
        const profile = await this.gateway.execute<DatabaseProfile>(client => client
            .from('user_profiles')
            .upsert({ user_id: userId, ...payload }, { onConflict: 'user_id' })
            .select('*')
            .single());
        await this.invalidate('profile');
        return profile;
    }

    async updateAvatar(avatarData: string): Promise<unknown> {
        const profile = await this.update({
            avatar_data: avatarData,
            avatar_type: 'base64'
        });
        return { success: true, profile };
    }

    async exportData(): Promise<unknown> {
        const userId = this.users.require();
        const [profile, watched, watchlist, favorites] = await Promise.all([
            this.get(),
            this.gateway.execute(client => client
                .from('user_movies')
                .select('*, movies_cache(*)')
                .eq('user_id', userId)
                .eq('status', 'watched')),
            this.gateway.execute(client => client
                .from('user_movies')
                .select('*, movies_cache(*)')
                .eq('user_id', userId)
                .eq('status', 'watchlist')),
            this.gateway.execute(client => client
                .from('user_movies')
                .select('*, movies_cache(*)')
                .eq('user_id', userId)
                .eq('status', 'favorite'))
        ]);
        return {
            user: {
                id: userId,
                email: profile.email ?? null,
                display_name: profile.display_name ?? null,
                created_at: profile.created_at ?? null
            },
            watched,
            watchlist,
            favorites,
            export_date: new Date().toISOString()
        };
    }

    async deleteAccountData(): Promise<unknown> {
        const result = await this.gateway.invoke('delete-account', { method: 'DELETE' });
        await this.invalidate('profile', 'movies', 'ratings', 'friendships', 'statistics');
        return result;
    }
}
