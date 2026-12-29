<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { activateModalAccessibility, deactivateModalAccessibility } from '../../../js/utils/modal-accessibility.js';
import type { CineClubFilmRatings } from '../../data/repositories/cineclub-repository';
import type { CineClubDataSource } from './cineclub.contract';
import CineClubScreeningAttendance from './CineClubScreeningAttendance.vue';
import { useCineClubI18n } from './use-cineclub-i18n';
import {
    cineClubPosterUrl,
    formatCineClubDate,
    formatCineClubRating
} from './cineclub-format';

const props = defineProps<{
    dataSource: CineClubDataSource;
    tmdbId: number;
}>();
const emit = defineEmits<{ close: [] }>();
const t = useCineClubI18n();

const data = ref<CineClubFilmRatings | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);
const posterFailed = ref(false);
const overlay = ref<HTMLElement | null>(null);

function close(): void {
    deactivateModalAccessibility(overlay.value);
    emit('close');
}

function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') close();
}

async function load(): Promise<void> {
    loading.value = true;
    error.value = null;
    try {
        data.value = await props.dataSource.getWatchedFilmRatings(props.tmdbId);
        if (!data.value) error.value = t('filmNotFound', 'Film CineClub non trovato');
    } catch (loadError) {
        error.value = loadError instanceof Error ? loadError.message : t('unknownError', 'Errore sconosciuto');
    } finally {
        loading.value = false;
    }
}

onMounted(async () => {
    activateModalAccessibility(overlay.value);
    document.addEventListener('keydown', onKeydown);
    await load();
    await nextTick();
    activateModalAccessibility(overlay.value, '.modal-close, .btn-secondary');
});
onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKeydown);
    deactivateModalAccessibility(overlay.value, { restoreFocus: false });
});
</script>

<template>
    <Teleport to="body">
        <div ref="overlay" class="cineclub-visti-modal-overlay" data-testid="cineclub-rating-modal"
            aria-hidden="true" tabindex="-1" @click.self="close">
            <div v-if="loading" class="cineclub-visti-modal cineclub-visti-modal--status" role="dialog" aria-modal="true" :aria-label="t('loadingRatings', 'Caricamento valutazioni...')">
                <div class="cineclub-stub-page">
                    <i class="fas fa-spinner fa-spin"></i>
                    <p>{{ t('loadingRatings', 'Caricamento valutazioni...') }}</p>
                    <button class="btn-secondary" type="button" @click="close">{{ t('close', 'Chiudi') }}</button>
                </div>
            </div>

            <div v-else-if="error || !data" class="cineclub-visti-modal cineclub-visti-modal--status" role="dialog" aria-modal="true" :aria-label="t('ratingsError', 'Impossibile caricare le valutazioni.')">
                <div class="cineclub-stub-page">
                    <i class="fas fa-exclamation-triangle"></i>
                    <p role="alert">{{ t('ratingsError', 'Impossibile caricare le valutazioni.') }} {{ error }}</p>
                    <button class="btn-secondary" type="button" @click="load">{{ t('retry', 'Riprova') }}</button>
                    <button class="btn-secondary" type="button" @click="close">{{ t('close', 'Chiudi') }}</button>
                </div>
            </div>

            <div v-else class="cineclub-visti-modal" role="dialog" aria-modal="true" :aria-label="dataSource.getFilmScreenings ? t('screeningParticipantsFor', 'Partecipanti · {title}', { title: data.title }) : t('ratingsFor', 'Valutazioni di {title}', { title: data.title })">
                <button class="modal-close" type="button" :aria-label="t('close', 'Chiudi')" @click="close">
                    <i class="fas fa-times"></i>
                </button>
                <div class="cineclub-visti-modal-left">
                    <img
                        v-if="cineClubPosterUrl(data.posterPath) && !posterFailed"
                        class="cineclub-visti-modal-img"
                        :src="cineClubPosterUrl(data.posterPath) ?? undefined"
                        :alt="data.title"
                        @error="posterFailed = true"
                    >
                    <div v-else class="cineclub-visti-modal-img-placeholder"><i class="fas fa-film"></i></div>
                    <div class="cineclub-visti-modal-film-info">
                        <h2 class="cineclub-visti-modal-title">{{ data.title }}</h2>
                        <p v-if="data.watchDate" class="cineclub-visti-modal-date">
                            <i class="fas fa-calendar-alt"></i> {{ formatCineClubDate(data.watchDate, true) }}
                        </p>
                        <p class="cineclub-visti-modal-avg">
                            <span v-if="data.avgRating !== null"><i class="fas fa-star" aria-hidden="true"></i> {{ formatCineClubRating(data.avgRating) }}</span>
                            <span v-else>{{ t('noRating', 'Nessuna valutazione') }}</span>
                        </p>
                    </div>
                </div>

                <div class="cineclub-visti-modal-right">
                    <CineClubScreeningAttendance v-if="dataSource.getFilmScreenings" :data-source="dataSource" :tmdb-id="tmdbId" :participants="data.participants ?? data.ratings" />
                    <template v-else>
                        <h3 class="cineclub-visti-modal-ratings-title">{{ t('ratingsTitle', 'Valutazioni ({count})', { count: data.ratings.length }) }}</h3>
                        <div class="cineclub-visti-ratings-list">
                            <p v-if="data.ratings.length === 0" class="cineclub-visti-no-ratings">
                                {{ t('noMemberRatings', 'Nessun membro ha ancora valutato questo film.') }}
                            </p>
                            <article v-for="rating in data.ratings" v-else :key="rating.userId" class="cineclub-visti-rating-row">
                                <span class="cineclub-visti-rating-avatar" aria-hidden="true">{{ rating.displayName.slice(0, 1) }}</span>
                                <div class="cineclub-visti-rating-body">
                                    <div class="cineclub-visti-rating-header">
                                        <span class="cineclub-visti-rating-name">{{ rating.displayName }}</span>
                                        <span class="cineclub-visti-rating-score"><i class="fas fa-star" aria-hidden="true"></i>{{ formatCineClubRating(rating.rating) }}</span>
                                    </div>
                                    <p v-if="rating.review" class="cineclub-visti-rating-review">“{{ rating.review }}”</p>
                                </div>
                            </article>
                        </div>
                    </template>
                </div>
            </div>
        </div>
    </Teleport>
</template>

<style scoped>
@media (max-width: 760px) {
    .cineclub-visti-modal-left { display: grid; grid-template-columns: 56px minmax(0, 1fr); align-items: start; gap: var(--sp-3); padding-inline-end: var(--sp-6); }
    .cineclub-visti-modal-film-info { margin-top: 0; overflow-wrap: anywhere; }
}
</style>
