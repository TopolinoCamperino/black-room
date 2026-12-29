<script setup lang="ts">
import type { CineClubWatchedFilm } from '../../data/repositories/cineclub-repository';
import { formatCineClubRating } from './cineclub-format';
import { useCineClubI18n } from './use-cineclub-i18n';

defineProps<{ ranking: CineClubWatchedFilm[]; failed: boolean; membersFailed: boolean }>();
const emit = defineEmits<{ openRatings: [tmdbId: number]; retry: [] }>();
const t = useCineClubI18n();
</script>

<template>
    <div id="cineclub-statistics-panel" class="club-statistics-page">
        <h2>{{ t('statistics', 'Statistiche') }}</h2>
        <div class="club-statistics-metrics"><slot /></div>
        <div v-if="membersFailed" class="cineclub-collection-message" role="alert">
            <p>{{ t('membersError', 'Impossibile caricare i membri del club. Riprova.') }}</p>
            <button class="btn-secondary" type="button" @click="emit('retry')">{{ t('retry', 'Riprova') }}</button>
        </div>
        <section class="club-statistics-ranking" aria-labelledby="club-ranking-title">
            <h3 id="club-ranking-title" class="club-ranking-title">{{ t('homeCarousel.ranking', 'Classifica generale') }}</h3>
            <p class="club-ranking-description">{{ t('homeCarousel.rankingDescription', 'Tutti i film valutati dal club, per voto medio.') }}</p>
            <div v-if="failed" class="cineclub-collection-message" role="alert">
                <p>{{ t('watchedError', 'Impossibile caricare i film visti.') }}</p>
                <button class="btn-secondary" type="button" @click="emit('retry')">{{ t('retry', 'Riprova') }}</button>
            </div>
            <ol v-else-if="ranking.length" class="cineclub-top-films-list">
                <li v-for="(film, index) in ranking" :key="film.tmdbId">
                    <button class="cineclub-top-film-item" type="button" @click="emit('openRatings', film.tmdbId)">
                        <span class="film-rank">{{ index + 1 }}.</span><span class="film-title">{{ film.title }}</span>
                        <span class="film-votes">{{ formatCineClubRating(film.avgRating) }}<i class="fas fa-star" aria-hidden="true"></i>
                            <span class="film-votes-count">{{ t('ratingCount', '{count} voti', { count: film.ratingCount }) }}</span>
                        </span>
                    </button>
                </li>
            </ol>
            <p v-else class="club-ranking-description" role="status">{{ t('homeCarousel.noRatings', 'I film valutati dal club compariranno qui.') }}</p>
        </section>
    </div>
</template>

<style scoped>
.club-statistics-page > h2 { margin: 0 0 var(--sp-4); font: var(--title-page); }
.club-statistics-metrics, .club-statistics-ranking { border: 1px solid var(--ticket-line); border-radius: var(--r-md); background: var(--ticket-panel); }
.club-statistics-metrics { padding: clamp(6px, 2vw, 18px); }
.club-statistics-metrics :deep(dd) { font-size: clamp(1.75rem, 4vw, 3rem); }
.club-statistics-ranking { margin-top: var(--sp-4); padding: clamp(12px, 3vw, 24px); }
.club-ranking-title { margin: 0 0 var(--sp-1); font: 400 28px/1.1 var(--font-editorial); }
.club-ranking-description { margin: 0 0 var(--sp-3); color: var(--text-secondary); }
.cineclub-top-films-list { max-height: none; }
.cineclub-top-film-item { min-height: 56px; padding-inline: var(--sp-2); }
.cineclub-top-film-item .film-votes { flex: 0 0 76px; font-variant-numeric: tabular-nums; }
</style>
