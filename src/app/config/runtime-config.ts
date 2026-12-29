export interface SupabasePublicConfig {
    url: string;
    anonKey: string;
}

export interface AppEnvironment {
    development: boolean;
}

declare const __SUPABASE_URL__: string;
declare const __SUPABASE_ANON_KEY__: string;

export const appEnvironment: Readonly<AppEnvironment> = Object.freeze({
    development: import.meta.env.DEV
});

function isSupabasePublicConfig(value: unknown): value is SupabasePublicConfig {
    if (!value || typeof value !== 'object') return false;
    const candidate = value as Partial<SupabasePublicConfig>;
    return (
        typeof candidate.url === 'string' &&
        /^https?:\/\//.test(candidate.url) &&
        typeof candidate.anonKey === 'string' &&
        candidate.anonKey.length > 0
    );
}

export async function loadSupabaseConfig(): Promise<SupabasePublicConfig> {
    if (isSupabasePublicConfig(window.supabaseConfig)) {
        return window.supabaseConfig;
    }

    const electronConfig = await window.electronAPI?.getSupabaseConfig?.();
    const config: unknown = isSupabasePublicConfig(electronConfig)
        ? electronConfig
        : { url: __SUPABASE_URL__, anonKey: __SUPABASE_ANON_KEY__ };
    if (!isSupabasePublicConfig(config)) {
        throw new Error(
            'Configurazione pubblica Supabase non disponibile. Imposta SUPABASE_URL e SUPABASE_ANON_KEY.'
        );
    }

    window.supabaseConfig = config;
    window.dispatchEvent(new CustomEvent('supabase-config-ready'));
    return config;
}
