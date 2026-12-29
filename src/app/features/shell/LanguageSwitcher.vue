<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import italyFlagUrl from '../../../assets/icons/italy.png';
import ukFlagUrl from '../../../assets/icons/united-kingdom.png';
import { legacyI18n, translate } from '../movies/movie-format';

const props = defineProps<{ onLanguageChanged?: () => void }>();
const currentLanguage = ref('it');
const label = ref('');
const languages = [
    { code: 'it', name: 'Italiano', flag: italyFlagUrl },
    { code: 'en', name: 'English', flag: ukFlagUrl }
] as const;

function synchronizeLanguage(language?: string): void {
    currentLanguage.value = language || legacyI18n()?.getCurrentLanguage?.() || 'it';
    label.value = translate('navigation.language', 'Lingua');
}

function setLanguage(language: 'it' | 'en'): void {
    if (language === currentLanguage.value) return;
    legacyI18n()?.setLanguage?.(language);
    synchronizeLanguage(language);
    props.onLanguageChanged?.();
}

onMounted(() => {
    synchronizeLanguage();
    legacyI18n()?.addListener?.(synchronizeLanguage);
});
onBeforeUnmount(() => legacyI18n()?.removeListener?.(synchronizeLanguage));
</script>

<template>
    <div class="language-switcher" role="group" :aria-label="label">
        <button v-for="language in languages" :key="language.code" class="language-btn" type="button"
            :class="{ active: currentLanguage === language.code }" :aria-pressed="currentLanguage === language.code"
            :data-lang="language.code" @click.stop="setLanguage(language.code)">
            <img :src="language.flag" alt="" class="flag-icon"><span>{{ language.name }}</span>
        </button>
    </div>
</template>
