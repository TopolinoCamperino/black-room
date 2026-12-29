<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { activateModalAccessibility, deactivateModalAccessibility } from '../../../js/utils/modal-accessibility.js';
import { friendCovers, friendCover, defaultFriendCover, coverStyle } from '../friends/friend-covers';
import defaultAvatarUrl from '../../../assets/icons/user.png';
import { performanceManager } from '../../../js/utils/performance.js';
import type { UserProfile } from '../../data/repositories/profile-repository';
import { useSessionStore } from '../../stores/session';
import { legacyI18n, translate } from '../movies/movie-format';
import {
    AUTH_FEATURE_SERVICE,
    AUTH_NOTIFICATION,
    AUTH_PROFILE_DATA_SOURCE
} from './auth.contract';
import { authErrorMessage, isNicknameTakenError, isValidEmail } from './auth-validation';
import { profileExportToCsv } from './profile-export';

const props = defineProps<{ onProfileChanged: () => void }>();
const auth = inject(AUTH_FEATURE_SERVICE);
const profiles = inject(AUTH_PROFILE_DATA_SOURCE);
const notify = inject(AUTH_NOTIFICATION, (message: string) => console.log(message));
if (!auth || !profiles) throw new Error('Profile dependencies not provided');

const session = useSessionStore();
const loading = ref(false);
const saving = ref(false);
const error = ref<string | null>(null);
const displayName = ref('Utente');
const email = ref('');
const joinedAt = ref<string | null>(null);
const avatar = ref(defaultAvatarUrl);
const savedCover = ref(defaultFriendCover.id);
const draftCover = ref(defaultFriendCover.id);
const galleryOpen = ref(false);
const publicLists = ref(true);
const showMovieDetails = ref(true);
const nicknameElement = ref<HTMLElement | null>(null);
const avatarInput = ref<HTMLInputElement | null>(null);
const activeDialog = ref<'email' | 'password' | 'delete' | null>(null);
const operationError = ref('');
const newEmail = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const deleteConfirmation = ref('');
type PerformanceMode = 'auto' | 'full' | 'lite';
const performanceMode = ref<PerformanceMode>('auto');
const effectivePerformanceMode = ref<'full' | 'lite'>('full');
const languageVersion = ref(0);
let request = 0;
let originalNickname = '';

function t(key: string, fallback: string, params?: Record<string, unknown>): string {
    void languageVersion.value;
    return translate(key, fallback, params);
}

const deleteWord = computed(() => t('profile.dialogs.deleteWord', 'ELIMINA'));
const activeModeText = computed(() => t('profile.performance.active', 'Modalità attiva: {{mode}}', {
    mode: effectivePerformanceMode.value === 'lite'
        ? t('profile.performance.lite', 'Lite')
        : t('profile.performance.full', 'Completa')
}));
const joinedText = computed(() => {
    if (!joinedAt.value) return t('profile.joinedUnknown', 'Membro dal: --');
    const date = new Date(joinedAt.value);
    if (Number.isNaN(date.getTime())) return t('profile.joinedUnknown', 'Membro dal: --');
    const formatted = date.toLocaleDateString(
        legacyI18n()?.getCurrentLanguage?.() === 'en' ? 'en-US' : 'it-IT',
        { year: 'numeric', month: 'long' }
    );
    return translate('profile.joined', `Membro dal: ${formatted}`, { date: formatted });
});

function privacyFrom(profile: UserProfile): { publicLists: boolean; showDetails: boolean; cover: string } {
    const value = profile.privacy_settings;
    const settings = value && typeof value === 'object' && !Array.isArray(value)
        ? value as Record<string, unknown>
        : {};
    return {
        cover: friendCover(settings.cover_id).id,
        publicLists: settings.public_lists !== false,
        showDetails: settings.show_movie_details !== false
    };
}

