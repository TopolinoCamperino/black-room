<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import authLogoUrl from '../../../assets/brand/black-room-logo.png';
import { legacyI18n, translate } from '../movies/movie-format';
import {
    AUTH_FEATURE_SERVICE,
    AUTH_NOTIFICATION,
    type EmailConfirmationPayload,
    type PasswordResetPayload
} from './auth.contract';
import { authErrorMessage, isNicknameTakenError, isValidEmail } from './auth-validation';
import EmailConfirmationDialog from './EmailConfirmationDialog.vue';

type AuthGateForm = 'login' | 'register' | 'reset' | 'new-password';

const auth = inject(AUTH_FEATURE_SERVICE);
const notify = inject(AUTH_NOTIFICATION, (message: string) => console.log(message));
if (!auth) throw new Error('Auth feature service not provided');

const currentForm = ref<AuthGateForm>('login');
const loading = ref(false);
const rememberMe = ref(localStorage.getItem('movietracker_remember_me') !== 'false');
const confirmationEmail = ref<string | null>(null);
const resetTokens = ref<PasswordResetPayload | null>(null);
const languageVersion = ref(0);
const fields = reactive({
    loginEmail: '',
    loginPassword: '',
    registerName: '',
    registerEmail: '',
    registerPassword: '',
    registerConfirm: '',
    resetEmail: '',
    newPassword: '',
    confirmNewPassword: ''
});
const errors = reactive<Record<string, string>>({});

function t(key: string, fallback: string): string {
    void languageVersion.value;
    return translate(key, fallback);
}

function clearErrors(): void {
    Object.keys(errors).forEach(key => delete errors[key]);
}

function switchToForm(form: AuthGateForm): void {
    currentForm.value = form;
    clearErrors();
}

function show(form: AuthGateForm = 'login'): void {
    switchToForm(form);
}

async function submitLogin(): Promise<void> {
    clearErrors();
    const email = fields.loginEmail.trim();
    if (!isValidEmail(email)) errors.loginEmail = t('auth.errors.invalidEmail', 'Email non valida');
    if (!fields.loginPassword) errors.loginPassword = t('auth.errors.passwordRequired', 'Password obbligatoria');
    if (Object.keys(errors).length > 0) return;

    loading.value = true;
    try {
        localStorage.setItem('movietracker_remember_me', String(rememberMe.value));
        await auth.signIn(email, fields.loginPassword, rememberMe.value);
    } catch (error) {
        errors.loginPassword = authErrorMessage(error, 'Accesso non riuscito');
    } finally {
        loading.value = false;
    }
}

async function submitRegistration(): Promise<void> {
    clearErrors();
    const name = fields.registerName.trim();
    const email = fields.registerEmail.trim();
    if (!name) errors.registerName = t('auth.errors.displayNameRequired', 'Nome utente obbligatorio');
    if (!isValidEmail(email)) errors.registerEmail = t('auth.errors.invalidEmail', 'Email non valida');
    if (fields.registerPassword.length < 6) {
        errors.registerPassword = t('auth.errors.passwordTooShort', 'La password deve contenere almeno 6 caratteri');
    }
    if (fields.registerPassword !== fields.registerConfirm) {
        errors.registerConfirm = t('auth.errors.passwordsNotMatch', 'Le password non corrispondono');
    }
    if (Object.keys(errors).length > 0) return;

    loading.value = true;
    try {
        await auth.signUp(email, fields.registerPassword, { displayName: name });
        confirmationEmail.value = email;
        switchToForm('login');
    } catch (error) {
        errors[isNicknameTakenError(error) ? 'registerName' : 'registerEmail'] = authErrorMessage(error, 'Registrazione non riuscita');
    } finally {
        loading.value = false;
    }
}

async function submitResetRequest(): Promise<void> {
    clearErrors();
    const email = fields.resetEmail.trim();
    if (!isValidEmail(email)) {
        errors.resetEmail = t('auth.errors.invalidEmail', 'Email non valida');
        return;
    }
    loading.value = true;
    try {
        await auth.resetPasswordForEmail(email);
        notify('Se l’email esiste, riceverai un link per reimpostare la password.', 'success');
        switchToForm('login');
    } catch (error) {
        errors.resetEmail = authErrorMessage(error, 'Invio non riuscito');
    } finally {
        loading.value = false;
    }
}

