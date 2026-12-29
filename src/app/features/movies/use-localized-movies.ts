import { computed, shallowRef, watch } from 'vue';
import type { MovieMetadataLoader, MovieMetadataPatch, MovieSummary } from './movie.contract';

/** Traduce solo i metadati richiesti dalla vista, senza modificare dati personali o ordine. */
export function useLocalizedMovies(
    getMovies: () => MovieSummary[],
    getLanguage: () => string,
    getLoader: () => MovieMetadataLoader | undefined
) {
    const metadata = shallowRef(new Map<string, MovieMetadataPatch>());
    const language = computed(() => getLanguage() === 'en' ? 'en' : 'it');
    const localizedMovies = computed(() => getMovies().map(movie => {
        const patch = metadata.value.get(`${language.value}:${movie.id}`)
            ?? metadata.value.get(`${language.value === 'en' ? 'it' : 'en'}:${movie.id}`);
        return patch ? { ...movie, ...patch } : movie;
    }));

    watch(
        [() => `${language.value}:${getMovies().map(movie => movie.id).join(',')}`, getLoader],
        async (_next, _previous, onCleanup) => {
            const loader = getLoader();
            const locale = language.value;
            const missing = [...new Map(getMovies().map(movie => [String(movie.id), movie])).values()]
                .filter(movie => !metadata.value.has(`${locale}:${movie.id}`));
            if (!loader || missing.length === 0) return;
            let cancelled = false;
            onCleanup(() => { cancelled = true; });
            try {
                const patches = await loader(missing, locale);
                if (cancelled) return;
                const requestedIds = new Set(missing.map(movie => String(movie.id)));
                const updated = new Map(metadata.value);
                for (const patch of patches) {
                    if (requestedIds.has(String(patch.id))) updated.set(`${locale}:${patch.id}`, patch);
                }
                metadata.value = updated;
            } catch (cause) {
                if (!cancelled) console.warn('Movie localization unavailable:', cause);
            }
        },
        { immediate: true }
    );

    return localizedMovies;
}