async function load(): Promise<void> {
    const currentRequest = ++request;
    error.value = null;
    if (!session.authenticated) {
        reset();
        return;
    }
    const user = auth.getCurrentUser();
    if (!user) {
        reset();
        return;
    }

    loading.value = true;
    displayName.value = String(user.user_metadata?.display_name ?? user.email?.split('@')[0] ?? 'Utente');
    email.value = user.email ?? '';
    joinedAt.value = user.created_at ?? null;
    try {
        const profile = await profiles.get();
        if (currentRequest !== request) return;
        displayName.value = profile.display_name || displayName.value;
        avatar.value = profile.avatar_data || profile.avatar_url || defaultAvatarUrl;
        const privacy = privacyFrom(profile);
        savedCover.value = privacy.cover;
        galleryOpen.value = false;
        publicLists.value = privacy.publicLists;
        showMovieDetails.value = privacy.showDetails;
    } catch (cause) {
        if (currentRequest !== request) return;
        console.error('Profile load failed:', cause);
        error.value = t('profile.loadError', 'Impossibile caricare il profilo');
    } finally {
        if (currentRequest === request) loading.value = false;
        await nextTick();
        if (nicknameElement.value) nicknameElement.value.textContent = displayName.value;
    }
}

function reset(): void {
    request += 1;
    loading.value = false;
    saving.value = false;
    error.value = null;
    displayName.value = 'Utente';
    email.value = '';
    joinedAt.value = null;
    avatar.value = defaultAvatarUrl;
    savedCover.value = defaultFriendCover.id;
    draftCover.value = savedCover.value;
    galleryOpen.value = false;
    publicLists.value = true;
    showMovieDetails.value = true;
    closeDialog();
}

function beginNicknameEdit(): void {
    originalNickname = nicknameElement.value?.textContent?.trim() || displayName.value;
}

async function saveNickname(): Promise<void> {
    const nextName = nicknameElement.value?.textContent?.trim().slice(0, 50) ?? '';
    if (!nextName) {
        if (nicknameElement.value) nicknameElement.value.textContent = originalNickname;
        notify(t('profile.messages.nameEmpty', 'Il nome utente non può essere vuoto'), 'error');
        return;
    }
    if (nextName === displayName.value) return;

    saving.value = true;
    try {
        await profiles.update({ display_name: nextName });
        await auth.updateUserMetadata({ display_name: nextName });
        displayName.value = nextName;
        props.onProfileChanged();
        notify(t('profile.messages.nameSaved', 'Nome utente aggiornato'), 'success');
    } catch (cause) {
        console.error('Nickname update failed:', cause);
        if (nicknameElement.value) nicknameElement.value.textContent = displayName.value;
        notify(isNicknameTakenError(cause) ? t('auth.errors.displayNameTaken', 'Questo nickname è già in uso')
            : t('profile.messages.nameError', 'Errore durante l’aggiornamento del nome'), 'error');
    } finally {
        saving.value = false;
    }
}

function handleNicknameKey(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
        event.preventDefault();
        nicknameElement.value?.blur();
    } else if (event.key === 'Escape') {
        event.preventDefault();
        if (nicknameElement.value) nicknameElement.value.textContent = displayName.value;
        nicknameElement.value?.blur();
    }
}

async function saveCover(): Promise<void> {
    const currentRequest = request;
    saving.value = true;
    try {
        await profiles.update({ privacy_settings: { cover_id: draftCover.value } });
        if (currentRequest !== request) return;
        savedCover.value = draftCover.value;
        galleryOpen.value = false;
        notify(t('profile.covers.saved', 'Copertina salvata'), 'success');
    } catch {
        if (currentRequest === request) notify(t('profile.covers.error', 'Impossibile salvare la copertina'), 'error');
    } finally {
        if (currentRequest === request) saving.value = false;
    }
}

async function savePrivacy(previousPublic: boolean, previousDetails: boolean): Promise<void> {
    saving.value = true;
    try {
        await profiles.update({
            privacy_settings: {
                public_lists: publicLists.value,
                show_movie_details: showMovieDetails.value
            }
        });
        notify(t('profile.messages.privacySaved', 'Impostazioni privacy aggiornate'), 'success');
    } catch (cause) {
        console.error('Privacy update failed:', cause);
        publicLists.value = previousPublic;
        showMovieDetails.value = previousDetails;
        notify(t('profile.messages.privacyError', 'Errore durante l’aggiornamento della privacy'), 'error');
    } finally {
        saving.value = false;
    }
}

