export interface AuthUser {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
}

export interface AuthSession {
    access_token: string;
    refresh_token?: string;
    expires_at?: number;
    user: AuthUser;
}

export type AuthStateEvent = 'SIGNED_IN' | 'SIGNED_OUT' | 'TOKEN_REFRESHED';

export function isAuthSession(value: unknown): value is AuthSession {
    if (!value || typeof value !== 'object') return false;
    const candidate = value as Partial<AuthSession>;
    return (
        typeof candidate.access_token === 'string' &&
        typeof candidate.user?.id === 'string'
    );
}
