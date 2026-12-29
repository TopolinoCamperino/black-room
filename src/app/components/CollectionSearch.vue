<script setup lang="ts">
import '../../styles/redesign/expandable-search.css';
import { nextTick, ref } from 'vue';

defineProps<{ inputId: string; label: string; clearLabel: string; clearId?: string }>();
const query = defineModel<string>({ required: true });
const open = ref(false);
const input = ref<HTMLInputElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);

function focusInput(): void {
    if (open.value) input.value?.focus();
}

async function toggle(): Promise<void> {
    open.value = !open.value;
    if (open.value) {
        await nextTick();
        focusInput();
    }
}

function collapse(): void { open.value = false; }

function onEscape(event: KeyboardEvent): void {
    if (!open.value) return;
    event.stopPropagation();
    collapse();
    trigger.value?.focus();
}

function onFocusOut(event: FocusEvent): void {
    if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) collapse();
}

function clear(): void {
    query.value = '';
    focusInput();
}

defineExpose({ collapse, focusInput });
</script>

<template>
    <div class="collection-search-slot">
        <div class="collection-search expandable-search" :class="{ 'expandable-search--open': open }" @focusout="onFocusOut" @keydown.esc="onEscape">
            <button ref="trigger" class="collection-search-toggle expandable-search__toggle" :class="{ active: open || query.trim() }"
                type="button" :aria-expanded="open" :aria-controls="inputId + '-panel'" :aria-label="label" :title="label" @click="toggle">
                <i class="fas fa-search" aria-hidden="true"></i>
            </button>
            <div v-show="open" :id="inputId + '-panel'" class="list-search-container">
                <input :id="inputId" ref="input" v-model="query" type="text"
                    class="list-search-input expandable-search__input" :placeholder="label" :aria-label="label">
                <button v-show="query.length > 0" :id="clearId" class="search-clear-btn" type="button" :aria-label="clearLabel" @click="clear">
                    <i class="fas fa-times" aria-hidden="true"></i>
                </button>
            </div>
        </div>
    </div>
</template>