function togglePublicLists(): void {
    const previousPublic = !publicLists.value;
    void savePrivacy(previousPublic, showMovieDetails.value);
}

function toggleMovieDetails(): void {
    const previousDetails = !showMovieDetails.value;
    void savePrivacy(publicLists.value, previousDetails);
}

function selectAvatar(): void {
    avatarInput.value?.click();
}

async function readFile(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error ?? new Error('Lettura file non riuscita'));
        reader.readAsDataURL(file);
    });
}

async function uploadAvatar(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
        notify(t('profile.messages.avatarType', 'Seleziona un file immagine'), 'error');
        return;
    }
    if (file.size > 5 * 1024 * 1024) {
        notify(t('profile.messages.avatarSize', 'L’immagine non può superare 5 MB'), 'error');
        return;
    }

    saving.value = true;
    try {
        const data = await readFile(file);
        await profiles.updateAvatar(data);
        avatar.value = data;
        props.onProfileChanged();
        notify(t('profile.messages.avatarSaved', 'Avatar aggiornato'), 'success');
    } catch (cause) {
        console.error('Avatar update failed:', cause);
        notify(t('profile.messages.avatarError', 'Errore durante l’aggiornamento dell’avatar'), 'error');
    } finally {
        saving.value = false;
    }
}

function openDialog(dialog: 'email' | 'password' | 'delete'): void {
    activeDialog.value = dialog;
    operationError.value = '';
    newEmail.value = '';
    newPassword.value = '';
    confirmPassword.value = '';
    deleteConfirmation.value = '';
    void nextTick(() => activateModalAccessibility(
        document.getElementById(dialog === 'delete' ? 'delete-account-modal' : `change-${dialog}-modal`),
        dialog === 'email' ? '#new-email' : dialog === 'password' ? '#profile-new-password' : '#delete-confirm'
    ));
}

function closeDialog(): void {
    const dialog = activeDialog.value;
    if (dialog) deactivateModalAccessibility(
        document.getElementById(dialog === 'delete' ? 'delete-account-modal' : `change-${dialog}-modal`)
    );
    activeDialog.value = null;
    operationError.value = '';
}

function onDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && activeDialog.value) closeDialog();
}

async function changeEmail(): Promise<void> {
    operationError.value = '';
    const value = newEmail.value.trim();
    if (!isValidEmail(value)) {
        operationError.value = t('auth.errors.invalidEmail', 'Email non valida');
        return;
    }
    if (value === email.value) {
        operationError.value = t('profile.messages.emailSame', 'La nuova email coincide con quella attuale');
        return;
    }
    saving.value = true;
    try {
        await auth.updateEmail(value);
        closeDialog();
        notify(t('profile.messages.emailSent', 'Controlla la nuova casella email per confermare il cambio'), 'success');
    } catch (cause) {
        operationError.value = authErrorMessage(cause, t('profile.messages.emailError', 'Cambio email non riuscito'));
    } finally {
        saving.value = false;
    }
}

async function changePassword(): Promise<void> {
    operationError.value = '';
    if (newPassword.value.length < 6) {
        operationError.value = t('auth.errors.passwordTooShort', 'La password deve essere di almeno 6 caratteri');
        return;
    }
    if (newPassword.value !== confirmPassword.value) {
        operationError.value = t('auth.errors.passwordsNotMatch', 'Le password non corrispondono');
        return;
    }
    saving.value = true;
    try {
        await auth.updatePassword(newPassword.value);
        closeDialog();
        notify(t('profile.messages.passwordSaved', 'Password aggiornata'), 'success');
    } catch (cause) {
        operationError.value = authErrorMessage(cause, t('profile.messages.passwordError', 'Cambio password non riuscito'));
    } finally {
        saving.value = false;
    }
}

