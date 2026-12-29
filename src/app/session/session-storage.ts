export const SESSION_STORAGE_KEYS = Object.freeze({
    language: 'movietracker_language',
    rememberMe: 'movietracker_remember_me',
    supabaseSession: 'supabase_session'
} as const);

export type SessionStorageKey =
    typeof SESSION_STORAGE_KEYS[keyof typeof SESSION_STORAGE_KEYS];
