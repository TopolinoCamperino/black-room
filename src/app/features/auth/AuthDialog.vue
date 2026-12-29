<script setup lang="ts">
import { inject, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { activateModalAccessibility, deactivateModalAccessibility } from '../../../js/utils/modal-accessibility.js';
import { translate } from '../movies/movie-format';
import { AUTH_FEATURE_SERVICE, AUTH_NOTIFICATION } from './auth.contract';
import { authErrorMessage, isNicknameTakenError, isValidEmail } from './auth-validation';

type DialogMode = 'login' | 'register' | 'reset';

const props = defineProps<{
    mode: DialogMode;
    onSwitch: (mode: DialogMode) => void;
    onVisibilityChange: (visible: boolean) => void;
}>();
const auth = inject(AUTH_FEATURE_SERVICE);
const notify = inject(AUTH_NOTIFICATION, (message: string) => console.log(message));
if (!auth) throw new Error('Auth dialog service not provided');

const visible = ref(false);
const loading = ref(false);
const fields = reactive({ name: '', email: '', password: '', confirmPassword: '' });
const errors = reactive<Record<string, string>>({});

const ids = {
    login: {
        form: 'login-form', email: 'login-email', emailError: 'login-email-error',
        password: 'login-password', passwordError: 'login-password-error', submit: 'login-submit'
    },
    register: {
        form: 'register-form', email: 'register-email', emailError: 'register-email-error',
        password: 'register-password', passwordError: 'register-password-error', submit: 'register-submit'
    },
    reset: {
        form: 'reset-password-form', email: 'reset-email', emailError: 'reset-email-error',
        password: '', passwordError: '', submit: 'reset-submit'
    }
} as const;

function clearErrors(): void {
    Object.keys(errors).forEach(key => delete errors[key]);
}

function open(): void {
    visible.value = true;
    props.onVisibilityChange(true);
    clearErrors();
    void nextTick(() => activateModalAccessibility(
        document.getElementById(props.mode === 'reset' ? 'reset-password-modal' : `${props.mode}-modal`),
        `#${ids[props.mode].email}`
    ));
}

function close(): void {
    deactivateModalAccessibility(
        document.getElementById(props.mode === 'reset' ? 'reset-password-modal' : `${props.mode}-modal`)
    );
    visible.value = false;
    props.onVisibilityChange(false);
    loading.value = false;
    clearErrors();
}

function switchDialog(mode: DialogMode): void {
    close();
    props.onSwitch(mode);
}

function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && visible.value) close();
}

onMounted(() => document.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKeydown);
    deactivateModalAccessibility(
        document.getElementById(props.mode === 'reset' ? 'reset-password-modal' : `${props.mode}-modal`),
        { restoreFocus: false }
    );
});

async function submit(): Promise<void> {
    clearErrors();
    const email = fields.email.trim();
    if (!isValidEmail(email)) errors.email = translate('auth.errors.invalidEmail', 'Email non valida');
    if (props.mode === 'login' && !fields.password) errors.password = translate('auth.errors.passwordRequired', 'Password obbligatoria');
    if (props.mode === 'register') {
        if (!fields.name.trim()) errors.name = translate('auth.errors.displayNameRequired', 'Nome utente obbligatorio');
        if (fields.password.length < 6) errors.password = translate('auth.errors.passwordTooShort', 'Password troppo corta');
        if (fields.password !== fields.confirmPassword) errors.confirmPassword = translate('auth.errors.passwordsNotMatch', 'Le password non corrispondono');
    }
    if (Object.keys(errors).length > 0) return;

    loading.value = true;
    try {
        if (props.mode === 'login') {
            await auth.signIn(email, fields.password, true);
            close();
        } else if (props.mode === 'register') {
            await auth.signUp(email, fields.password, { displayName: fields.name.trim() });
            notify(translate('auth.registrationDone', 'Registrazione completata: controlla la tua email'), 'success');
            switchDialog('login');
        } else {
            await auth.resetPasswordForEmail(email);
            notify(translate('auth.resetLinkSent', 'Se l’email esiste, riceverai un link per reimpostare la password'), 'success');
            switchDialog('login');
        }
    } catch (error) {
        errors[props.mode === 'register' && isNicknameTakenError(error) ? 'name' : 'email'] = authErrorMessage(error, translate('auth.errors.operationFailed', 'Operazione non riuscita'));
    } finally {
        loading.value = false;
    }
}

defineExpose({ open, close });
</script>

