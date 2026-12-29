<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useCineClubI18n } from './use-cineclub-i18n';

const props = withDefaults(defineProps<{
    club: { id: string; name: string; inviteCode: string };
    active?: boolean;
}>(), { active: true });
const t = useCineClubI18n();
const root = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
const code = ref<HTMLElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const above = ref(false);
const panelLimit = ref(600);
const open = ref(false);
const copying = ref(false);
const feedback = ref<'copied' | 'manual' | null>(null);
let requestVersion = 0;
let disposed = false;

function positionPanel(): void {
    if (!open.value || !root.value || !panel.value) return;
    const anchor = root.value.getBoundingClientRect();
    const container = root.value.closest('.page-content')?.getBoundingClientRect();
    const before = anchor.top - Math.max(8, container?.top ?? 8);
    const after = Math.min(window.innerHeight, container?.bottom ?? window.innerHeight) - anchor.bottom - 8;
    above.value = after < panel.value.scrollHeight + 10 && before > after;
    panelLimit.value = Math.max(80, (above.value ? before : after) - 10);
}

function close(restoreFocus = false): void {
    if (!open.value) return;
    open.value = false;
    requestVersion += 1;
    copying.value = false;
    feedback.value = null;
    if (restoreFocus) trigger.value?.focus();
}

async function toggle(): Promise<void> {
    if (open.value) { close(); return; }
    if (!props.active) return;
    open.value = true;
    const version = ++requestVersion;
    await nextTick();
    if (!disposed && open.value && version === requestVersion) {
        positionPanel();
        await nextTick();
        closeButton.value?.focus({ preventScroll: true });
    }
}

function outsidePointer(event: PointerEvent): void {
    if (open.value && event.target instanceof Node && !root.value?.contains(event.target)) close();
}

