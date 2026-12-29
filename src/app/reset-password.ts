import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { loadSupabaseConfig } from './config/runtime-config';

function element<T extends HTMLElement>(id: string): T {
    const value = document.getElementById(id);
    if (!value) throw new Error(`Elemento reset password mancante: ${id}`);
    return value as T;
}

const loading = element<HTMLDivElement>('loadingMessage');
const errorBox = element<HTMLDivElement>('errorMessage');
const successBox = element<HTMLDivElement>('successMessage');
const form = element<HTMLFormElement>('resetPasswordForm');
const completed = element<HTMLDivElement>('completedMessage');
const submit = element<HTMLButtonElement>('submitBtn');
const password = element<HTMLInputElement>('newPassword');
const confirmation = element<HTMLInputElement>('confirmPassword');

function messageFrom(cause: unknown, fallback: string): string {
    return cause instanceof Error && cause.message ? cause.message : fallback;
}

function showError(message: string): void {
    errorBox.textContent = message;
    errorBox.style.display = 'block';
    successBox.style.display = 'none';
}

function hideMessages(): void {
    errorBox.style.display = 'none';
    successBox.style.display = 'none';
}

function recoveryParameters(): URLSearchParams {
    const parameters = new URLSearchParams(window.location.search);
    for (const [key, value] of new URLSearchParams(window.location.hash.slice(1))) {
        parameters.set(key, value);
    }
    return parameters;
}

async function establishRecoverySession(client: SupabaseClient): Promise<void> {
    const parameters = recoveryParameters();
    const accessToken = parameters.get('access_token');
    const refreshToken = parameters.get('refresh_token');
    if (accessToken && refreshToken) {
        const { error } = await client.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken
        });
        if (error) throw error;
        return;
    }

    const tokenHash = parameters.get('token_hash') || parameters.get('token');
    if (tokenHash && parameters.get('type') === 'recovery') {
        const { error } = await client.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
        if (error) throw error;
        return;
    }
    throw new Error('Token mancante o incompleto. Richiedi un nuovo link di reset.');
}

async function initialize(): Promise<SupabaseClient | null> {
    try {
        const config = await loadSupabaseConfig();
        const client = createClient(config.url, config.anonKey, {
            auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
        });
        await establishRecoverySession(client);
        loading.style.display = 'none';
        form.style.display = 'block';
        return client;
    } catch (cause) {
        loading.style.display = 'none';
        showError(messageFrom(cause, 'Link non valido o scaduto. Richiedi un nuovo reset.'));
        return null;
    }
}

const clientPromise = initialize();

form.addEventListener('submit', async event => {
    event.preventDefault();
    hideMessages();
    if (password.value !== confirmation.value) {
        showError('Le password non coincidono');
        return;
    }
    if (password.value.length < 8) {
        showError('La password deve contenere almeno 8 caratteri');
        return;
    }

    submit.disabled = true;
    submit.textContent = 'Aggiornamento...';
    try {
        const client = await clientPromise;
        if (!client) throw new Error('Sessione di recupero non disponibile');
        const { error } = await client.auth.updateUser({ password: password.value });
        if (error) throw error;
        form.style.display = 'none';
        completed.style.display = 'block';
        await client.auth.signOut();
    } catch (cause) {
        console.error('Aggiornamento password non riuscito:', cause);
        showError(messageFrom(cause, 'Errore durante l\'aggiornamento della password'));
    } finally {
        submit.disabled = false;
        submit.textContent = 'Aggiorna Password';
    }
});

element<HTMLAnchorElement>('back-to-app').addEventListener('click', event => {
    event.preventDefault();
    window.location.assign('./index.html');
});
