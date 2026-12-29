<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type CSSProperties } from 'vue';
import type { CineClubDashboardMember } from '../../data/repositories/cineclub-repository';
import type { CineClubDataSource } from './cineclub.contract';
import { useCineClubI18n } from './use-cineclub-i18n';
import { compareCineClubMembers, memberInitials } from './cineclub-format';

const props = defineProps<{ source: CineClubDataSource }>();
const emit = defineEmits<{ close: []; viewAll: [] }>();
const t = useCineClubI18n();
const panel = ref<HTMLElement | null>(null);
const body = ref<HTMLElement | null>(null);
const members = ref<CineClubDashboardMember[]>([]);
const loading = ref(true);
const failed = ref(false);
const visibleMembers = computed(() => [...members.value].sort(compareCineClubMembers).slice(0, 6));
const position = ref<CSSProperties>({ left: '12px', top: '12px', maxHeight: 'calc(100dvh - 24px)' });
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
    const bodyOverflow = body.value ? body.value.scrollHeight - body.value.clientHeight : 0;
    const naturalHeight = panel.value.offsetHeight + Math.max(0, bodyOverflow);
    const flip = naturalHeight > below && above > below;
    const available = flip ? above : below;
    const panelHeight = Math.min(naturalHeight, available);
    position.value = {
        left: `${Math.max(gutter, Math.min(rect.right - panelWidth, width - panelWidth - gutter))}px`,
        top: `${Math.max(gutter, flip ? rect.top - gap - panelHeight : rect.bottom + gap)}px`,
        maxHeight: `${available}px`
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
    await nextTick();
    if (disposed || closed) return;
    panel.value?.querySelector<HTMLButtonElement>('.members-popover-close')?.focus({ preventScroll: true });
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
        <Transition name="anchored-popover" appear>
            <section id="cineclub-members-panel" ref="panel" class="cineclub-members-popover anchored-popover" role="dialog" aria-labelledby="cineclub-members-heading" :style="position">
                <header class="members-popover-header">
                    <h2 id="cineclub-members-heading">{{ t('clubMembers', 'Membri del club') }}</h2>
                    <span v-if="members.length" class="members-popover-count">{{ members.length === 1 ? t('memberCountOne', '1 persona') : t('memberCount', '{count} persone', { count: members.length }) }}</span>
                    <button type="button" class="members-popover-close" :aria-label="t('close', 'Chiudi')" @click="close()"><i class="fas fa-times" aria-hidden="true"></i></button>
                </header>
                <div ref="body" class="members-popover-body anchored-popover__body" :aria-busy="loading">
                    <p v-if="loading" class="cineclub-collection-message" role="status">{{ t('loading', 'Caricamento...') }}</p>
                    <div v-else-if="failed" class="cineclub-collection-message" role="alert"><p>{{ t('membersError', 'Impossibile caricare i membri del club. Riprova.') }}</p><button class="btn-secondary" type="button" @click="load()">{{ t('retry', 'Riprova') }}</button></div>
                    <p v-else-if="!members.length" class="no-data">{{ t('noMembers', 'Nessun membro trovato.') }}</p>
                    <ul v-else class="cineclub-members-list">
                        <li v-for="member in visibleMembers" :key="member.userId" class="cineclub-member-item" :class="{ 'is-admin': member.role === 'admin' }">
                            <span class="members-popover-initials" aria-hidden="true">{{ memberInitials(member.displayName) }}</span>
                            <span class="members-popover-identity">
                                <span class="member-name">{{ member.displayName }}</span>
                                <span v-if="member.role === 'admin'" class="cineclub-admin-badge">{{ t('admin', 'Admin') }}</span>
                            </span>
                            <span class="member-sessions">{{ t('sessions', '{count} sessioni', { count: member.sessionCount }) }}</span>
                        </li>
                    </ul>
                </div>
                <footer class="members-popover-footer">
                    <button id="cineclub-members-card" class="cineclub-see-all" type="button" @click="viewAll()">{{ t('seeAll', 'Vedi tutti') }}<i class="fas fa-arrow-right" aria-hidden="true"></i></button>
                    <slot />
                </footer>
            </section>
        </Transition>
    </Teleport>
</template>

<style scoped>
.cineclub-members-popover { position: fixed; z-index: var(--z-modal); display: flex; flex-direction: column; box-sizing: border-box; width: min(360px, calc(100vw - 24px)); overflow: visible; padding: var(--sp-4); color: var(--text-primary); background: var(--bg-3); border: 1px solid var(--border-color); border-radius: var(--r-md); box-shadow: var(--shadow-2); }
.members-popover-header { display: flex; flex: 0 0 auto; align-items: center; gap: var(--sp-2); padding-bottom: var(--sp-2); }
.members-popover-header h2 { flex: 1; min-width: 0; margin: 0; font: 400 24px/1.15 var(--font-editorial, 'Newsreader', Georgia, serif); overflow-wrap: anywhere; }
.members-popover-count { color: var(--text-secondary); font-size: var(--fs-sm); white-space: nowrap; }
.members-popover-close { display: grid; flex: 0 0 44px; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 0; color: var(--text-secondary); background: transparent; font-size: var(--fs-md); cursor: pointer; }
.members-popover-close:hover { background: transparent; color: var(--text-primary); }
.members-popover-close:focus-visible { outline: 2px solid var(--action-club-text); outline-offset: -2px; }
.members-popover-body { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.cineclub-members-popover .cineclub-member-item {
    min-height: 54px;
    padding: var(--sp-2) 0;
    gap: var(--sp-2h);
    border-radius: 0;
    background: transparent;
}
.members-popover-initials {
    display: grid;
    place-items: center;
    flex: 0 0 34px;
    height: 34px;
    border: 1px solid var(--border-2);
    border-radius: 50%;
    background: var(--bg-4);
    color: var(--text-secondary);
    font: 800 .75rem/1 var(--font-body);
}
.is-admin .members-popover-initials, .members-popover-identity .cineclub-admin-badge {
    border-color: rgba(var(--sand-rgb), .35);
    background: rgba(var(--sand-rgb), .12);
    color: var(--sand-soft);
}
.members-popover-identity { flex: 1; min-width: 0; font-size: var(--fs-base); line-height: 1.4; }
.members-popover-identity .cineclub-admin-badge { display: inline-block; margin-inline-start: var(--sp-1); vertical-align: 1px; }
.cineclub-members-popover .member-sessions { color: var(--text-secondary); font-size: var(--fs-sm); font-variant-numeric: tabular-nums; white-space: nowrap; }
.members-popover-footer {
    position: relative;
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2h);
    margin-top: var(--sp-2);
    padding-top: var(--sp-2h);
    border-top: 1px solid var(--border-1);
}
.members-popover-footer > .cineclub-see-all { min-height: 44px; }
.members-popover-footer :deep(.cineclub-invite) { position: static; width: auto; }
.members-popover-footer :deep(.cineclub-invite-trigger) {
    border-color: rgba(var(--sand-rgb), .48);
    background: rgba(var(--sand-rgb), .12);
    color: var(--sand-soft);
}
.members-popover-footer :deep(.cineclub-invite-trigger:hover) { background: rgba(var(--sand-rgb), .22); }
.members-popover-footer :deep(.cineclub-invite-panel) { right: 0; left: auto; width: 100%; }
@media (max-width: 360px) { .members-popover-header h2 { font-size: var(--fs-xl); } }
</style>
