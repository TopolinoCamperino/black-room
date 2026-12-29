<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import type { CineClubSummary } from '../../data/repositories/cineclub-repository';
import { useCineClubI18n } from './use-cineclub-i18n';
const props = defineProps<{
    clubs: CineClubSummary[]; loading: boolean; error: string | null;
    busy: 'create' | 'join' | null; createError: string | null; joinError: string | null;
}>();
const emit = defineEmits<{
    select: [club: CineClubSummary]; create: [name: string]; join: [code: string]; retry: [];
}>();
const t = useCineClubI18n();
const name = ref('');
const code = ref('');
const menuOpen = ref(false);
const entryType = ref<'create' | 'join' | null>(null);
const entryActions = ref<HTMLElement>();
const launcher = ref<HTMLButtonElement>();
const firstAction = ref<HTMLButtonElement>();
const nameInput = ref<HTMLInputElement>();
const codeInput = ref<HTMLInputElement>();

async function toggleMenu(event: MouseEvent): Promise<void> {
    if (props.busy) return;
    menuOpen.value = !menuOpen.value;
    await nextTick();
    if (menuOpen.value && event.detail === 0) firstAction.value?.focus();
}

async function chooseEntry(kind: 'create' | 'join'): Promise<void> {
    if (props.busy) return;
    menuOpen.value = false;
    entryType.value = kind;
    await nextTick();
    if (entryType.value === kind) (kind === 'create' ? nameInput.value : codeInput.value)?.focus();
}

async function closeEntry(): Promise<void> {
    if (props.busy) return;
    entryType.value = null;
    menuOpen.value = false;
    await nextTick();
    launcher.value?.focus();
}

function handleEscape(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || (!menuOpen.value && !entryType.value)) return;
    event.preventDefault();
    event.stopPropagation();
    if (menuOpen.value) {
        menuOpen.value = false;
        launcher.value?.focus();
    } else void closeEntry();
}

function handleOutsidePointer(event: PointerEvent): void {
    if (event.target instanceof Node && !entryActions.value?.contains(event.target)) menuOpen.value = false;
}

function handleMenuFocusOut(event: FocusEvent): void {
    if (!(event.relatedTarget instanceof Node) || !entryActions.value?.contains(event.relatedTarget)) menuOpen.value = false;
}

watch(menuOpen, open => {
    if (open) document.addEventListener('pointerdown', handleOutsidePointer, true);
    else document.removeEventListener('pointerdown', handleOutsidePointer, true);
}, { flush: 'sync' });
onBeforeUnmount(() => document.removeEventListener('pointerdown', handleOutsidePointer, true));
</script>

