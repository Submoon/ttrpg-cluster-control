<template>
  <section class="object-palette object-catalogue" role="region" aria-label="Object palette">
    <div class="object-catalogue-main">
      <p class="object-catalogue-heading"><UIcon name="i-lucide-shapes" aria-hidden="true" /> Objects</p>
      <div class="object-catalogue-columns">
        <div class="object-catalogue-categories" role="group" aria-label="Object categories">
          <p class="object-catalogue-label">Category</p>
          <UButton v-for="group in groups" :key="group.family" type="button" color="neutral"
            :variant="activeFamily === group.family ? 'soft' : 'ghost'" :icon="group.icon"
            :aria-pressed="activeFamily === group.family" class="object-palette-category-button"
            @click="activeFamily = group.family">{{ group.label }}</UButton>
        </div>
        <div class="object-palette-items" role="group" :aria-label="activeGroup.label">
          <p class="object-catalogue-label">Type</p>
          <UButton v-for="type in activeGroup.types" :key="type.value" type="button" color="neutral" variant="outline"
            class="object-palette-button object-catalogue-type" :disabled="props.saving" :aria-label="`Add ${type.label}`"
            @click="emit('add-object', type.value)">
            <span class="object-mark" aria-hidden="true">{{ catalogueMarks[type.value] }}</span>
            <span class="object-catalogue-type-copy">
              <span class="object-catalogue-type-name">{{ type.label }}</span>
              <span class="object-catalogue-description">{{ descriptions[type.value] }}</span>
            </span>
          </UButton>
        </div>
      </div>
      <p class="object-catalogue-hint"><UIcon name="i-lucide-mouse-pointer-2" aria-hidden="true" /> Choose a type, then place it by clicking in a Zone or on a Route.</p>
    </div>
    <aside class="object-catalogue-actions" aria-label="Map creation actions">
      <section class="object-catalogue-orbits" aria-label="Orbit creation">
        <p class="object-catalogue-label">Orbits</p>
        <UButton class="object-palette-orbit" color="neutral" variant="outline" icon="i-lucide-orbit" type="button" aria-label="Add orbit" :disabled="props.saving" @click="emit('add-orbit')">Add Orbit</UButton>
      </section>
      <slot name="cluster" />
    </aside>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { catalogueTypes, type CatalogueSubtype, type ObjectFamily } from '../domain/workspace'
import { catalogueMarks } from '../utils/catalogue-marks'

const props = defineProps<{ activeFamily?: ObjectFamily; saving: boolean }>()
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
</script>

<style>
/* Cluster and annotation actions share the palette surface, but not its catalogue layout. */
.object-palette { margin: 0; padding: 0.6rem; color: var(--text-primary); }
.object-palette button:not(:disabled):not([aria-disabled="true"]) { cursor: pointer; }
.object-palette-controls { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.object-palette:not(.object-catalogue) { border-top: 1px solid var(--line-soft); }
.object-catalogue { display: grid; grid-template-columns: minmax(0, 1fr) 10rem; padding: 0; }
.object-catalogue-main { min-width: 0; }
.object-catalogue-heading { display: flex; align-items: center; gap: 0.5rem; margin: 0; padding: 0.75rem; border-bottom: 1px solid var(--line-soft); font-size: 0.875rem; font-weight: 600; }
.object-catalogue-actions { min-width: 0; border-left: 1px solid var(--line-soft); background: var(--panel-raised); }
.object-catalogue-orbits, .object-catalogue-actions .object-palette { padding: 0.75rem; }
.object-catalogue-actions .object-catalogue-label { margin-bottom: 0.5rem; }
.object-catalogue-actions .object-palette-controls { flex-direction: column; align-items: stretch; }
.object-catalogue-actions .object-palette-button, .object-catalogue-actions .object-palette-orbit { justify-content: flex-start; width: 100%; min-height: 2.5rem; white-space: normal; text-align: left; background: var(--panel-bg); }
.object-catalogue-columns { display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.4fr); }
.object-catalogue-categories { display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; padding: 0.75rem 0.5rem; border-right: 1px solid var(--line-soft); }
.object-catalogue .object-palette-category-button { justify-content: flex-start; min-height: 2.5rem; padding: 0.5rem; text-align: left; white-space: normal; }
.object-catalogue .object-palette-category-button[aria-pressed="true"] { color: var(--accent); background: var(--accent-soft); }
.object-catalogue .object-palette-items { display: flex; flex-direction: column; align-items: stretch; gap: 0.5rem; min-width: 0; padding: 0.75rem; }
.object-catalogue-label { margin: 0; color: var(--text-muted); font-size: 0.7rem; letter-spacing: 0.07em; text-transform: uppercase; }
.object-catalogue .object-catalogue-type { justify-content: flex-start; gap: 0.7rem; min-height: 3.5rem; padding: 0.65rem; text-align: left; white-space: normal; background: var(--panel-raised); }
.object-catalogue .object-mark { flex: 0 0 auto; color: var(--accent); }
.object-catalogue-type-copy { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
.object-catalogue-type-name { font-weight: 600; }
.object-catalogue-description { color: var(--text-muted); font-size: 0.75rem; font-weight: 400; }
.object-catalogue-hint { display: flex; align-items: center; gap: 0.4rem; margin: 0; padding: 0.65rem 0.75rem; border-top: 1px solid var(--line-soft); color: var(--text-muted); font-size: 0.75rem; }
@media (max-width: 600px) {
  .object-catalogue { grid-template-columns: minmax(0, 1fr); }
  .object-catalogue-actions { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); border-left: 0; border-top: 1px solid var(--line-soft); }
  .object-catalogue-actions .object-palette { border-top: 0; border-left: 1px solid var(--line-soft); }
}
@media (max-width: 480px) {
  .object-catalogue-columns { grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); }
  .object-catalogue .object-palette-items { padding: 0.6rem; }
  .object-catalogue .object-palette-category-button { font-size: 0.75rem; }
}
</style>
