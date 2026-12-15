<template>
  <section class="object-palette object-catalogue" ref="palette" role="region" aria-label="Object palette">
    <div class="object-catalogue-main">
      <p class="object-catalogue-hint">Choose a type, then place it by clicking in a Zone or on a Route.</p>
      <div class="object-catalogue-columns" :class="{ 'show-types': showTypes }">
        <div class="object-catalogue-categories" role="group" aria-label="Object categories">
          <p class="object-catalogue-label">Category</p>
          <UButton v-for="group in groups" :key="group.family" type="button" color="neutral"
            :variant="activeFamily === group.family ? 'soft' : 'ghost'" :icon="group.icon"
            :aria-pressed="activeFamily === group.family" class="object-palette-category-button"
            :data-tutorial-family="group.family"
            @click="chooseFamily(group.family)">{{ group.label }}</UButton>
        </div>
        <div class="object-palette-items" role="group" :aria-label="activeGroup.label">
          <UButton class="object-catalogue-back" type="button" color="neutral" variant="ghost" icon="i-lucide-chevron-left" @click="showCategories">Categories</UButton>
          <p class="object-catalogue-label">Type</p>
          <UButton v-for="type in activeGroup.types" :key="type.value" type="button" color="neutral" :variant="props.activeType === type.value ? 'soft' : 'ghost'"
            :aria-pressed="props.activeType === type.value"
            class="object-palette-button object-catalogue-type" :disabled="props.saving" :aria-label="`Add ${type.label}`"
            :data-tutorial-add="type.value"
            @click="emit('add-object', type.value)">
            <span class="object-mark" aria-hidden="true">{{ catalogueMarks[type.value] }}</span>
            <span class="object-catalogue-type-copy">
              <span class="object-catalogue-type-name">{{ type.label }}</span>
              <span class="object-catalogue-description">{{ descriptions[type.value] }}</span>
            </span>
          </UButton>
        </div>
      </div>
    </div>
    <aside class="object-catalogue-actions" aria-label="Map creation actions">
      <section class="object-catalogue-orbits" aria-label="Orbit creation">
        <p class="object-catalogue-label">Orbits</p>
        <UButton class="object-palette-orbit" color="neutral" variant="outline" icon="i-lucide-orbit" type="button" aria-label="Add orbit" data-tutorial-add="orbit" :disabled="props.saving" @click="emit('add-orbit')">Add Orbit</UButton>
      </section>
      <slot name="cluster" />
    </aside>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { catalogueTypes, type CatalogueSubtype, type ObjectFamily } from '../domain/workspace'
import { catalogueMarks } from '../utils/catalogue-marks'

const props = defineProps<{ activeFamily?: ObjectFamily; activeType?: CatalogueSubtype | null; saving: boolean }>()
const emit = defineEmits<{
  'update:activeFamily': [family: ObjectFamily]
  'add-object': [subtype: CatalogueSubtype]
  'add-orbit': []
}>()
const groups = ([
  { family: 'CelestialBody', label: 'Celestial bodies', icon: 'i-lucide-sun' },
  { family: 'SmallBody/Field', label: 'Small bodies and fields', icon: 'i-lucide-circle-dot' },
  { family: 'Installation', label: 'Installations', icon: 'i-lucide-building-2' },
  { family: 'Vessel', label: 'Vessels', icon: 'i-lucide-rocket' },
  { family: 'JumpPoint', label: 'Jump Points', icon: 'i-lucide-waypoints' },
  { family: 'Phenomenon', label: 'Phenomena', icon: 'i-lucide-sparkles' },
  { family: 'Other', label: 'Other', icon: 'i-lucide-shapes' },
] satisfies Array<{ family: ObjectFamily; label: string; icon: string }>).map(group => ({
  ...group, types: catalogueTypes.filter(type => type.family === group.family),
}))
const descriptions: Record<CatalogueSubtype, string> = {
  star: 'Stellar object', planet: 'World to explore', moon: 'Natural satellite',
  asteroid: 'Small rocky body', belt: 'Collection of small bodies',
  station: 'Space installation', base: 'Local installation', colony: 'Settlement',
  vessel: 'Spacecraft', derelict: 'Abandoned vessel', 'jump-point': 'Route departure or arrival',
  anomaly: 'Unusual phenomenon', nebula: 'Interstellar cloud', hazard: 'Environmental threat', other: 'Custom object type',
}
const localActiveFamily = ref(groups[0]!.family)
const activeFamily = computed({
  get: () => props.activeFamily ?? localActiveFamily.value,
  set: (family: ObjectFamily) => {
    if (props.activeFamily === undefined) localActiveFamily.value = family
    emit('update:activeFamily', family)
  },
})
const activeGroup = computed(() => groups.find(group => group.family === activeFamily.value)!)
const palette = ref<HTMLElement | null>(null)
const showTypes = ref(Boolean(props.activeType))
onMounted(() => {
  const group = catalogueTypes.find(type => type.value === props.activeType)
  if (group) activeFamily.value = group.family
})

