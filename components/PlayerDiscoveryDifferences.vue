<template>
  <section :aria-label="props.title" class="grid min-w-0 content-start gap-4">
    <header class="sticky top-0 z-10 grid gap-2 bg-default pb-2">
      <h3 class="m-0 text-sm font-semibold">{{ props.title }}</h3>
      <div v-if="groups.length > 1" class="flex flex-wrap gap-1" role="group" aria-label="Filter changes by result">
        <UButton size="xs" color="neutral" :variant="filter === 'all' ? 'soft' : 'ghost'" :aria-pressed="filter === 'all'" @click="filter = 'all'">
          All <span class="tabular-nums">{{ props.differences.length }}</span>
        </UButton>
        <UButton
          v-for="group in groups" :key="group.status"
          size="xs" color="neutral" :variant="filter === group.status ? 'soft' : 'ghost'"
          :aria-pressed="filter === group.status" @click="filter = group.status"
        >
          {{ group.label }} <span class="tabular-nums">{{ group.entries.length }}</span>
        </UButton>
      </div>
    </header>
    <p v-if="props.differences.length === 0" class="m-0 text-sm text-muted">No changes to the player view.</p>
    <section v-for="group in visibleGroups" :key="group.status" class="grid min-w-0 gap-2" :aria-label="group.label">
      <h4 class="m-0 flex items-center gap-2 text-sm font-semibold">
        <UIcon :name="group.icon" :class="group.color" aria-hidden="true" />
        {{ group.label }} <span class="tabular-nums">{{ group.entries.length }}</span>
      </h4>
      <ul class="m-0 grid list-none gap-2 p-0">
        <li v-for="entry in group.entries" :key="entry.key" class="min-w-0 rounded-md border border-default bg-default px-3 py-2.5">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 [overflow-wrap:anywhere]">
              <p class="m-0 text-sm font-semibold">{{ entry.fact.label }}</p>
              <p class="m-0 text-xs text-muted">{{ [kindLabels[entry.difference.kind], entry.fact.scope].filter(Boolean).join(' · ') }}</p>
            </div>
            <UButton
              v-if="entry.fact.location"
              color="neutral"
              variant="ghost"
              size="xs"
              class="shrink-0"
              icon="i-lucide-crosshair"
              :aria-label="`Show ${entry.fact.label} on map`"
              @click="emit('locate', entry.side, entry.fact.location)"
            >Show on map</UButton>
          </div>
          <div class="mt-2 grid grid-cols-2 gap-x-3 border-t border-default pt-2 text-xs font-semibold text-muted">
            <span>{{ props.beforeLabel }}</span>
            <span>After applying</span>
          </div>
          <div v-if="group.status !== 'changed'" class="mt-1 grid grid-cols-2 gap-x-3 text-xs">
            <span :class="group.status === 'added' ? 'text-muted' : 'font-medium'">{{ group.status === 'added' ? 'Not visible' : 'Visible' }}</span>
            <span :class="group.status === 'removed' ? 'text-muted' : 'font-medium'">{{ group.status === 'removed' ? 'Not visible' : 'Visible' }}</span>
          </div>
          <dl v-if="entry.rows.length" class="m-0 grid gap-2 pt-2 text-xs">
            <div v-for="row in entry.rows" :key="row.key" class="grid grid-cols-2 gap-x-3 gap-y-0.5 [overflow-wrap:anywhere]">
              <dt class="col-span-2 font-medium text-muted">{{ row.label }}</dt>
              <dd class="m-0 whitespace-pre-wrap" :class="row.before === undefined ? 'text-muted' : ''">{{ row.before ?? '—' }}</dd>
              <dd class="m-0 whitespace-pre-wrap" :class="row.after === undefined ? 'text-muted' : ''">{{ row.after ?? '—' }}</dd>
            </div>
          </dl>
          <p v-for="label in entry.difference.status === 'changed' ? entry.difference.reassigned : []" :key="label" class="mb-0 mt-2 text-xs">
            {{ label }} changed to another with the same name.
          </p>
          <p v-if="entry.difference.status === 'changed' && !entry.rows.length && !entry.difference.reassigned?.length" class="mb-0 mt-2 text-xs text-muted">
            Compare the two states on the map.
          </p>
        </li>
      </ul>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PlayerDifference, PlayerFact, PlayerReviewMapTarget } from '../domain/player-projection-comparison'
import { publicationPresentation } from '../utils/publication-presentation'

const props = defineProps<{ title: string; beforeLabel: string; differences: PlayerDifference[] }>()
const emit = defineEmits<{ locate: [side: 'before' | 'after', target: PlayerReviewMapTarget] }>()
const filter = ref<PlayerDifference['status'] | 'all'>('all')

const kindLabels = {
  chart: 'Chart title',
  zone: 'Zone',
  object: 'Object',
  orbit: 'Orbit',
  route: 'Jump Route',
  'route-branch': 'Route branch',
} satisfies Record<PlayerDifference['kind'], string>
const statuses = [
  { status: 'added', label: 'Appears', color: 'text-success', icon: 'i-lucide-plus-circle' },
  { status: 'changed', label: 'Changes', color: 'text-warning', icon: 'i-lucide-diff' },
  { status: 'removed', label: 'Disappears', color: 'text-error', icon: 'i-lucide-minus-circle' },
] as const

function factValues(fact?: PlayerFact) {
  const values = new Map<string, { label: string; value: string }>()
  if (!fact) return values
  if (fact.label) values.set('label', { label: 'Name', value: fact.label })
  if (fact.scope) values.set('scope', { label: 'Location', value: fact.scope })
  if (fact.disclosure) values.set('disclosure', { label: 'Visibility', value: publicationPresentation(fact.disclosure).label })
  if (fact.playerText) values.set('text', { label: 'Player text', value: fact.playerText })
  for (const field of fact.fields ?? []) values.set(`field:${field.name}`, { label: field.name, value: String(field.value) })
  for (const association of fact.associations ?? []) values.set(`association:${association.label}`, association)
  return values
}

const groups = computed(() => statuses.map(group => ({
  ...group,
  entries: props.differences.filter(difference => difference.status === group.status).map((difference) => {
    const before = factValues(difference.status === 'added' ? undefined : difference.before)
    const after = factValues(difference.status === 'removed' ? undefined : difference.after)
    const rows = [...new Set([...before.keys(), ...after.keys()])].flatMap((key) => {
      const previous = before.get(key)
      const next = after.get(key)
      if (previous?.value === next?.value || (difference.status !== 'changed' && (key === 'label' || key === 'scope'))) return []
      return [{ key, label: (next ?? previous)!.label, before: previous?.value, after: next?.value }]
    })
    const fact = difference.status === 'removed' ? difference.before : difference.after
    return {
      difference,
      key: JSON.stringify([difference.kind, fact.location, fact.label]),
      fact,
      side: difference.status === 'removed' ? 'before' as const : 'after' as const,
      rows,
    }
  }),
})).filter(group => group.entries.length > 0))

const visibleGroups = computed(() => filter.value === 'all' ? groups.value : groups.value.filter(group => group.status === filter.value))
watch(() => props.title, () => { filter.value = 'all' })
watch(groups, (next) => {
  if (!next.some(group => group.status === filter.value)) filter.value = 'all'
})
</script>