function keydown(event: KeyboardEvent): void {
    if (!open.value || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
}

function focusLeft(event: FocusEvent): void {
    if (open.value && (!(event.relatedTarget instanceof Node) || !root.value?.contains(event.relatedTarget))) close();
}

async function copyCode(): Promise<void> {
    if (!open.value || copying.value) return;
    const version = ++requestVersion;
    const currentCode = props.club.inviteCode;
    copying.value = true;
    feedback.value = null;
    const isCurrent = () => !disposed && open.value && version === requestVersion;
    try {
        await navigator.clipboard.writeText(currentCode);
        if (isCurrent()) feedback.value = 'copied';
    } catch {
        if (!isCurrent()) return;
        feedback.value = 'manual';
        if (code.value) {
            const range = document.createRange();
            range.selectNodeContents(code.value);
            const selection = window.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(range);
        }
    } finally {
        if (isCurrent()) copying.value = false;
    }
}

watch(() => [props.club, props.club.id, props.club.name, props.club.inviteCode], () => close(), { flush: 'sync' });
watch(() => props.active, active => { if (!active) close(); }, { flush: 'sync' });
onMounted(() => {
    document.addEventListener('pointerdown', outsidePointer);
    document.addEventListener('keydown', keydown);
    document.addEventListener('scroll', positionPanel, true);
    window.addEventListener('resize', positionPanel);
});
onBeforeUnmount(() => {
    disposed = true;
    requestVersion += 1;
    document.removeEventListener('pointerdown', outsidePointer);
    document.removeEventListener('keydown', keydown);
    document.removeEventListener('scroll', positionPanel, true);
    window.removeEventListener('resize', positionPanel);
});
</script>

<template>
    <div ref="root" class="cineclub-invite" @focusout="focusLeft" @keydown.esc="keydown">
        <button id="cineclub-invite-button" ref="trigger" type="button" class="cineclub-invite-trigger"
            :disabled="!active" :aria-expanded="open" aria-controls="cineclub-invite-panel" aria-haspopup="dialog" @click="toggle">
            <i class="fas fa-user-plus" aria-hidden="true"></i>{{ t('inviteAction', 'Invita') }}
        </button>
        <section v-if="open" id="cineclub-invite-panel" ref="panel" class="cineclub-invite-panel" :class="{ 'is-above': above }" :style="{ maxHeight: `${panelLimit}px` }" role="dialog"
            aria-labelledby="cineclub-invite-heading" aria-describedby="cineclub-invite-hint">
            <button ref="closeButton" type="button" class="cineclub-invite-close" :aria-label="t('close', 'Chiudi')" @click="close(true)">
                <i class="fas fa-times" aria-hidden="true"></i>
            </button>
            <h3 id="cineclub-invite-heading">{{ t('inviteFriend', 'Invita un amico') }}</h3>
            <p id="cineclub-invite-hint">{{ t('inviteShareHint', 'Condividi il codice per entrare in {club}.', { club: club.name }) }}</p>
            <span id="club-code-label" class="cineclub-invite-label">{{ t('inviteCodeLabel', 'Codice invito') }}</span>
            <div class="cineclub-invite-code-row">
                <code id="cineclub-invite-code" ref="code" aria-labelledby="club-code-label">{{ club.inviteCode }}</code>
                <button id="cineclub-copy-code" type="button" class="cineclub-invite-copy" :aria-disabled="copying" @click="copyCode">
                    <i class="far fa-copy" aria-hidden="true"></i>{{ t('copyCode', 'Copia codice') }}
                </button>
            </div>
            <p class="cineclub-invite-status" role="status" aria-live="polite" aria-atomic="true">{{ feedback === 'copied' ? t('codeCopied', 'Codice copiato') : feedback === 'manual' ? t('copyCodeError', 'Seleziona il codice per copiarlo manualmente.') : '' }}</p>
        </section>
    </div>
</template>

<style scoped>
.cineclub-invite { position: relative; width: 100%; }
.cineclub-invite-trigger, .cineclub-invite-copy { display: inline-flex; align-items: center; justify-content: center; gap: var(--sp-2); min-height: 44px; padding: var(--sp-2h) var(--sp-4); border: 1px solid var(--action-club-border); border-radius: var(--r-md); background: var(--action-club-bg); color: var(--action-club-text); font: 700 14px/1.3 var(--font-body); cursor: pointer; box-shadow: none; }
.cineclub-invite-trigger { width: 100%; }
.cineclub-invite-trigger:hover, .cineclub-invite-copy:hover { background: var(--action-club-hover); }
.cineclub-invite button:focus-visible { outline: 2px solid var(--action-club-text); outline-offset: 3px; }
.cineclub-invite button:disabled, .cineclub-invite button[aria-disabled="true"] { opacity: .65; cursor: default; }
.cineclub-invite-panel { position: absolute; z-index: var(--z-dropdown); top: calc(100% + 10px); right: 0; box-sizing: border-box; width: min(360px, calc(100vw - 32px)); padding: var(--sp-5); border: 1px solid var(--border-2); border-radius: var(--r-md); background: var(--bg-2); color: var(--text-1); text-align: left; }
.cineclub-invite-panel { overflow-y: auto; }
.cineclub-invite-panel.is-above { top: auto; bottom: calc(100% + 10px); }
.cineclub-invite-panel h3 { margin: 0 var(--sp-5) var(--sp-2) 0; font: 400 26px/1.15 var(--font-editorial, 'Newsreader', Georgia, serif); overflow-wrap: anywhere; }
.cineclub-invite-panel p { margin: 0 0 var(--sp-4); color: var(--text-2); font: 400 14px/1.5 var(--font-body); overflow-wrap: anywhere; }
.cineclub-invite-panel .cineclub-invite-close { position: absolute; top: 7px; right: 7px; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 0; background: transparent; color: var(--text-2); font-size: var(--fs-lg); cursor: pointer; box-shadow: none; }
.cineclub-invite-panel .cineclub-invite-close:hover { color: var(--text-1); }
.cineclub-invite-label { display: block; margin-bottom: var(--sp-2); color: var(--text-2); font: 700 12px/1.4 var(--font-body); }
.cineclub-invite-code-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-3); }
.cineclub-invite-code-row code { flex: 1 1 100px; min-width: 0; color: var(--sand-ivory); font: 600 18px/1.4 monospace; letter-spacing: .05em; overflow-wrap: anywhere; user-select: text; }
.cineclub-invite-copy { flex: 0 1 auto; padding: var(--sp-2h) var(--sp-3); }
.cineclub-invite-panel .cineclub-invite-status { margin: var(--sp-3) 0 0; }
.cineclub-invite-status:empty { display: none; }
@media (max-width: 980px) { .cineclub-invite-panel { right: auto; left: 0; width: min(360px, 100%); } }
</style>