async function exportProfile(format: 'csv' | 'json'): Promise<void> {
    saving.value = true;
    try {
        const data = await profiles.exportData();
        const content = format === 'csv' ? profileExportToCsv(data) : JSON.stringify(data, null, 2);
        const blob = new Blob([content], { type: format === 'csv' ? 'text/csv' : 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `movietracker_export_${new Date().toISOString().slice(0, 10)}.${format}`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
        notify(t('profile.messages.exportDone', 'Esportazione {{format}} completata', { format: format.toUpperCase() }), 'success');
    } catch (cause) {
        console.error('Profile export failed:', cause);
        notify(t('profile.messages.exportError', 'Errore durante l’esportazione'), 'error');
    } finally {
        saving.value = false;
    }
}

async function deleteAccount(): Promise<void> {
    operationError.value = '';
    if (deleteConfirmation.value.trim() !== deleteWord.value) {
        operationError.value = t('profile.messages.deleteMismatch', 'Scrivi {{word}} per confermare', { word: deleteWord.value });
        return;
    }
    saving.value = true;
    try {
        await auth.deleteAccount();
        closeDialog();
        notify(t('profile.messages.deleted', 'Account eliminato definitivamente'), 'success');
    } catch (cause) {
        operationError.value = authErrorMessage(cause, t('profile.messages.deleteError', 'Eliminazione non riuscita'));
    } finally {
        saving.value = false;
    }
}

function onLanguageChange(): void {
    languageVersion.value += 1;
}

function synchronizePerformancePreference(): void {
    performanceMode.value = performanceManager.getMode() as PerformanceMode;
    effectivePerformanceMode.value = performanceManager.isLowPerformance() ? 'lite' : 'full';
}

function changePerformanceMode(): void {
    performanceManager.setMode(performanceMode.value);
    synchronizePerformancePreference();
    notify(
        effectivePerformanceMode.value === 'lite'
            ? t('profile.performance.liteOn', 'Modalità Lite attivata')
            : t('profile.performance.fullOn', 'Modalità completa attivata'),
        'success'
    );
}

onMounted(() => {
    legacyI18n()?.addListener?.(onLanguageChange);
    synchronizePerformancePreference();
    window.addEventListener('black-room-performance-mode-changed', synchronizePerformancePreference);
    document.addEventListener('keydown', onDialogKeydown);
});
onBeforeUnmount(() => {
    request += 1;
    const dialog = activeDialog.value;
    if (dialog) deactivateModalAccessibility(
        document.getElementById(dialog === 'delete' ? 'delete-account-modal' : `change-${dialog}-modal`),
        { restoreFocus: false }
    );
    legacyI18n()?.removeListener?.(onLanguageChange);
    window.removeEventListener('black-room-performance-mode-changed', synchronizePerformancePreference);
    document.removeEventListener('keydown', onDialogKeydown);
});
defineExpose({ load, reset });
</script>

<template>
    <div class="profile-container">
        <div v-if="loading" class="loading">{{ t('common.loading', 'Caricamento...') }}</div>
        <div v-else-if="error" class="empty-state"><i class="fas fa-exclamation-triangle"></i><h3>{{ error }}</h3></div>
        <template v-else>
            <div class="profile-header profile-cover" :style="coverStyle(galleryOpen ? draftCover : savedCover)">
                <div class="profile-avatar">
                    <img id="user-avatar" :src="avatar" alt="Avatar" :aria-busy="saving" @click="selectAvatar">
                    <input ref="avatarInput" id="profile-avatar-input" type="file" accept="image/*" hidden @change="uploadAvatar">
                </div>
                <div class="profile-info">
                    <h1 id="profile-name" ref="nicknameElement" class="editable-nickname" contenteditable="true" @focus="beginNicknameEdit" @blur="saveNickname" @keydown="handleNicknameKey">{{ displayName }}</h1>
                    <p id="profile-email">{{ email }}</p>
                    <p id="profile-joined">{{ joinedText }}</p>
                </div>
                <button class="account-btn cover-edit" type="button" :aria-expanded="galleryOpen" aria-controls="cover-gallery" :disabled="saving" @click="draftCover = savedCover; galleryOpen = !galleryOpen">{{ t('profile.covers.change', 'Cambia copertina') }}</button>
            </div>
            <section v-if="galleryOpen" id="cover-gallery" :aria-label="t('profile.covers.change', 'Cambia copertina')">
                <div class="cover-options">
                    <button v-for="cover in friendCovers" :key="cover.id" type="button" :disabled="saving" :aria-pressed="draftCover === cover.id" @click="draftCover = cover.id">
                        <img :src="cover.url" alt="" loading="lazy" width="2160" height="660">
                        <span>{{ t('profile.covers.' + cover.id, cover.id) }}</span>
                    </button>
                </div>
                <div class="cover-actions">
                    <button type="button" class="account-btn" :disabled="saving" @click="galleryOpen = false">{{ t('profile.covers.cancel', 'Annulla') }}</button>
                    <button type="button" class="btn-primary" :disabled="saving" @click="saveCover()">{{ t('profile.covers.save', 'Salva copertina') }}</button>
                </div>
            </section>

            <div class="profile-privacy">
                <h3>{{ t('profile.privacy.title', 'Impostazioni Privacy') }}</h3>
                <div class="privacy-settings">
                    <div class="privacy-item">
                        <label class="privacy-label" for="lists-visibility"><span>{{ t('profile.privacy.publicLists.label', 'Liste Pubbliche') }}</span><span class="privacy-desc">{{ t('profile.privacy.publicLists.desc', 'Rendi le tue liste visibili agli altri') }}</span></label>
                        <label class="toggle-switch"><input id="lists-visibility" v-model="publicLists" type="checkbox" :disabled="saving" @change="togglePublicLists"><span class="toggle-slider"></span></label>
                    </div>
                    <div class="privacy-item">
                        <label class="privacy-label" for="movie-details-visibility"><span>{{ t('profile.privacy.movieDetails.label', 'Dettagli Film') }}</span><span class="privacy-desc">{{ t('profile.privacy.movieDetails.desc', 'Mostra rating e note sui film') }}</span></label>
                        <label class="toggle-switch"><input id="movie-details-visibility" v-model="showMovieDetails" type="checkbox" :disabled="saving" @change="toggleMovieDetails"><span class="toggle-slider"></span></label>
                    </div>
                </div>
            </div>

            <div class="profile-performance">
                <h3>{{ t('profile.performance.title', 'Prestazioni') }}</h3>
                <div class="performance-settings">
                    <label class="account-item" for="performance-mode">
                        <span class="account-info"><i class="fas fa-gauge-high"></i><span class="account-details"><span class="account-title">{{ t('profile.performance.mode', 'Modalità grafica') }}</span><span class="account-desc">{{ t('profile.performance.desc', 'Auto adatta gli effetti all’hardware; Lite riduce animazioni e consumo della GPU.') }}</span></span></span>
                        <select id="performance-mode" v-model="performanceMode" class="form-select performance-mode-select" @change="changePerformanceMode">
                            <option value="auto">{{ t('profile.performance.auto', 'Auto') }}</option>
                            <option value="full">{{ t('profile.performance.full', 'Completa') }}</option>
                            <option value="lite">{{ t('profile.performance.lite', 'Lite') }}</option>
                        </select>
                    </label>
                    <p class="performance-mode-status" aria-live="polite">{{ activeModeText }}</p>
                </div>
            </div>

            <div class="profile-account">
            <h3 id="account-settings-title">{{ t('profile.account.title', 'Impostazioni Account') }}</h3><div class="account-settings">
                <div class="account-item"><div class="account-info"><i class="fas fa-envelope"></i><div class="account-details"><span class="account-title">{{ t('profile.account.changeEmail.title', 'Cambia Email') }}</span><span class="account-desc">{{ t('profile.account.changeEmail.desc', 'Aggiorna il tuo indirizzo email') }}</span></div></div><button id="change-email-btn" class="account-btn" type="button" @click="openDialog('email')"><i class="fas fa-edit"></i> {{ t('profile.account.edit', 'Modifica') }}</button></div>
                <div class="account-item"><div class="account-info"><i class="fas fa-lock"></i><div class="account-details"><span class="account-title">{{ t('profile.account.changePassword.title', 'Cambia Password') }}</span><span class="account-desc">{{ t('profile.account.changePassword.desc', 'Aggiorna la tua password di accesso') }}</span></div></div><button id="change-password-btn" class="account-btn" type="button" @click="openDialog('password')"><i class="fas fa-key"></i> {{ t('profile.account.edit', 'Modifica') }}</button></div>
                <div class="account-item"><div class="account-info"><i class="fas fa-download"></i><div class="account-details"><span class="account-title">{{ t('profile.account.export.title', 'Esporta Liste') }}</span><span class="account-desc">{{ t('profile.account.export.desc', 'Scarica le tue liste in formato CSV o JSON') }}</span></div></div><div class="export-buttons"><button id="export-csv-btn" type="button" class="account-btn export-btn" :disabled="saving" @click="exportProfile('csv')"><i class="fas fa-file-csv"></i> CSV</button><button id="export-json-btn" type="button" class="account-btn export-btn" :disabled="saving" @click="exportProfile('json')"><i class="fas fa-file-code"></i> JSON</button></div></div>
                <div class="account-item danger"><div class="account-info"><i class="fas fa-trash"></i><div class="account-details"><span class="account-title">{{ t('profile.account.delete.title', 'Elimina Account') }}</span><span class="account-desc">{{ t('profile.account.delete.desc', 'Elimina definitivamente il tuo account e tutti i dati') }}</span></div></div><button id="delete-account-btn" class="account-btn danger-btn" type="button" @click="openDialog('delete')"><i class="fas fa-exclamation-triangle"></i> {{ t('profile.account.deleteBtn', 'Elimina') }}</button></div>
            </div></div>
        </template>
    </div>

    <div v-if="activeDialog === 'email'" id="change-email-modal" class="modal show" aria-hidden="false" @click.self="closeDialog"><div class="modal-backdrop" @click="closeDialog"></div><div class="modal-content auth-modal-content" role="dialog" aria-modal="true" aria-labelledby="change-email-title"><div class="auth-header"><h2 id="change-email-title"><i class="fas fa-envelope" aria-hidden="true"></i> {{ t('profile.account.changeEmail.title', 'Cambia Email') }}</h2><button class="modal-close" type="button" :aria-label="t('buttons.close', 'Chiudi')" :title="t('buttons.close', 'Chiudi')" @click="closeDialog"><i class="fas fa-times" aria-hidden="true"></i></button></div><form id="change-email-form" class="auth-form" @submit.prevent="changeEmail"><div class="form-group"><label for="current-email">{{ t('profile.dialogs.currentEmail', 'Email attuale') }}</label><input id="current-email" :value="email" class="form-input" readonly></div><div class="form-group"><label for="new-email">{{ t('profile.dialogs.newEmail', 'Nuova email') }}</label><input id="new-email" v-model="newEmail" type="email" class="form-input" required aria-describedby="new-email-error" :aria-invalid="Boolean(operationError)"><span id="new-email-error" class="form-error" aria-live="polite">{{ operationError }}</span></div><button type="submit" class="btn-primary auth-submit-btn" :disabled="saving">{{ t('profile.dialogs.updateEmail', 'Aggiorna email') }}</button></form></div></div>
    <div v-if="activeDialog === 'password'" id="change-password-modal" class="modal show" aria-hidden="false" @click.self="closeDialog"><div class="modal-backdrop" @click="closeDialog"></div><div class="modal-content auth-modal-content" role="dialog" aria-modal="true" aria-labelledby="change-password-title"><div class="auth-header"><h2 id="change-password-title"><i class="fas fa-lock" aria-hidden="true"></i> {{ t('profile.account.changePassword.title', 'Cambia Password') }}</h2><button class="modal-close" type="button" :aria-label="t('buttons.close', 'Chiudi')" :title="t('buttons.close', 'Chiudi')" @click="closeDialog"><i class="fas fa-times" aria-hidden="true"></i></button></div><form id="change-password-form" class="auth-form" @submit.prevent="changePassword"><div class="form-group"><label for="profile-new-password">{{ t('auth.newPassword', 'Nuova password') }}</label><input id="profile-new-password" v-model="newPassword" type="password" class="form-input" minlength="6" required></div><div class="form-group"><label for="profile-confirm-password">{{ t('auth.confirmNewPassword', 'Conferma nuova password') }}</label><input id="profile-confirm-password" v-model="confirmPassword" type="password" class="form-input" minlength="6" required aria-describedby="profile-password-error" :aria-invalid="Boolean(operationError)"><span id="profile-password-error" class="form-error" aria-live="polite">{{ operationError }}</span></div><button type="submit" class="btn-primary auth-submit-btn" :disabled="saving">{{ t('auth.updatePassword', 'Aggiorna password') }}</button></form></div></div>
    <div v-if="activeDialog === 'delete'" id="delete-account-modal" class="modal show" aria-hidden="false" @click.self="closeDialog"><div class="modal-backdrop" @click="closeDialog"></div><div class="modal-content danger-modal" role="dialog" aria-modal="true" aria-labelledby="delete-account-title"><div class="modal-header"><h3 id="delete-account-title"><i class="fas fa-exclamation-triangle" aria-hidden="true"></i> {{ t('profile.account.delete.title', 'Elimina Account') }}</h3><button class="modal-close" type="button" :aria-label="t('buttons.close', 'Chiudi')" :title="t('buttons.close', 'Chiudi')" @click="closeDialog"><i class="fas fa-times" aria-hidden="true"></i></button></div><div class="modal-body"><p>{{ t('profile.dialogs.deleteWarning', 'Questa azione è irreversibile e cancellerà definitivamente tutti i tuoi dati.') }}</p><form id="delete-account-form" @submit.prevent="deleteAccount"><div class="form-group"><label for="delete-confirm">{{ t('profile.dialogs.deletePrompt', 'Scrivi “ELIMINA” per confermare', { word: deleteWord }) }}</label><input id="delete-confirm" v-model="deleteConfirmation" class="form-input" required aria-describedby="delete-account-error" :aria-invalid="Boolean(operationError)"><span id="delete-account-error" class="form-error" aria-live="polite">{{ operationError }}</span></div><button type="submit" class="btn-danger" :disabled="saving"><i class="fas fa-trash"></i> {{ t('profile.dialogs.deleteSubmit', 'Elimina definitivamente') }}</button></form></div></div></div>
</template>

<style scoped>
.profile-header.profile-cover {
    background: linear-gradient(90deg, rgba(2,10,13,.93), rgba(2,10,13,.64) 45%, transparent),
        var(--friend-cover-image) var(--friend-cover-position) / cover;
    background-clip: padding-box;
    flex-wrap: wrap;
}
#profile-email, #profile-joined { color:var(--text-1); text-shadow:0 1px 3px rgba(2,10,13,.9); }
.cover-edit { margin-inline-start:auto; align-self:flex-end; background:var(--bg-2); }
.cover-options {
    display:grid;
    grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));
    gap:var(--sp-2h);
    max-block-size:min(50vh,28rem);
    overflow-y:auto;
    padding:var(--sp-1);
    scrollbar-gutter:stable;
}
.cover-options button { overflow:hidden; padding:0; text-align:start; color:var(--text-1); background:var(--bg-2); border:2px solid var(--border-1); border-radius:var(--r-sm); }
.cover-options button[aria-pressed="true"] { border-color:var(--sand); color:var(--sand-soft); }
.cover-options img { display:block; width:100%; height:auto; }
.cover-options span { display:block; padding:var(--sp-1) var(--sp-2); }
.cover-actions { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:var(--sp-2h); margin:var(--sp-4) 0; }
.cover-actions .account-btn { width:auto; justify-content:center; }
@media (max-width: 760px) {
    .cover-edit { justify-content:center; }
    .profile-header.profile-cover { background-image:linear-gradient(0deg, rgba(2,10,13,.92), rgba(2,10,13,.5) 75%, rgba(2,10,13,.25)), var(--friend-cover-image); background-position:center, var(--friend-cover-mobile-position); }
}
.danger-modal { width: min(480px, calc(100vw - 32px)); }
.danger-modal .modal-header { padding: var(--sp-5) var(--sp-5) 0; }
.danger-modal .modal-body { display: grid; gap: var(--sp-4); padding: var(--sp-5); }
.danger-modal .btn-danger { width: 100%; justify-content: center; margin-top: var(--sp-4); }
</style>