async function submitNewPassword(): Promise<void> {
    clearErrors();
    if (fields.newPassword.length < 6) {
        errors.newPassword = 'La password deve contenere almeno 6 caratteri';
    }
    if (fields.newPassword !== fields.confirmNewPassword) {
        errors.confirmNewPassword = 'Le password non corrispondono';
    }
    if (Object.keys(errors).length > 0) return;
    if (!resetTokens.value?.access_token) {
        errors.newPassword = 'Token di reset non disponibile';
        return;
    }

    loading.value = true;
    try {
        await auth.updatePassword(fields.newPassword, resetTokens.value.access_token);
        resetTokens.value = null;
        fields.newPassword = '';
        fields.confirmNewPassword = '';
        notify('Password aggiornata con successo', 'success');
        switchToForm('login');
    } catch (error) {
        errors.newPassword = authErrorMessage(error, 'Aggiornamento non riuscito');
    } finally {
        loading.value = false;
    }
}

function handleResetPassword(payload: PasswordResetPayload): void {
    if (!payload.access_token || payload.type !== 'recovery') {
        notify('Link di reset password non valido', 'error');
        return;
    }
    resetTokens.value = payload;
    switchToForm('new-password');
}

async function handleEmailConfirmation(payload: EmailConfirmationPayload): Promise<void> {
    try {
        if (payload.accessToken) {
            localStorage.setItem('supabase_access_token', payload.accessToken);
            if (payload.refreshToken) localStorage.setItem('supabase_refresh_token', payload.refreshToken);
            await auth.refreshAuthState();
        } else {
            await auth.checkAuthState();
        }
        notify('Email confermata con successo', 'success');
        switchToForm('login');
    } catch (error) {
        console.error('Email confirmation failed:', error);
        notify('Email confermata: ora puoi effettuare l’accesso', 'success');
        switchToForm('login');
    }
}

function inspectLocationForReset(): void {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const search = new URLSearchParams(window.location.search);
    const accessToken = hash.get('access_token') ?? search.get('access_token');
    const refreshToken = hash.get('refresh_token') ?? search.get('refresh_token') ?? undefined;
    const type = hash.get('type') ?? search.get('type') ?? undefined;
    if (!accessToken || type !== 'recovery') return;
    handleResetPassword({ access_token: accessToken, refresh_token: refreshToken, type });
    window.history.replaceState({}, document.title, window.location.pathname);
}

function reset(): void {
    currentForm.value = 'login';
    resetTokens.value = null;
    confirmationEmail.value = null;
    Object.assign(fields, {
        loginEmail: '', loginPassword: '', registerName: '', registerEmail: '',
        registerPassword: '', registerConfirm: '', resetEmail: '', newPassword: '',
        confirmNewPassword: ''
    });
    clearErrors();
}

function onLanguageChange(): void {
    languageVersion.value += 1;
}

onMounted(() => {
    legacyI18n()?.addListener?.(onLanguageChange);
    inspectLocationForReset();
});
onBeforeUnmount(() => legacyI18n()?.removeListener?.(onLanguageChange));

defineExpose({ show, reset, handleResetPassword, handleEmailConfirmation });
</script>

