<script lang="ts">
// Cards also mount in separate Vue islands sharing the same document.
let actionDialSequence = 0;
</script>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import type { MovieCardAction } from './movie.contract';

defineProps<{
    label: string;
    items: { action: MovieCardAction; label: string; icon: string; buttonClass: string; pressed?: boolean }[];
}>();

const emit = defineEmits<{
    action: [action: MovieCardAction, event: MouseEvent];
}>();

const dial = ref<HTMLElement>();
const trigger = ref<HTMLButtonElement>();
const isOpen = ref(false);
const inputMode = ref<'pointer' | 'keyboard'>('pointer');
const actionsId = `movie-actions-${++actionDialSequence}`;
let hovered = false;
let closeTimer: ReturnType<typeof setTimeout> | undefined;

function cancelClose(): void {
    clearTimeout(closeTimer);
    closeTimer = undefined;
}

function close(restoreFocus = false): void {
    cancelClose();
    if (restoreFocus) trigger.value?.focus({ preventScroll: true });
    isOpen.value = false;
}

function supportsHover(event: PointerEvent): boolean {
    return event.pointerType === 'mouse' &&
        window.matchMedia?.('(hover: hover) and (pointer: fine)').matches === true;
}

function retainHover(event: PointerEvent): void {
    if (!supportsHover(event)) return;
    hovered = true;
    cancelClose();
}

function openOnHover(event: PointerEvent): void {
    if (!supportsHover(event)) return;
    retainHover(event);
    inputMode.value = 'pointer';
    isOpen.value = true;
}

function leaveHover(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    hovered = false;
    cancelClose();
    closeTimer = setTimeout(() => {
        const keyboardFocus = inputMode.value === 'keyboard' && dial.value?.contains(document.activeElement);
        if (!hovered && !keyboardFocus) close();
    }, 140);
}

function toggle(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    cancelClose();
    inputMode.value = event.detail === 0 ? 'keyboard' : 'pointer';
    // Hover has already revealed the controls before a mouse click arrives.
    isOpen.value = inputMode.value === 'pointer' && hovered ? true : !isOpen.value;
}

function handleFocusOut(event: FocusEvent): void {
    if (event.relatedTarget instanceof Node && dial.value?.contains(event.relatedTarget)) return;
    if (!hovered) close();
}

function handleKeydown(event: KeyboardEvent): void {
    inputMode.value = 'keyboard';
    if (event.key !== 'Escape' || !isOpen.value) return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
}

function handleOutsidePointer(event: PointerEvent): void {
    if (event.target instanceof Node && !dial.value?.contains(event.target)) close();
}

function handleAction(action: MovieCardAction, event: MouseEvent): void {
    close(inputMode.value === 'keyboard');
    // The parent retains the original click for legacy event delegation.
    emit('action', action, event);
}

watch(isOpen, open => {
    if (open) document.addEventListener('pointerdown', handleOutsidePointer, true);
    else document.removeEventListener('pointerdown', handleOutsidePointer, true);
}, { flush: 'sync' });

onBeforeUnmount(() => {
    cancelClose();
    document.removeEventListener('pointerdown', handleOutsidePointer, true);
});
</script>

<template>
    <div
        ref="dial"
        class="card-actions movie-action-dial"
        :class="{ 'is-open': isOpen }"
        :data-input="inputMode"
        :style="{ '--quick-action-count': items.length }"
        @pointerenter="retainHover"
        @pointerleave="leaveHover"
        @focusout="handleFocusOut"
        @keydown="handleKeydown"
    >
        <button
            ref="trigger"
            type="button"
            class="movie-action-dial-trigger"
            :aria-label="label"
            :aria-expanded="isOpen"
            :aria-controls="actionsId"
            @pointerenter="openOnHover"
            @click="toggle"
        ><i class="fas fa-ellipsis" aria-hidden="true"></i></button>
        <div
            :id="actionsId"
            class="movie-actions"
            role="group"
            :aria-label="label"
            :aria-hidden="!isOpen"
            :inert="isOpen ? undefined : ''"
        >
            <button
                v-for="(item, index) in items"
                :key="item.action"
                type="button"
                class="action-btn"
                :class="[item.buttonClass, { active: item.pressed && item.action !== 'proponi-club', proposto: item.pressed && item.action === 'proponi-club' }]"
                :data-action="item.action"
                :style="{ '--quick-action-index': index + 1 }"
                :title="item.label"
                :aria-label="item.label"
                :aria-pressed="item.pressed"
                @click="handleAction(item.action, $event)"
            ><i class="fas" :class="item.icon" aria-hidden="true"></i></button>
        </div>
    </div>
