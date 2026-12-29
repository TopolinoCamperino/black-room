import { onBeforeUnmount, onMounted, ref } from 'vue';
import { legacyI18n, translate } from '../movies/movie-format';

export function useCineClubI18n() {
    const languageVersion = ref(0);
    const update = () => { languageVersion.value += 1; };
    onMounted(() => legacyI18n()?.addListener?.(update));
    onBeforeUnmount(() => legacyI18n()?.removeListener?.(update));
    return (key: string, fallback: string, params: Record<string, unknown> = {}): string => {
        void languageVersion.value;
        return translate(`cineclub.${key}`, fallback, params)
            .replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match));
    };
}
