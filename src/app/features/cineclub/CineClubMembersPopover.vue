<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type CSSProperties } from 'vue';
import type { CineClubDashboardMember } from '../../data/repositories/cineclub-repository';
import type { CineClubDataSource } from './cineclub.contract';
import { useCineClubI18n } from './use-cineclub-i18n';
import { compareCineClubMembers } from './cineclub-format';

const props = defineProps<{ source: CineClubDataSource }>();
const emit = defineEmits<{ close: []; viewAll: [] }>();
const t = useCineClubI18n();
const panel = ref<HTMLElement | null>(null);
const members = ref<CineClubDashboardMember[]>([]);
const loading = ref(true);
const failed = ref(false);
const visibleMembers = computed(() => [...members.value].sort(compareCineClubMembers).slice(0, 6));
const position = ref<CSSProperties>({ left: '12px', top: '12px', maxHeight: 'calc(100dvh - 24px)', visibility: 'hidden' });
let anchor: HTMLElement | null = null;
let observer: ResizeObserver | undefined;
let disposed = false;
let closed = false;
let restoreFocus = true;
let requestVersion = 0;

function close(restore = true): void {
    if (closed) return;
    closed = true;
    restoreFocus = restore;
    emit('close');
}
function viewAll(): void {
    if (closed) return;
    closed = true;
    restoreFocus = false;
    emit('viewAll');
}
function place(): void {
    if (disposed || closed || !anchor || !panel.value) return;
    const rect = anchor.getBoundingClientRect();
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (!anchor.isConnected || rect.bottom <= 0 || rect.top >= height || rect.right <= 0 || rect.left >= width) {
        close(false);
        return;
    }
    const gutter = 12;
    const gap = 8;
    const panelWidth = Math.min(360, Math.max(0, width - gutter * 2));
    const below = Math.max(0, height - gutter - rect.bottom - gap);
    const above = Math.max(0, rect.top - gap - gutter);
    const naturalHeight = panel.value.scrollHeight || panel.value.getBoundingClientRect().height;
    const flip = naturalHeight > below && above > below;
    const available = flip ? above : below;
    const panelHeight = Math.min(naturalHeight, available);
    position.value = {
        left: `${Math.max(gutter, Math.min(rect.right - panelWidth, width - panelWidth - gutter))}px`,
        top: `${Math.max(gutter, flip ? rect.top - gap - panelHeight : rect.bottom + gap)}px`,
        maxHeight: `${available}px`, visibility: 'visible'
    };
}
async function load(): Promise<void> {
    const version = ++requestVersion;
    loading.value = true;
    failed.value = false;
    members.value = [];
    try {
        const dashboard = await props.source.getDashboard();
        if (!disposed && version === requestVersion) members.value = dashboard.members;
    } catch {
        if (!disposed && version === requestVersion) failed.value = true;
    } finally {
        if (!disposed && version === requestVersion) {
            loading.value = false;
            await nextTick();
            place();
        }
    }
}
function onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.key !== 'Escape' || closed) return;
    event.preventDefault();
    event.stopPropagation();
    close();
}
function outside(event: Event): void {
    const target = event.target;
    if (!(target instanceof Node) || panel.value?.contains(target) || anchor?.contains(target)) return;
    close(false);
}
watch(() => props.source, () => { void load(); }, { immediate: true });
onMounted(async () => {
    anchor = document.querySelector<HTMLElement>('#cineclub-members-button');
    await nextTick();
    if (disposed) return;
    if (!anchor) { close(false); return; }
    place();
    if (closed) return;
    panel.value?.querySelector<HTMLButtonElement>('.members-popover-close')?.focus();
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(place);
        observer.observe(anchor);
        if (panel.value) observer.observe(panel.value);
    }
});
onBeforeUnmount(() => {
    disposed = true;
    requestVersion += 1;
    document.removeEventListener('keydown', onKeydown);
    document.removeEventListener('pointerdown', outside);
    document.removeEventListener('focusin', outside);
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
    observer?.disconnect();
    if (restoreFocus && anchor?.isConnected) anchor.focus();
});
</script>

<template>
    <Teleport to="body">
        <section id="cineclub-members-panel" ref="panel" class="cineclub-members-popover" role="dialog" aria-labelledby="cineclub-members-heading" :style="position">
            <header class="members-popover-header">
                <h2 id="cineclub-members-heading">{{ t('clubMembers', 'Membri del club') }}</h2>
                <button type="button" class="members-popover-close" :aria-label="t('close', 'Chiudi')" @click="close()"><i class="fas fa-xmark" aria-hidden="true"></i></button>
            </header>
            <div class="members-popover-body" :aria-busy="loading">
                <p v-if="loading" class="cineclub-collection-message" role="status">{{ t('loading', 'Caricamento...') }}</p>
                <div v-else-if="failed" class="cineclub-collection-message" role="alert"><p>{{ t('membersError', 'Impossibile caricare i membri del club. Riprova.') }}</p><button class="btn-secondary" type="button" @click="load()">{{ t('retry', 'Riprova') }}</button></div>
                <p v-else-if="!members.length" class="no-data">{{ t('noMembers', 'Nessun membro trovato.') }}</p>
                <ul v-else class="cineclub-members-list">
                    <li v-for="member in visibleMembers" :key="member.userId" class="cineclub-member-item">
                        <span class="members-popover-identity"><span class="member-name">{{ member.displayName }}</span><span v-if="member.role === 'admin'" class="cineclub-admin-badge">{{ t('admin', 'Admin') }}</span></span>
                        <span class="member-sessions">{{ t('sessions', '{count} sessioni', { count: member.sessionCount }) }}</span>
                    </li>
                </ul>
            </div>
            <footer class="members-popover-footer">
                <button id="cineclub-members-card" class="cineclub-see-all" type="button" @click="viewAll()">{{ t('seeAll', 'Vedi tutti') }}<i class="fas fa-arrow-right" aria-hidden="true"></i></button>
                <slot />
            </footer>
        </section>
    </Teleport>
</template>

<style scoped>
.cineclub-members-popover { position: fixed; z-index: var(--z-modal); display: flex; flex-direction: column; box-sizing: border-box; width: min(360px, calc(100vw - 24px)); overflow: visible; padding: 16px; color: var(--text-primary); background: var(--bg-3); border: 1px solid var(--border-color); border-radius: 12px; box-shadow: var(--shadow-2); }
.members-popover-header { display: flex; flex: 0 0 auto; align-items: center; gap: 12px; }
.members-popover-header h2 { flex: 1; min-width: 0; margin: 0; font: 400 26px/1.15 var(--font-editorial, 'Newsreader', Georgia, serif); overflow-wrap: anywhere; }
.members-popover-close { display: grid; flex: 0 0 44px; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 0; color: var(--text-secondary); background: transparent; font-size: 1rem; cursor: pointer; }
.members-popover-close:hover { background: transparent; color: var(--text-primary); }
.members-popover-close:focus-visible { outline: 2px solid var(--action-club-text); outline-offset: -2px; }
.members-popover-body { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.members-popover-identity { display: flex; flex: 1; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-width: 0; }
.members-popover-identity .member-name { flex: 1 1 100%; }
.members-popover-footer { display: flex; flex: 0 0 auto; flex-direction: column; align-items: stretch; gap: 12px; padding-top: 12px; }
.members-popover-footer > .cineclub-see-all { align-self: flex-start; min-height: 44px; }
.cineclub-members-popover :deep(.cineclub-invite-panel) { width: 100%; }
</style>