</template>

<style scoped>
:is(#app, .person-movies) .card-actions.movie-action-dial {
    inset: auto 4px 4px auto;
    z-index: var(--z-base);
    display: block;
    width: 44px;
    height: calc(44px + 48px * var(--quick-action-count));
    padding: 0;
    background: transparent;
    opacity: 1;
    transform: none;
    transition: none;
    pointer-events: none;
}
:is(#app, .person-movies) .movie-action-dial.is-open { pointer-events: auto; }
:is(#app, .person-movies) .movie-action-dial .movie-actions { display: block; width: 100%; height: 100%; }
:is(#app, .person-movies) .movie-action-dial .action-btn,
:is(#app, .person-movies) .movie-action-dial .movie-action-dial-trigger {
    position: absolute;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--button-text, var(--text-1));
    box-shadow: none;
    backdrop-filter: none;
    font-size: var(--fs-sm);
}
:is(#app, .person-movies) .movie-action-dial .action-btn::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 4px;
    width: auto;
    height: auto;
    border: 1px solid var(--button-border, var(--border-2));
    border-radius: inherit;
    background: var(--button-bg, var(--bg-1));
    transform: none;
}
:is(#app, .person-movies) .movie-action-dial .action-btn::after { content: none; }
:is(#app, .person-movies) .movie-action-dial .movie-action-dial-trigger {
    z-index: 2;
    isolation: isolate;
    pointer-events: auto;
    color: var(--amber);
    font-size: var(--fs-md);
}
:is(#app, .person-movies) .movie-action-dial .movie-action-dial-trigger i {
    text-shadow: 0 1px 3px var(--bg-1);
    transition: transform var(--dur-1) var(--ease-out);
}
:is(#app, .person-movies) .movie-action-dial.is-open .movie-action-dial-trigger {
    color: var(--amber-soft);
}
:is(#app, .person-movies) .movie-action-dial.is-open .movie-action-dial-trigger i { transform: rotate(90deg); }
:is(#app, .person-movies) .movie-action-dial .action-btn {
    z-index: 1;
    visibility: hidden;
    opacity: 0;
    transform: translate(0, 0) scale(.94);
    pointer-events: none;
    transition: transform var(--dur-1) var(--ease-out), opacity var(--dur-1) var(--ease-out), visibility 0s var(--dur-1);
}
:is(#app, .person-movies) .movie-action-dial.is-open .action-btn {
    visibility: visible;
    opacity: 1;
    pointer-events: auto;
    transition-duration: 180ms, 180ms, 0s;
}
:is(#app, .person-movies) .movie-action-dial.is-open .action-btn {
    transform: translateY(calc(-48px * var(--quick-action-index)));
    transition-delay: calc(30ms * (var(--quick-action-index) - 1));
}
:is(#app, .person-movies) .movie-action-dial .remove-btn {
    --button-text: var(--danger);
    --button-border: var(--danger);
}
:is(#app, .person-movies) .movie-action-dial .action-btn:focus-visible,
:is(#app, .person-movies) .movie-action-dial .movie-action-dial-trigger:focus-visible { outline: 2px solid var(--sand); outline-offset: -1px; }
:is(#app, .person-movies) .movie-action-dial[data-input="keyboard"] .action-btn,
:is(#app, .person-movies) .movie-action-dial[data-input="keyboard"] .movie-action-dial-trigger i { transition: none; }
@media (hover: hover) and (pointer: fine) {
    :is(#app, .person-movies) .movie-action-dial .action-btn:hover::before { border-color: currentColor; }
}
@media (prefers-reduced-motion: reduce) {
    :is(#app, .person-movies) .movie-action-dial .action-btn,
    :is(#app, .person-movies) .movie-action-dial.is-open .action-btn { transition: opacity 100ms ease, visibility 0s 100ms; transition-delay: 0s; }
    :is(#app, .person-movies) .movie-action-dial .movie-action-dial-trigger i,
    :is(#app, .person-movies) .movie-action-dial.is-open .movie-action-dial-trigger i { transform: none; transition: none; }
}
@media (max-width:360px) {
    :global(:is(#app, .person-movies) .movie-poster:has(.movie-action-dial.is-open) .movie-rating) {
        right: auto;
        left: 10px;
    }
}
</style>
