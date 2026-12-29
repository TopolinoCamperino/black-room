<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { CineClubUser } from '../../data/repositories/cineclub-repository';
import type { CineClubDataSource } from './cineclub.contract';
import { cineClubPosterUrl, compareCineClubMembers } from './cineclub-format';
import { useCineClubI18n } from './use-cineclub-i18n';

const props = defineProps<{ dataSource: CineClubDataSource }>();
const emit = defineEmits<{ openRatings: [tmdbId: number] }>();
const t = useCineClubI18n();

const members = ref<CineClubUser[]>([]);
const sortedMembers = computed(() => [...members.value].sort(compareCineClubMembers));
const loading = ref(true);
const error = ref<string | null>(null);
const failedPosters = ref(new Set<number>());
const collapsed = ref(new Set<string>());

function isExpanded(userId: string): boolean {
    return !collapsed.value.has(userId);
}

function toggleMember(userId: string): void {
    const next = new Set(collapsed.value);
    if (next.has(userId)) next.delete(userId);
    else next.add(userId);
    collapsed.value = next;
}

function posterUrl(path: string | null, tmdbId: number): string | null {
    return failedPosters.value.has(tmdbId) ? null : cineClubPosterUrl(path, 'w185');
}

function markPosterFailed(tmdbId: number): void {
    failedPosters.value.add(tmdbId);
}

async function load(): Promise<void> {
    loading.value = true;
    error.value = null;
    try {
        members.value = await props.dataSource.getUsers();
    } catch (loadError) {
        error.value = loadError instanceof Error ? loadError.message : t('unknownError', 'Errore sconosciuto');
    } finally {
        loading.value = false;
    }
}

defineExpose({ load });
onMounted(load);
</script>

<template>
    <div v-if="loading" class="cineclub-stub-page" data-testid="cineclub-users-loading">
        <i class="fas fa-spinner fa-spin"></i>
        <p>{{ t('loading', 'Caricamento...') }}</p>
    </div>

    <div v-else class="cineclub-utenti-container" data-testid="cineclub-users">
        <div class="cineclub-page-header">
            <h1><i class="fas fa-users" aria-hidden="true"></i> {{ t('usersTitle', 'Utenti ({count})', { count: members.length }) }}</h1>
        </div>

        <div v-if="error" class="cineclub-stub-page" data-testid="cineclub-users-error" role="alert">
            <i class="fas fa-exclamation-triangle"></i>
            <h2>{{ t('error', 'Errore') }}</h2>
            <p>{{ t('usersError', 'Impossibile caricare gli utenti del club.') }} {{ error }}</p>
            <button class="btn-secondary" type="button" @click="load">{{ t('retry', 'Riprova') }}</button>
        </div>
        <div v-else-if="members.length === 0" class="cineclub-utenti-no-members">
            <i class="fas fa-users"></i>
            <p>{{ t('noMembers', 'Nessun membro trovato.') }}</p>
        </div>
        <section v-for="member in sortedMembers" v-else :key="member.userId" class="cineclub-utenti-member">
            <button
                class="cineclub-utenti-member-name"
                type="button"
                :data-user-id="member.userId"
                :aria-expanded="isExpanded(member.userId)"
                :aria-controls="`cineclub-utenti-films-${member.userId}`"
                @click="toggleMember(member.userId)"
            >
                <i class="fas fa-user" aria-hidden="true"></i>
                <span>{{ member.displayName }}</span>
                <span v-if="member.role === 'admin'" class="cineclub-admin-badge">{{ t('admin', 'Admin') }}</span>
                <span class="cineclub-utenti-count">{{ member.films.length }}</span>
                <i class="fas fa-chevron-down cineclub-utenti-caret" aria-hidden="true"></i>
            </button>
            <div
                v-show="isExpanded(member.userId)"
                :id="`cineclub-utenti-films-${member.userId}`"
                class="cineclub-utenti-posters-row"
            >
                <span v-if="member.films.length === 0" class="cineclub-utenti-empty">{{ t('memberNoFilms', 'Nessun film visto con il club ancora.') }}</span>
                <button
                    v-for="film in member.films"
                    v-else
                    :key="film.tmdbId"
                    class="cineclub-utenti-poster-wrap"
                    type="button"
                    :data-tmdb-id="film.tmdbId"
                    :title="film.title"
                    :aria-label="film.title"
                    @click="emit('openRatings', film.tmdbId)"
                >
                    <img
                        v-if="posterUrl(film.posterPath, film.tmdbId)"
                        class="cineclub-utenti-poster"
                        :src="posterUrl(film.posterPath, film.tmdbId) ?? undefined"
                        :alt="film.title"
                        loading="lazy"
                        @error="markPosterFailed(film.tmdbId)"
                    >
                    <span v-else class="cineclub-utenti-poster-placeholder"><i class="fas fa-film" aria-hidden="true"></i></span>
                </button>
            </div>
        </section>
    </div>
</template>
