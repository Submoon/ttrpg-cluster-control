<template>
  <section :aria-label="props.title" class="grid min-w-0 content-start gap-2">
    <h3 class="m-0 text-base font-semibold">{{ props.title }}</h3>
    <p v-if="props.differences.length === 0" class="m-0 text-sm text-muted">No changes to the player view.</p>
    <ul v-else class="m-0 grid list-none gap-2 p-0">
      <li v-for="(difference, index) in props.differences" :key="index" class="rounded-md border border-default px-3 py-2">
        <p class="m-0 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span class="text-xs font-semibold" :class="status[difference.status].color">{{ status[difference.status].label }}</span>
          <strong class="text-sm">{{ kindLabels[difference.kind] }}</strong>
        </p>
        <dl class="m-0 grid gap-2 pt-1">
          <template v-for="fact in displayedFacts(difference)" :key="fact.when">
            <div class="min-w-0 text-sm [overflow-wrap:anywhere]">
              <dt class="inline font-medium">{{ fact.when ? `${fact.when} · ` : '' }}{{ fact.summary.label }}</dt>
              <dd v-if="fact.summary.scope || fact.summary.disclosure" class="m-0 text-xs text-muted">
                {{ [fact.summary.scope, fact.summary.disclosure && publicationPresentation(fact.summary.disclosure).label].filter(Boolean).join(' · ') }}
              </dd>
              <dd v-if="fact.summary.playerText" class="m-0 mt-1 whitespace-pre-wrap">{{ fact.summary.playerText }}</dd>
              <dd v-for="field in fact.summary.fields" :key="field.name" class="m-0 text-xs">
                {{ field.name }} · {{ field.value }}
              </dd>
              <dd v-for="association in fact.summary.associations" :key="association.label" class="m-0 text-xs">
                {{ association.label }} · {{ association.value }}
              </dd>
            </div>
          </template>
        </dl>
        <p v-for="label in difference.status === 'changed' ? difference.reassigned : []" :key="label" class="mb-0 mt-1 text-xs">
          {{ label }} changed to another with the same name.
        </p>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import type { PlayerDifference } from '../domain/player-projection-comparison'
import { publicationPresentation } from '../utils/publication-presentation'

const props = defineProps<{ title: string; differences: PlayerDifference[] }>()

const kindLabels = {
  chart: 'Chart title',
  zone: 'Zone',
  object: 'Object',
  orbit: 'Orbit',
  route: 'Jump Route',
  'route-branch': 'Route branch',
} satisfies Record<PlayerDifference['kind'], string>
const status = {
  added: { label: 'Added', color: 'text-success' },
  changed: { label: 'Changed', color: 'text-warning' },
  removed: { label: 'Removed', color: 'text-error' },
} satisfies Record<PlayerDifference['status'], { label: string; color: string }>

function displayedFacts(difference: PlayerDifference) {
  if (difference.status === 'added') return [{ when: '', summary: difference.after }]
  if (difference.status === 'removed') return [{ when: '', summary: difference.before }]
  return [
    { when: 'Before', summary: difference.before },
    { when: 'After', summary: difference.after },
  ]
}
</script>
