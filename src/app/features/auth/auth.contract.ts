import type { InjectionKey } from 'vue';
import type { UserProfile } from '../../data/repositories/profile-repository';

export interface AuthFeatureUser {
    id: string;
    email?: string | null;
    created_at?: string | null;
    user_metadata?: Record<string, unknown>;
}

export interface AuthRegistrationResult {
    success?: boolean;
    emailConfirmationRequired?: boolean;
    data?: {
        user?: AuthFeatureUser | null;
        session?: unknown;
    };
}

export interface AuthFeatureService {
    getCurrentUser(): AuthFeatureUser | null;
    isUserAuthenticated(): boolean;
    signIn(email: string, password: string, rememberMe?: boolean): Promise<unknown>;
    signUp(
        email: string,
        password: string,
        options: { displayName: string }
    ): Promise<AuthRegistrationResult>;
    resetPasswordForEmail(email: string): Promise<unknown>;
    updatePassword(password: string, accessToken?: string | null): Promise<unknown>;
    updateEmail(email: string): Promise<AuthFeatureUser | null>;
    updateUserMetadata(changes: Record<string, unknown>): Promise<AuthFeatureUser | null>;
    deleteAccount(): Promise<unknown>;
    logout(): Promise<unknown>;
    checkAuthState(): Promise<boolean>;
    refreshAuthState(): Promise<unknown>;
    addListener(callback: AuthFeatureListener): void;
    removeListener(callback: AuthFeatureListener): void;
}

export type AuthFeatureListener = (
    event: 'login' | 'logout',
    user: AuthFeatureUser | null
) => void;

export interface AuthProfileDataSource {
    get(): Promise<UserProfile>;
    update(changes: Partial<UserProfile>): Promise<UserProfile>;
    updateAvatar(avatarData: string): Promise<unknown>;
    exportData(): Promise<unknown>;
}

export type AuthNotification = (
    message: string,
    type?: 'info' | 'success' | 'warning' | 'error'
) => void;

export interface PasswordResetPayload {
    access_token?: string;
    refresh_token?: string;
    type?: string;
}

export interface EmailConfirmationPayload {
    accessToken?: string;
    refreshToken?: string;
}

export const AUTH_FEATURE_SERVICE: InjectionKey<AuthFeatureService> = Symbol('auth-feature-service');
export const AUTH_PROFILE_DATA_SOURCE: InjectionKey<AuthProfileDataSource> = Symbol('auth-profile-data-source');
export const AUTH_NOTIFICATION: InjectionKey<AuthNotification> = Symbol('auth-notification');