async function chooseFamily(family: ObjectFamily) {
  activeFamily.value = family
  showTypes.value = true
  await nextTick()
  if (palette.value?.querySelector<HTMLElement>('.object-catalogue-back')?.offsetWidth) {
    palette.value.querySelector<HTMLButtonElement>('.object-catalogue-type:not(:disabled)')?.focus()
  }
}

async function showCategories() {
  showTypes.value = false
  await nextTick()
  palette.value?.querySelector<HTMLButtonElement>('.object-palette-category-button[aria-pressed="true"]')?.focus()
}
</script>

<style>
/* Cluster and annotation actions share the palette surface, but not its catalogue layout. */
.object-palette { margin: 0; padding: 0.6rem; color: var(--text-primary); }
.object-palette button:not(:disabled):not([aria-disabled="true"]) { cursor: pointer; }
.object-palette-controls { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.object-palette:not(.object-catalogue) { border-top: 1px solid var(--line-soft); }
.object-catalogue { padding: 0; }
.object-catalogue-actions { display: flex; flex-wrap: wrap; border-top: 1px solid var(--line-soft); }
.object-catalogue-orbits, .object-catalogue-actions .object-palette { padding: .6rem .75rem; }
.object-catalogue-actions .object-palette { border-top: 0; border-left: 1px solid var(--line-soft); flex: 1; }
.object-catalogue-actions .object-catalogue-label { margin-bottom: .35rem; }
.object-catalogue-columns { display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.4fr); }
.object-catalogue-categories { display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; padding: 0.75rem 0.5rem; border-right: 1px solid var(--line-soft); }
.object-catalogue .object-palette-category-button { justify-content: flex-start; min-height: 2.5rem; padding: 0.5rem; text-align: left; white-space: normal; }
.object-catalogue .object-palette-category-button[aria-pressed="true"] { color: var(--accent); background: var(--accent-soft); }
.object-catalogue .object-palette-items { display: flex; flex-direction: column; align-items: stretch; gap: 0.5rem; min-width: 0; padding: 0.75rem; }
.object-catalogue-label { margin: 0; color: var(--text-muted); font-size: 0.7rem; letter-spacing: 0.07em; text-transform: uppercase; }
.object-catalogue .object-catalogue-type { justify-content: flex-start; gap: 0.7rem; min-height: 3.5rem; padding: 0.65rem; text-align: left; white-space: normal; }
.object-catalogue .object-mark { flex: 0 0 auto; color: var(--accent); }
.object-catalogue-type-copy { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
.object-catalogue-type-name { font-weight: 600; }
.object-catalogue-description { color: var(--text-muted); font-size: 0.75rem; font-weight: 400; }
.object-catalogue-hint { display: flex; align-items: center; gap: 0.4rem; margin: 0; padding: 0.65rem 0.75rem; border-bottom: 1px solid var(--line-soft); color: var(--text-secondary); font-size: 0.8125rem; }
.object-catalogue .object-catalogue-back { display: none; }
@media (max-width: 420px) {
  .object-catalogue-columns { display: block; }
  .object-catalogue-categories { border-right: 0; }
  .object-catalogue-columns:not(.show-types) .object-palette-items,
  .object-catalogue-columns.show-types .object-catalogue-categories { display: none; }
  .object-catalogue .object-catalogue-back { display: inline-flex; align-self: flex-start; }
}
@media (pointer: coarse) {
  .object-catalogue button,
  .object-catalogue .object-palette-category-button { min-height: var(--control-size); }
}
</style>