<template>
    <section class="club-lobby" data-testid="cineclub-lobby" aria-labelledby="club-lobby-title" @keydown="handleEscape">
        <header class="club-lobby-heading">
            <h1 id="club-lobby-title" tabindex="-1">CineClub</h1>
        </header>
        <section class="club-directory" :aria-busy="loading" aria-labelledby="club-directory-title">
            <div class="club-directory-toolbar">
                <div class="club-section-heading"><h2 id="club-directory-title">{{ t('myClubs', 'I tuoi club') }}</h2><span v-if="!loading && !error" class="club-total">{{ clubs.length }}</span></div>
                <div ref="entryActions" class="club-entry-actions" @focusout="handleMenuFocusOut">
                    <button id="cineclub-add-button" ref="launcher" type="button" class="btn-secondary club-entry-toggle"
                        :aria-expanded="menuOpen" aria-controls="cineclub-add-menu" :disabled="!!busy" @click="toggleMenu">
                        <i class="fas fa-plus" aria-hidden="true"></i><span>{{ t('addClub', 'Aggiungi club') }}</span>
                        <i :class="menuOpen ? 'fas fa-chevron-up' : 'fas fa-chevron-down'" aria-hidden="true"></i>
                    </button>
                    <div v-if="menuOpen" id="cineclub-add-menu" class="club-entry-menu" role="group" :aria-label="t('addClub', 'Aggiungi club')">
                        <button ref="firstAction" type="button" data-entry-action="create" :disabled="!!busy" @click="chooseEntry('create')">
                            <i class="fas fa-plus" aria-hidden="true"></i><span>{{ t('createClub', 'Crea un club') }}</span>
                        </button>
                        <button type="button" data-entry-action="join" :disabled="!!busy" @click="chooseEntry('join')">
                            <i class="fas fa-key" aria-hidden="true"></i><span>{{ t('joinClub', 'Entra con un codice') }}</span>
                        </button>
                    </div>
                </div>
            </div>
            <p v-if="loading" role="status">{{ t('loadingClubs', 'Caricamento dei tuoi club…') }}</p>
            <div v-else-if="error" class="club-directory-error" role="alert">
                <p>{{ t('clubsError', 'Impossibile caricare i tuoi club.') }}</p>
                <button type="button" class="btn-secondary" @click="emit('retry')">{{ t('retry', 'Riprova') }}</button>
            </div>
            <ul v-else-if="clubs.length" class="club-list">
                <li v-for="club in clubs" :key="club.id"><button class="club-open" type="button" :data-club-id="club.id" :disabled="!!busy" @click="emit('select', club)">
                    <span class="club-initial" aria-hidden="true">{{ Array.from(club.name)[0] }}</span>
                    <span class="club-list-name">{{ club.name }}<span v-if="club.role === 'admin'" class="club-role">{{ t('admin', 'Admin') }}</span></span>
                    <i class="fas fa-arrow-right" aria-hidden="true"></i>
                </button></li>
            </ul>
            <div v-else class="club-empty"><i class="fas fa-film" aria-hidden="true"></i><div>
                <h3>{{ t('noClubs', 'Nessun club') }}</h3>
                <p>{{ t('noClubsHint', 'Non fai ancora parte di un club. Creane uno per i tuoi amici o usa il codice che hai ricevuto.') }}</p>
            </div></div>
        </section>
        <div v-if="entryType" class="club-entry-forms">
            <form v-if="entryType === 'create'" id="cineclub-create-form" class="club-entry-form" :aria-busy="busy === 'create'" @submit.prevent="emit('create', name.trim())">
                <div class="club-section-heading"><h2>{{ t('createClub', 'Crea un club') }}</h2><i class="fas fa-plus" aria-hidden="true"></i></div>
                <p>{{ t('createClubHint', 'Scegli il nome. Il codice per invitare gli amici sarà disponibile nel club.') }}</p>
                <div class="form-group">
                    <label for="cineclub-name-input">{{ t('clubName', 'Nome del club') }}</label>
                    <input id="cineclub-name-input" ref="nameInput" v-model="name" class="form-input" type="text" required minlength="2" maxlength="80" autocomplete="off"
                        :placeholder="t('clubNamePlaceholder', 'Es. Il cinema del venerdì')" :aria-invalid="!!createError"
                        :aria-describedby="createError ? 'cineclub-create-error' : undefined" :disabled="!!busy">
                    <p v-if="createError" id="cineclub-create-error" class="form-error" role="alert">{{ createError }}</p>
                </div>
                <div class="club-entry-submit-row">
                    <button id="cineclub-create-submit" type="submit" class="btn-primary" :disabled="!!busy || name.trim().length < 2">
                        {{ busy === 'create' ? t('creatingClub', 'Creazione…') : t('createClub', 'Crea un club') }}
                    </button>
                    <button type="button" class="btn-secondary club-entry-cancel" :disabled="!!busy" @click="closeEntry">{{ t('cancel', 'Annulla') }}</button>
                </div>
            </form>
            <form v-else id="cineclub-invite-form" class="club-entry-form" :aria-busy="busy === 'join'" @submit.prevent="emit('join', code.trim())">
                <div class="club-section-heading"><h2>{{ t('joinClub', 'Entra con un codice') }}</h2><i class="fas fa-key" aria-hidden="true"></i></div>
                <p>{{ t('joinClubHint', 'Hai già un invito? Inserisci il codice condiviso da un membro del club.') }}</p>
                <div class="form-group">
                    <label for="cineclub-invite-input">{{ t('inviteCodeLabel', 'Codice invito') }}</label>
                    <input id="cineclub-invite-input" ref="codeInput" v-model="code" class="form-input" type="text" required maxlength="128" autocomplete="off" autocapitalize="characters" spellcheck="false"
                        :placeholder="t('inviteCodePlaceholder', 'Incolla il codice invito')" :aria-invalid="!!joinError"
                        :aria-describedby="joinError ? 'cineclub-invite-error' : undefined" :disabled="!!busy">
                    <p v-if="joinError" id="cineclub-invite-error" class="form-error" role="alert">{{ joinError }}</p>
                </div>
                <div class="club-entry-submit-row">
                    <button id="cineclub-invite-submit" type="submit" class="btn-primary" :disabled="!!busy || !code.trim()">
                        {{ busy === 'join' ? t('joiningClub', 'Ingresso…') : t('joinClub', 'Entra con un codice') }}
                    </button>
                    <button type="button" class="btn-secondary club-entry-cancel" :disabled="!!busy" @click="closeEntry">{{ t('cancel', 'Annulla') }}</button>
                </div>
            </form>
        </div>
    </section>
</template>

