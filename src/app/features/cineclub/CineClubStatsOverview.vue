<script setup lang="ts">
defineProps<{ metrics: { label: string; value: string | number }[] }>();
</script>

<template>
    <dl class="club-stats-overview">
        <div v-for="metric in metrics" :key="metric.label">
            <dt>{{ metric.label }}</dt>
            <dd>{{ metric.value }}</dd>
        </div>
    </dl>
</template>

<style scoped>
.club-stats-overview { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 0; padding: var(--club-metric-padding, var(--sp-3)) var(--sp-2); }
.club-stats-overview > div { display: grid; grid-template-rows: auto 1fr; gap: var(--sp-1); padding-inline: var(--sp-2); }
.club-stats-overview > div + div { border-left: 1px solid var(--border-color); }
.club-stats-overview dt { grid-row: 2; color: var(--text-secondary); font: 600 var(--club-metric-label-size, .8125rem)/1.25 var(--font-body); }
.club-stats-overview dd { grid-row: 1; margin: 0; color: var(--sand-soft); font: 400 var(--club-metric-value-size, 30px)/1 var(--font-editorial); }
</style>