<template>
    <div class="auth-gate-background">
        <div v-for="poster in 5" :key="poster" class="auth-float-poster" :class="`p${poster}`"></div>
    </div>
    <div class="auth-gate-content">
        <div class="auth-gate-header">
            <div class="logo brand-lockup">
                <img class="brand-logo brand-logo--auth" :src="authLogoUrl" alt="Black Room">
            </div>
        </div>

        <div v-if="currentForm !== 'new-password'" class="auth-gate-tabs">
            <button type="button" class="auth-tab" :class="{ active: currentForm === 'login' || currentForm === 'reset' }" data-tab="login" @click="switchToForm('login')">
                <i class="fas fa-sign-in-alt"></i><span>{{ t('auth.login', 'Accedi') }}</span>
            </button>
            <button type="button" class="auth-tab" :class="{ active: currentForm === 'register' }" data-tab="register" @click="switchToForm('register')">
                <i class="fas fa-user-plus"></i><span>{{ t('auth.register', 'Registrati') }}</span>
            </button>
        </div>

        <div id="auth-login-form" class="auth-gate-form" :class="{ active: currentForm === 'login' }">
            <form id="auth-login" class="auth-form" @submit.prevent="submitLogin">
                <div class="form-group">
                    <label for="auth-email">{{ t('auth.email', 'Email') }}</label>
                    <input id="auth-email" v-model="fields.loginEmail" type="email" class="form-input" required>
                    <span id="auth-email-error" class="form-error">{{ errors.loginEmail }}</span>
                </div>
                <div class="form-group">
                    <label for="auth-password">{{ t('auth.password', 'Password') }}</label>
                    <input id="auth-password" v-model="fields.loginPassword" type="password" class="form-input" required>
                    <span id="auth-password-error" class="form-error">{{ errors.loginPassword }}</span>
                </div>
                <div class="form-group">
                    <label class="remember-me-label">
                        <input id="remember-me" v-model="rememberMe" type="checkbox" class="remember-checkbox">
                        <span class="remember-checkmark"></span><span>{{ t('auth.rememberMe', 'Ricordami') }}</span>
                    </label>
                </div>
                <button id="auth-login-submit" type="submit" class="btn-primary auth-submit-btn" :disabled="loading">
                    <i :class="loading ? 'fas fa-spinner fa-spin' : 'fas fa-sign-in-alt'"></i>
                    <span>{{ loading ? t('common.loading', 'Caricamento...') : t('auth.login', 'Accedi') }}</span>
                </button>
                <div class="auth-links"><a id="auth-forgot-password" href="#" @click.prevent="switchToForm('reset')">{{ t('auth.forgotPassword', 'Password dimenticata?') }}</a></div>
            </form>
        </div>

        <div id="auth-register-form" class="auth-gate-form" :class="{ active: currentForm === 'register' }">
            <form id="auth-register" class="auth-form" @submit.prevent="submitRegistration">
                <div class="form-group"><label for="auth-reg-name">{{ t('auth.displayName', 'Nome Utente') }}</label><input id="auth-reg-name" v-model="fields.registerName" class="form-input" required><span id="auth-reg-name-error" class="form-error">{{ errors.registerName }}</span></div>
                <div class="form-group"><label for="auth-reg-email">{{ t('auth.email', 'Email') }}</label><input id="auth-reg-email" v-model="fields.registerEmail" type="email" class="form-input" required><span id="auth-reg-email-error" class="form-error">{{ errors.registerEmail }}</span></div>
                <div class="form-group"><label for="auth-reg-password">{{ t('auth.password', 'Password') }}</label><input id="auth-reg-password" v-model="fields.registerPassword" type="password" class="form-input" required><span id="auth-reg-password-error" class="form-error">{{ errors.registerPassword }}</span></div>
                <div class="form-group"><label for="auth-reg-confirm">{{ t('auth.confirmPassword', 'Conferma Password') }}</label><input id="auth-reg-confirm" v-model="fields.registerConfirm" type="password" class="form-input" required><span id="auth-reg-confirm-error" class="form-error">{{ errors.registerConfirm }}</span></div>
                <button id="auth-register-submit" type="submit" class="btn-primary auth-submit-btn" :disabled="loading"><i :class="loading ? 'fas fa-spinner fa-spin' : 'fas fa-user-plus'"></i><span>{{ loading ? t('common.loading', 'Caricamento...') : t('auth.register', 'Registrati') }}</span></button>
            </form>
        </div>

        <div id="auth-reset-form" class="auth-gate-form" :class="{ active: currentForm === 'reset' }">
            <form id="auth-reset" class="auth-form" @submit.prevent="submitResetRequest">
                <div class="form-group"><label for="auth-reset-email">{{ t('auth.email', 'Email') }}</label><input id="auth-reset-email" v-model="fields.resetEmail" type="email" class="form-input" required><span id="auth-reset-email-error" class="form-error">{{ errors.resetEmail }}</span></div>
                <button id="auth-reset-submit" type="submit" class="btn-primary auth-submit-btn" :disabled="loading"><i :class="loading ? 'fas fa-spinner fa-spin' : 'fas fa-paper-plane'"></i><span>{{ loading ? t('common.loading', 'Caricamento...') : t('auth.sendResetEmail', 'Invia Email di Reset') }}</span></button>
                <div class="auth-links"><a id="auth-back-to-login" href="#" @click.prevent="switchToForm('login')">{{ t('auth.backToLogin', 'Torna al Login') }}</a></div>
            </form>
        </div>

        <form id="auth-new-password-form" class="auth-gate-form" :class="{ active: currentForm === 'new-password' }" @submit.prevent="submitNewPassword">
            <div class="form-group"><label for="new-password">Nuova Password</label><input id="new-password" v-model="fields.newPassword" type="password" class="form-input" minlength="6" required><span id="new-password-error" class="form-error">{{ errors.newPassword }}</span></div>
            <div class="form-group"><label for="confirm-new-password">Conferma Nuova Password</label><input id="confirm-new-password" v-model="fields.confirmNewPassword" type="password" class="form-input" minlength="6" required><span id="confirm-new-password-error" class="form-error">{{ errors.confirmNewPassword }}</span></div>
            <button id="auth-new-password-submit" type="submit" class="btn-primary auth-submit-btn" :disabled="loading"><i class="fas fa-key"></i> Aggiorna Password</button>
            <div class="auth-links"><a id="auth-cancel-reset" href="#" @click.prevent="switchToForm('login')">Torna al Login</a></div>
        </form>
    </div>

    <EmailConfirmationDialog v-if="confirmationEmail" :email="confirmationEmail" @close="confirmationEmail = null" />
</template>
