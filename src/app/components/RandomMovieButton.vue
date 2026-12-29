<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import type { RandomTicketReplay } from './random-ticket';

const props = defineProps<{ label: string; disabled?: boolean; replayable?: boolean }>();
const emit = defineEmits<{ draw: [origin?: DOMRectReadOnly, replay?: RandomTicketReplay] }>();
const paper = ref<HTMLElement | null>(null);
const printing = ref(false);
const dispensed = ref(false);
let animation: Animation | undefined;

function resetTicket(): void {
    if (!printing.value) dispensed.value = false;
}

async function dispenseTicket(button: HTMLButtonElement, start?: string): Promise<DOMRectReadOnly | null> {
    const ticket = paper.value;
    if (props.disabled || printing.value || !ticket?.animate || !button.getClientRects().length) return null;

    printing.value = true;
    dispensed.value = false;
    let origin: DOMRectReadOnly;
    try {
        animation = ticket.animate(
            [{ transform: start ?? getComputedStyle(ticket).transform }, { transform: 'translateY(12px)' }],
            { duration: 240, easing: 'cubic-bezier(.22,.75,.35,1)', fill: 'forwards' }
        );
        await animation.finished;
        origin = ticket.getBoundingClientRect();
    } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
        return null;
    } finally {
        animation?.cancel();
        animation = undefined;
        printing.value = false;
    }
    if (!button.getClientRects().length || props.disabled) return null;
    dispensed.value = true;
    return origin;
}

async function draw(event: MouseEvent): Promise<void> {
    if (props.disabled || printing.value) return;
    const button = event.currentTarget as HTMLButtonElement;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        || document.documentElement.classList.contains('low-performance-mode');
    if (!paper.value?.animate) {
        emit('draw');
        return;
    }
    const replay = props.replayable ? () => dispenseTicket(button, 'translateY(-100%)') : undefined;
    if (event.detail === 0 || reduceMotion) {
        if (replay) emit('draw', undefined, replay);
        else emit('draw');
        return;
    }
    const origin = await dispenseTicket(button);
    if (origin && replay) emit('draw', origin, replay);
    else if (origin) emit('draw', origin);
}

onBeforeUnmount(() => animation?.cancel());
</script>

<template>
    <button class="box-office" type="button" :disabled="disabled" :aria-label="label" :title="label"
        :class="{ 'is-printing': printing, 'is-dispensed': dispensed }"
        @pointerenter="resetTicket" @click="draw">
        <span class="box-office__robot" aria-hidden="true">
            <span class="box-office__ears"></span>
            <span class="box-office__display"></span>
            <span class="box-office__slot">
                <span ref="paper" class="box-office__ticket"></span>
            </span>
        </span>
    </button>
</template>

<style scoped>
.box-office {
    --ticket-face: #ecd9b7;
    --ticket-paper: #a43c38;
    --ticket-ink: #472c26;
    position: relative;
    isolation: isolate;
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--r-xs);
    background: transparent;
    color: var(--ticket-ink);
    cursor: pointer;
    touch-action: manipulation;
}

.box-office::before {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
    background: var(--ticket-face);
    mask-image:
        radial-gradient(circle at 0 11px, transparent 2.5px, #000 3px),
        radial-gradient(circle at 100% 11px, transparent 2.5px, #000 3px),
        radial-gradient(circle at 0 calc(100% - 11px), transparent 2.5px, #000 3px),
        radial-gradient(circle at 100% calc(100% - 11px), transparent 2.5px, #000 3px);
    mask-composite: intersect;
}

.box-office:disabled { opacity: .5; cursor: not-allowed; }
.box-office:focus-visible { outline: 2px solid var(--sand-ivory); outline-offset: 3px; }
.box-office.is-printing { z-index: var(--z-base); }

.box-office__robot {
    --mouth-top: 15px;
    position: absolute;
    z-index: 1;
    top: 11px;
    left: 10px;
    width: 24px;
    height: 22px;
    border: 1px solid currentColor;
    border-radius: var(--r-xs);
    background: var(--ticket-face);
}

.box-office__robot::before {
    content: "";
    position: absolute;
    top: -6px;
    left: 50%;
    width: 4px;
    height: 6px;
    translate: -50% 0;
    background:
        radial-gradient(circle at 50% 1.5px, currentColor 1.2px, transparent 1.5px),
        linear-gradient(currentColor 0 0) center bottom / 1px 4px no-repeat;
}

.box-office__robot::after {
    content: "";
    position: absolute;
    inset: var(--mouth-top) 3px auto;
    height: 3px;
    border-radius: 1px;
    background: currentColor;
}

.box-office__ears {
    position: absolute;
    top: 7px;
    left: -4px;
    width: 3px;
    height: 7px;
    border-radius: 1px;
    background: currentColor;
    box-shadow: 27px 0 currentColor;
}

.box-office__display {
    display: grid;
    place-items: center;
    position: absolute;
    inset: 2px 2px auto;
    height: 12px;
    overflow: hidden;
    border: 1px solid #6d4d33;
    border-radius: 3px;
    background: #2a2018;
    color: var(--display-symbol, #d5a567);
}

.box-office__display::before {
    content: "?";
    position: relative;
    z-index: 1;
    font: 700 9px/1 ui-monospace, monospace;
}

.box-office__display::after {
    content: "";
    position: absolute;
    inset: 0 0 auto;
    height: 1px;
    background: #d5a567;
    opacity: 0;
}

@keyframes box-office-display-scan {
    0% { opacity: 0; transform: translateY(0); }
    25% { opacity: .55; }
    100% { opacity: 0; transform: translateY(9px); }
}

.box-office__slot {
    position: absolute;
    z-index: 1;
    top: calc(var(--mouth-top) + 1px);
    left: 50%;
    translate: -50% 0;
    width: 12px;
    height: 44px;
    overflow: hidden;
    pointer-events: none;
}

.box-office__ticket {
    display: block;
    height: 19px;
    padding: var(--sp-1) 3px 0;
    border-radius: 1px;
    background: var(--ticket-paper);
    color: #fff0d2;
    transform: translateY(-100%);
    transition: transform 155ms cubic-bezier(.2, .75, .25, 1);
}

.box-office__ticket::before {
    content: "";
    display: block;
    height: 1px;
    background: currentColor;
    box-shadow: 0 3px currentColor, 0 6px currentColor;
}

.box-office:not(:disabled):focus-visible .box-office__ticket,
.box-office.is-printing .box-office__ticket { transform: translateY(-7px); transition: none; }
.box-office.is-dispensed .box-office__ticket { opacity: 0; }

.box-office:not(:disabled):focus-visible,
.box-office.is-printing { --display-symbol: #ffdc97; }

@media (hover: hover) and (pointer: fine) {
    .box-office:not(:disabled):hover {
        --ticket-face: #f3e0c1;
        --display-symbol: #ffdc97;
        z-index: var(--z-base);
    }
    .box-office:not(:disabled):hover .box-office__ticket { transform: translateY(-7px); }
}

@media (prefers-reduced-motion: no-preference) {
    html:not(.low-performance-mode) .box-office.is-printing .box-office__display::after {
        animation: box-office-display-scan 155ms linear;
    }
}
@media (prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine) {
    html:not(.low-performance-mode) .box-office:not(:disabled):hover .box-office__display::after {
        animation: box-office-display-scan 155ms linear;
    }
}

html.low-performance-mode .box-office__ticket { transition: none; }
@media (prefers-reduced-motion: reduce) {
    .box-office__ticket { transition: none; }
}
</style>