<style scoped>
.club-lobby { padding-bottom: var(--sp-7); }
.club-lobby-heading { margin-bottom: var(--sp-5); }
.club-eyebrow { color: var(--sand); font-size: var(--fs-sm); font-weight: 800; letter-spacing: .1em; text-transform: uppercase; }
.club-lobby-heading h1 { font: var(--title-page); color: var(--sand-ivory); margin: 0; }
.club-lobby-heading > p:last-child, .club-entry-form > p, .club-empty p { color: var(--text-secondary); line-height: 1.6; }
.club-directory { margin-bottom: 36px; }
.club-directory-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--sp-4); margin-bottom: var(--sp-3); }
.club-directory-toolbar .club-section-heading { margin-bottom: 0; }
.club-entry-actions { position: relative; margin-left: auto; }
.club-entry-toggle { display: inline-flex; align-items: center; gap: var(--sp-2h); min-height: 44px; padding: var(--sp-2h) var(--sp-4); font-family: var(--font-body); }
.club-entry-toggle > .fa-plus { color: var(--sand); }
.club-entry-toggle > .fa-chevron-up, .club-entry-toggle > .fa-chevron-down { font-size: var(--fs-xs); }
.club-entry-menu { position: absolute; z-index: var(--z-dropdown); top: calc(100% + 8px); right: 0; width: 240px; max-width: calc(100vw - 48px); padding: var(--sp-2); border: 1px solid var(--border-2); border-radius: var(--r-md); background: var(--bg-2); }
.club-entry-menu button { display: flex; align-items: center; gap: var(--sp-3); width: 100%; min-height: 44px; padding: var(--sp-2h); border: 0; border-radius: var(--r-xs); background: transparent; color: var(--text-1); text-align: left; font: 700 14px var(--font-body); cursor: pointer; }
.club-entry-menu button > i { width: 16px; flex-shrink: 0; color: var(--sand); }
.club-entry-menu button:hover { background: var(--bg-3); }
.club-entry-toggle:focus-visible, .club-entry-menu button:focus-visible { outline: 2px solid var(--sand); outline-offset: 2px; }
.club-section-heading { display: flex; align-items: center; gap: var(--sp-3); margin-bottom: var(--sp-3); }
.club-section-heading h2 { margin: 0; font-family: 'Newsreader', Georgia, serif; font-size: var(--fs-xl); font-weight: 500; }
.club-section-heading > i { margin-left: auto; color: var(--sand); }
.club-total { color: var(--text-secondary); font-size: var(--fs-base); }
.club-list { padding: 0; list-style: none; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 var(--sp-5); }
.club-open { display: flex; align-items: center; gap: var(--sp-4); width: 100%; padding: var(--sp-4h) var(--sp-1); border: 0; border-bottom: 1px solid var(--border-color); background: transparent; color: var(--text-primary); text-align: left; cursor: pointer; }
.club-open:hover { color: var(--sand); }
.club-open > i { margin-left: auto; flex-shrink: 0; }
.club-initial { display: grid; place-items: center; width: 44px; height: 44px; flex-shrink: 0; border-radius: 50%; background: var(--bg-3); color: var(--sand); font-family: 'Newsreader', Georgia, serif; font-size: var(--fs-xl); }
.club-list-name { min-width: 0; font-size: var(--fs-md); font-weight: 800; overflow-wrap: anywhere; }
.club-role { display: block; margin-top: var(--sp-1); color: var(--sand); font-size: var(--fs-xs); font-weight: 700; }
.club-empty { display: flex; gap: var(--sp-4h); align-items: center; padding: var(--sp-5) 0; border-block: 1px solid var(--border-color); }
.club-empty > i { color: var(--sand); font-size: var(--fs-2xl); }
.club-empty h3 { margin: 0 0 var(--sp-2); font-size: var(--fs-md); }
.club-empty p { margin: 0; }
.club-entry-forms { max-width: 560px; }
.club-entry-submit-row { display: flex; flex-wrap: wrap; gap: var(--sp-3); }
.club-entry-submit-row > button { min-height: 44px; }
.club-entry-form { min-width: 0; border-top: 1px solid var(--border-color); padding-top: var(--sp-5); display: flex; flex-direction: column; align-items: flex-start; }
.club-entry-form > .club-section-heading, .club-entry-form .form-group { width: 100%; }
.club-entry-form > p { margin: 0 0 var(--sp-5); }
.club-entry-form .form-group { margin-top: auto; margin-bottom: var(--sp-4); }
.club-entry-form label { display: block; margin-bottom: var(--sp-2); font-weight: 700; }
.club-entry-form input { width: 100%; min-height: 46px; font-size: var(--fs-md); }
.club-directory-error p { margin-bottom: var(--sp-3); }
.club-open:focus-visible { outline: 2px solid var(--sand); outline-offset: 3px; border-radius: var(--r-xs); }
@media (min-width: 1400px) { .club-list { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 760px) { .club-list { grid-template-columns: minmax(0, 1fr); } .club-entry-submit-row { width: 100%; } .club-entry-submit-row > .btn-primary { flex: 1; } }
</style>
