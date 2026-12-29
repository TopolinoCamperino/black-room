<script setup lang="ts" generic="Value extends string">
import { computed, nextTick, ref } from 'vue';

const props = defineProps<{
    id: string;
    label: string;
    modelValue: Value;
    options: { value: Value; label: string }[];
}>();
const emit = defineEmits<{ 'update:modelValue': [value: Value] }>();

const open = ref(false);
const trigger = ref<HTMLButtonElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const selectedLabel = computed(() => props.options.find(option => option.value === props.modelValue)?.label ?? '');

function close(restoreFocus = false): void {
    open.value = false;
    if (restoreFocus) trigger.value?.focus();
}

async function toggle(): Promise<void> {
    if (open.value) {
        close(true);
        return;
    }
    open.value = true;
    await nextTick();
    (panel.value?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
        ?? panel.value?.querySelector('button'))?.focus();
}

function onFocusOut(event: FocusEvent): void {
    if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) close();
}

function onKeydown(event: KeyboardEvent): void {
    if (!open.value) return;
    if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        close(true);
        return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const buttons = Array.from(panel.value?.querySelectorAll('button') ?? []);
    if (!buttons.length) return;
    event.preventDefault();
    const current = buttons.findIndex(button => button === document.activeElement);
    const next = event.key === 'ArrowDown' ? current + 1 : current < 0 ? buttons.length - 1 : current - 1;
    buttons[(next + buttons.length) % buttons.length].focus();
}

function select(value: Value): void {
    emit('update:modelValue', value);
    close(true);
}
</script>

<template>
    <div class="collection-sort" @focusout="onFocusOut" @keydown="onKeydown">
        <button :id="id" ref="trigger" class="collection-sort-trigger" type="button"
            :aria-expanded="open" :aria-controls="`${id}-options`" :aria-label="`${label} ${selectedLabel}`"
            :title="selectedLabel" @click="toggle">
            <span class="collection-sort-label">{{ label }}</span>
            <span class="collection-sort-value">{{ selectedLabel }}</span>
            <i class="fas fa-chevron-down" aria-hidden="true"></i>
        </button>
        <div v-show="open" :id="`${id}-options`" ref="panel" class="collection-sort-options" role="group" :aria-label="label">
            <button v-for="option in options" :key="option.value" type="button"
                class="collection-sort-option" :data-value="option.value"
                :aria-pressed="option.value === modelValue" @click="select(option.value)">
                <span>{{ option.label }}</span>
                <i v-if="option.value === modelValue" class="fas fa-check" aria-hidden="true"></i>
            </button>
        </div>
    </div>
</template>
