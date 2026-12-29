<script setup lang="ts">
import type { CineClubProposal } from '../../data/repositories/cineclub-repository';
import { useCineClubI18n } from './use-cineclub-i18n';
defineProps<{ film: CineClubProposal; pending: boolean }>();
const emit = defineEmits<{ vote: [film: CineClubProposal] }>();
const t = useCineClubI18n();
</script>
<template>
    <div class="film-card-votes">
        <button class="vote-btn vote-like" :class="{ active: film.myVote === 'like' }" type="button"
            :disabled="pending" data-vote-type="like" :data-proposal-id="film.id" :aria-pressed="film.myVote === 'like'"
            :aria-label="film.myVote === 'like' ? t('removePreference', 'Rimuovi preferenza') : t('likeFor', 'Mi piace: {title}', { title: film.title })"
            :title="t('preferences', '{count} preferenze', { count: film.votes.like })" @click.stop="emit('vote', film)">
            <i class="fas fa-thumbs-up" aria-hidden="true"></i><span>{{ film.votes.like }}</span>
            <span class="vote-tooltip" aria-hidden="true">{{ film.voters.like.join(', ') || t('noVoters', 'Nessuno') }}</span>
        </button>
    </div>
</template>