<template>
    <template v-if="visible">
        <div class="modal-backdrop" @click="close"></div>
        <div class="modal-content auth-modal-content" role="dialog" aria-modal="true"
            :aria-labelledby="`${mode}-dialog-title`">
            <div class="auth-header">
                <h2 v-if="mode === 'login'" :id="`${mode}-dialog-title`">{{ translate('auth.welcomeBack', 'Bentornato!') }}</h2>
                <h2 v-else-if="mode === 'register'" :id="`${mode}-dialog-title`">{{ translate('auth.welcome', 'Benvenuto in Black Room') }}</h2>
                <h2 v-else :id="`${mode}-dialog-title`">{{ translate('auth.resetPassword', 'Reimposta Password') }}</h2>
                <p v-if="mode === 'login'">{{ translate('auth.signInToContinue', 'Accedi per continuare') }}</p>
                <p v-else-if="mode === 'register'">{{ translate('auth.createAccountToStart', 'Crea un account per iniziare') }}</p>
                <p v-else>{{ translate('auth.checkYourEmail', 'Controlla la tua email') }}</p>
                <button type="button" class="modal-close" :aria-label="translate('buttons.close', 'Chiudi')"
                    :title="translate('buttons.close', 'Chiudi')" @click="close"><i class="fas fa-times" aria-hidden="true"></i></button>
            </div>
            <form :id="ids[mode].form" class="auth-form" @submit.prevent="submit">
                <div v-if="mode === 'register'" class="form-group">
                    <label for="register-display-name">{{ translate('auth.displayName', 'Nome Utente') }}</label>
                    <input id="register-display-name" v-model="fields.name" class="form-input" required
                        aria-describedby="register-display-name-error" :aria-invalid="Boolean(errors.name)">
                    <span id="register-display-name-error" class="form-error" aria-live="polite">{{ errors.name }}</span>
                </div>
                <div class="form-group">
                    <label :for="ids[mode].email">{{ translate('auth.email', 'Email') }}</label>
                    <input :id="ids[mode].email" v-model="fields.email" type="email" class="form-input" required
                        :aria-describedby="ids[mode].emailError" :aria-invalid="Boolean(errors.email)">
                    <span :id="ids[mode].emailError" class="form-error" aria-live="polite">{{ errors.email }}</span>
                </div>
                <div v-if="mode !== 'reset'" class="form-group">
                    <label :for="ids[mode].password">{{ translate('auth.password', 'Password') }}</label>
                    <input :id="ids[mode].password" v-model="fields.password" type="password" class="form-input" required
                        :aria-describedby="ids[mode].passwordError" :aria-invalid="Boolean(errors.password)">
                    <span :id="ids[mode].passwordError" class="form-error" aria-live="polite">{{ errors.password }}</span>
                </div>
                <div v-if="mode === 'register'" class="form-group">
                    <label for="register-confirm-password">{{ translate('auth.confirmPassword', 'Conferma Password') }}</label>
                    <input id="register-confirm-password" v-model="fields.confirmPassword" type="password" class="form-input" required
                        aria-describedby="register-confirm-password-error" :aria-invalid="Boolean(errors.confirmPassword)">
                    <span id="register-confirm-password-error" class="form-error" aria-live="polite">{{ errors.confirmPassword }}</span>
                </div>
                <button :id="ids[mode].submit" type="submit" class="btn-primary auth-submit-btn" :disabled="loading">
                    <i :class="loading ? 'fas fa-spinner fa-spin' : mode === 'reset' ? 'fas fa-paper-plane' : mode === 'register' ? 'fas fa-user-plus' : 'fas fa-sign-in-alt'"></i>
                    <span v-if="mode === 'login'">{{ translate('auth.login', 'Accedi') }}</span>
                    <span v-else-if="mode === 'register'">{{ translate('auth.register', 'Registrati') }}</span>
                    <span v-else>{{ translate('auth.sendResetEmail', 'Invia Email di Reset') }}</span>
                </button>
                <div v-if="mode === 'login'" class="auth-links"><a id="forgot-password-link" href="#" @click.prevent="switchDialog('reset')">{{ translate('auth.forgotPassword', 'Password dimenticata?') }}</a></div>
                <div v-if="mode === 'login'" class="auth-switch"><span>{{ translate('auth.dontHaveAccount', 'Non hai un account?') }}</span> <a id="switch-to-register" href="#" @click.prevent="switchDialog('register')">{{ translate('auth.registerInstead', 'Registrati invece') }}</a></div>
                <div v-else-if="mode === 'register'" class="auth-switch"><span>{{ translate('auth.alreadyHaveAccount', 'Hai già un account?') }}</span> <a id="switch-to-login" href="#" @click.prevent="switchDialog('login')">{{ translate('auth.signInInstead', 'Accedi invece') }}</a></div>
                <div v-else class="auth-links"><a id="back-to-login" href="#" @click.prevent="switchDialog('login')">{{ translate('auth.backToLogin', 'Torna al Login') }}</a></div>
            </form>
        </div>
    </template>
</template>
