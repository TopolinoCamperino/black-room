import { createApp, h, onMounted, onUnmounted, reactive, ref } from 'vue';
import CollectionSort from '../../components/CollectionSort.vue';
import { legacyI18n, translate } from '../movies/movie-format';

export const homeFilterDefaults = {
    movies: 'popularity.desc',
    directors: 'popularity',
    era: 'all'
};

const directorKeys = 'home.sections.topDirectors.filters';

export function mountHomeFilters(onMoviesChange: (value: string) => void, onDirectorsChange: () => void) {
    const values = reactive({ ...homeFilterDefaults });

    function mount(id: string, field: keyof typeof values, label: string, options: Record<string, string>, onChange: (value: string) => void): void {
        const host = document.getElementById(`${id}-host`);
        if (!host) return;

        createApp({
            setup() {
                const i18n = legacyI18n();
                const revision = ref(0);
                const updateLanguage = () => { revision.value++; };
                onMounted(() => i18n?.addListener?.(updateLanguage));
                onUnmounted(() => i18n?.removeListener?.(updateLanguage));
                return () => {
                    void revision.value;
                    return h(CollectionSort, {
                        id,
                        label: translate(label, label),
                        modelValue: values[field],
                        options: Object.entries(options).map(([value, key]) => ({ value, label: translate(key, key) })),
                        'onUpdate:modelValue': (value: string) => {
                            if (value === values[field]) return;
                            values[field] = value;
                            onChange(value);
                        }
                    });
                };
            }
        }).mount(host);
    }

    mount('movies-sort', 'movies', 'home.sortBy', {
        'popularity.desc': 'home.sort.popularity',
        'release_date.desc': 'home.sort.releaseDateDesc',
        'release_date.asc': 'home.sort.releaseDateAsc'
    }, onMoviesChange);
    mount('directors-sort', 'directors', `${directorKeys}.sortBy`, {
        popularity: `${directorKeys}.popularity`,
        alphabetical: `${directorKeys}.alphabetical`,
        recent: `${directorKeys}.recent`,
        classic: `${directorKeys}.classic`
    }, onDirectorsChange);
    mount('directors-era', 'era', `${directorKeys}.era`, {
        all: `${directorKeys}.allEras`,
        silent: `${directorKeys}.silent`,
        golden: `${directorKeys}.golden`,
        'new-wave': `${directorKeys}.newWave`,
        modern: `${directorKeys}.modern`,
        contemporary: `${directorKeys}.contemporary`
    }, onDirectorsChange);

    return values;
}
