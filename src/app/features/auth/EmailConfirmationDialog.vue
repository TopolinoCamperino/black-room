<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { activateModalAccessibility, deactivateModalAccessibility, isTopModalAccessibility } from '../../../js/utils/modal-accessibility.js';
import { translate } from '../movies/movie-format';

defineProps<{ email: string }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLElement | null>(null);
const t = (key: string, fallback: string): string => translate(key, fallback);

function onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !isTopModalAccessibility(dialog.value)) return;
    event.preventDefault();
    event.stopPropagation();
    emit('close');
}

onMounted(async () => {
    document.addEventListener('keydown', onKeydown);
    await nextTick();
    activateModalAccessibility(dialog.value, '#email-confirmation-close');
});
onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKeydown);
    deactivateModalAccessibility(dialog.value);
});
</script>

<template>
    <Teleport to="body">
        <div class="email-confirmation-overlay" @click.self="emit('close')">
            <section id="email-confirmation-dialog" ref="dialog" class="email-confirmation-dialog" role="dialog"
                aria-modal="true" aria-labelledby="email-confirmation-title" aria-describedby="email-confirmation-copy"
                tabindex="-1">
                <div class="email-confirmation-mark" aria-hidden="true"><i class="fas fa-envelope-open-text"></i></div>
                <h2 id="email-confirmation-title">{{ t('auth.emailConfirmationSent', 'Email di conferma inviata') }}</h2>
                <p id="email-confirmation-copy">{{ t('auth.emailConfirmationBody', 'Abbiamo inviato un link di verifica a:') }}</p>
                <p class="email-confirmation-address">{{ email }}</p>
                <p class="email-confirmation-next-step">{{ t('auth.emailConfirmationNextStep', 'Aprilo per confermare l’indirizzo, poi torna qui per accedere.') }}</p>
                <button id="email-confirmation-close" class="btn-primary email-confirmation-close" type="button" @click="emit('close')">
                    {{ t('auth.emailConfirmationClose', 'Ho capito') }}
                </button>
            </section>
        </div>
    </Teleport>
</template>

<style scoped>
.email-confirmation-overlay {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    display: grid;
    place-items: center;
    overflow-y: auto;
    padding: var(--sp-5);
    background: rgb(2 10 13 / .84);
}

.email-confirmation-dialog {
    width: min(100%, 460px);
    padding: clamp(24px, 6vw, 40px);
    border: 1px solid var(--border-2);
    border-radius: var(--r-lg);
    background: var(--bg-2);
    color: var(--text-1);
    box-shadow: var(--shadow-3);
    text-align: center;
}

.email-confirmation-mark {
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    margin: 0 auto var(--sp-4);
    border: 1px solid rgba(var(--sand-rgb), .38);
    border-radius: 50%;
    color: var(--sand);
    background: rgba(var(--sand-rgb), .1);
    font-size: var(--fs-lg);
}

.email-confirmation-dialog h2 {
    margin: 0 0 var(--sp-3);
    color: var(--text-1);
    font: 600 clamp(1.45rem, 5vw, 1.8rem)/1.2 var(--font-display);
    text-wrap: balance;
}

.email-confirmation-dialog p {
    margin: 0;
    color: var(--text-2);
    line-height: 1.6;
    overflow-wrap: anywhere;
}

.email-confirmation-dialog .email-confirmation-address {
    margin: var(--sp-2) 0 var(--sp-4);
    color: var(--sand-soft);
    font-weight: 800;
}

.email-confirmation-close {
    min-width: 136px;
    min-height: 44px;
    margin-top: var(--sp-5);
}

.email-confirmation-dialog :focus-visible {
    outline: 2px solid var(--sand);
    outline-offset: 4px;
}

@media (max-width: 480px) {
    .email-confirmation-overlay { padding: var(--sp-4); }
    .email-confirmation-dialog { border-radius: var(--r-lg); }
}
</style>
