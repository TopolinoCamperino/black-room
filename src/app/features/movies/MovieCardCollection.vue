<script setup lang="ts">
import MovieCard from './MovieCard.vue';
import type { MovieCardRenderOptions, MovieSummary } from './movie.contract';

withDefaults(defineProps<{
    movies: MovieSummary[];
    options?: MovieCardRenderOptions;
}>(), {
    options: () => ({})
});
</script>

<template>
    <MovieCard
        v-for="(movie, index) in movies"
        :key="`${movie.id}-${index}`"
        :movie="movie"
        :index="index"
        :view-mode="options.viewMode || 'grid'"
        :show-remove-button="options.showRemoveButton || false"
        :current-list-type="options.currentListType || null"
        :show-rating="options.showRating || false"
        :show-cine-club-proposal-button="options.showCineClubProposalButton || false"
    />
</template>
