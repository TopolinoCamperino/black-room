<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { CineClubSummary } from '../../data/repositories/cineclub-repository';
import { activateModalAccessibility, deactivateModalAccessibility, isTopModalAccessibility } from '../../../js/utils/modal-accessibility.js';
import { useCineClubI18n } from './use-cineclub-i18n';

const props = defineProps<{
    clubs: CineClubSummary[];
    activeClubId: string | null;
    loading: boolean;
    error: string | null;
    confirming: boolean;
    movieTitle: string;
    likedClubIds?: string[];
}>();
const emit = defineEmits<{ confirm: [clubId: string]; cancel: []; retry: [] }>();
const t = useCineClubI18n();
const selectedId = ref('');
const dialog = ref<HTMLElement | null>(null);
const select = ref<HTMLSelectElement | null>(null);
const availableClubs = () => props.clubs;

function preferredClubId(): string {
    const clubs = availableClubs();
    const liked = clubs.filter(club => props.likedClubIds?.includes(club.id));
    if (liked.length) return liked.find(club => club.id === props.activeClubId)?.id ?? liked[0].id;
    if (props.activeClubId && clubs.some(club => club.id === props.activeClubId)) return props.activeClubId;
    return clubs.length === 1 ? clubs[0].id : '';
}
function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && !props.confirming && isTopModalAccessibility(dialog.value)) {
        event.preventDefault();
        event.stopPropagation();
        emit('cancel');
    }
}
function onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget && !props.confirming) emit('cancel');
}
function confirm(): void {
    if (props.confirming || props.loading || !selectedId.value || !props.clubs.some(club => club.id === selectedId.value)) return;
    emit('confirm', selectedId.value);
}

watch(() => props.clubs, clubs => {
    if (clubs.some(club => club.id === selectedId.value)) return;
    selectedId.value = preferredClubId();
}, { immediate: true });
onMounted(async () => {
    document.addEventListener('keydown', onKeydown);
    await nextTick();
    activateModalAccessibility(dialog.value, '#cineclub-proposal-club');
});
onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKeydown);
    deactivateModalAccessibility(dialog.value);
});
</script>

<template>
    <Teleport to="body">
    <div class="cineclub-picker-backdrop" @click="onBackdrop">
        <section id="cineclub-proposal-picker" ref="dialog" class="cineclub-picker" role="dialog" aria-modal="true"
            aria-labelledby="cineclub-proposal-title" aria-describedby="cineclub-proposal-hint" tabindex="-1">
            <h2 id="cineclub-proposal-title">{{ t('proposalChooseTitle', 'Scegli il CineClub') }}</h2>
            <p id="cineclub-proposal-hint">{{ t('proposalChooseHint', 'Scegli dove proporre “{title}”.', { title: movieTitle }) }}</p>
            <p v-if="loading" role="status">{{ t('loading', 'Caricamento…') }}</p>
            <div v-else-if="error" class="cineclub-picker-error" role="alert">
                <p>{{ error }}</p>
                <button type="button" class="btn-secondary" :disabled="confirming" @click="emit('retry')">{{ t('retry', 'Riprova') }}</button>
            </div>
            <p v-else-if="!clubs.length" role="status">{{ t('noClubsForAction', 'Non fai parte di alcun CineClub.') }}</p>
            <label v-else for="cineclub-proposal-club">{{ t('selectClub', 'CineClub') }}
                <select id="cineclub-proposal-club" ref="select" v-model="selectedId" :disabled="confirming">
                    <option value="" disabled>{{ t('chooseClubPlaceholder', 'Seleziona un CineClub') }}</option>
                    <option v-for="club in clubs" :key="club.id" :value="club.id">{{ club.name }}{{ likedClubIds?.includes(club.id) ? ' · ' + t('proposalAlreadyLiked', 'Like attivo') : '' }}</option>
                </select>
            </label>
            <div class="cineclub-picker-actions">
                <button type="button" class="btn-secondary" :disabled="confirming" @click="emit('cancel')">{{ t('cancel', 'Annulla') }}</button>
                <button id="cineclub-proposal-confirm" type="button" class="btn-primary"
                    :disabled="loading || confirming || !!error || !clubs.length || !selectedId" @click="confirm">
                    {{ confirming ? t('loading', 'Caricamento…') : t('proposalConfirm', 'Continua') }}
                </button>
            </div>
        </section>
    </div>
    </Teleport>
</template>

<style scoped>
.cineclub-picker-backdrop { position: fixed; inset: 0; z-index: var(--z-modal); display: grid; place-items: center; padding: var(--sp-4h); background: rgb(0 0 0 / .72); }
.cineclub-picker { width: min(100%, 440px); max-height: calc(100dvh - 40px); overflow: auto; overflow-wrap: anywhere; padding: var(--sp-5); color: var(--text-1); background: var(--bg-3); border: 1px solid var(--border-color); border-radius: var(--r-md); box-shadow: 0 18px 56px rgb(0 0 0 / .45); }
.cineclub-picker h2 { margin: 0 0 var(--sp-2); font: var(--title-dialog); }
.cineclub-picker p { color: var(--text-secondary); line-height: 1.5; }
.cineclub-picker label { display: grid; gap: var(--sp-2); font-weight: 700; }
.cineclub-picker select { width: 100%; min-width: 0; padding: var(--sp-2h) var(--sp-3); color: inherit; background: var(--bg-2); border: 1px solid var(--border-color); border-radius: var(--r-sm); font: inherit; }
.cineclub-picker-error { color: var(--text-primary); }
.cineclub-picker-actions { display: flex; justify-content: flex-end; gap: var(--sp-2h); margin-top: var(--sp-5); }
.cineclub-picker button:focus-visible, .cineclub-picker select:focus-visible { outline: 2px solid var(--sand, #c5ae89); outline-offset: 3px; }
@media (max-width: 480px) { .cineclub-picker { padding: var(--sp-4h); } .cineclub-picker-actions button { flex: 1; } }
</style>
