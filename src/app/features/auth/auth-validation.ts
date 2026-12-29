import { ApiError } from '../../data/api-error';
import { translate } from '../movies/movie-format';

export function isValidEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function authErrorMessage(error: unknown, fallback: string): string {
    const message = error instanceof Error ? error.message : String(error ?? '');
    if (/invalid login credentials|email not confirmed/i.test(message)) {
        return translate('auth.errors.credentials', 'Email o password non corretti');
    }
    if (/user already registered/i.test(message)) return translate('auth.errors.emailRegistered', 'Email già registrata');
    if (/invalid email/i.test(message)) return translate('auth.errors.invalidEmail', 'Email non valida');
    if (isNicknameTakenError(error)) return translate('auth.errors.displayNameTaken', 'Questo nickname è già in uso');
    if (/rate limit|over_email_send_rate_limit/i.test(message)) {
        return translate('auth.errors.rateLimit', 'Troppe richieste. Attendi un minuto e riprova');
    }
    return message ? `${fallback}: ${message}` : fallback;
}
export function isNicknameTakenError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : '';
    if (/display name already taken/i.test(message)) return true;
    const payload = error instanceof ApiError ? error.payload : null;
    return !!payload && typeof payload === 'object' && 'code' in payload && payload.code === '23505'
        && message.includes('user_profiles_display_name_normalized_key');
}
