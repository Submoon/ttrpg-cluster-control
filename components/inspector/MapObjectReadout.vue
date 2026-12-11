<template>
  <div class="entity-inspector-readout" aria-label="Object details">
    <section class="entity-inspector-section" aria-label="Player text">
      <h3>Player description</h3>
      <p class="entity-inspector-prose">{{ object.playerText || 'No player description.' }}</p>
    </section>
    <section class="entity-inspector-section" aria-label="GM notes">
      <h3 class="flex flex-wrap items-center gap-2">GM notes <span class="entity-inspector-private"><UIcon name="i-lucide-lock-keyhole" aria-hidden="true" />Always private</span></h3>
      <p class="entity-inspector-prose">{{ object.description || 'No GM notes.' }}</p>
    </section>
    <section v-if="facts.length" class="entity-inspector-section" aria-label="Object properties">
      <h3>Properties</h3>
      <dl class="entity-inspector-facts">
        <div v-for="fact in facts" :key="fact.id">
          <dt>{{ fact.name }}</dt>
          <dd>{{ fact.value }} <span v-if="fact.private" class="entity-inspector-private"><UIcon name="i-lucide-lock-keyhole" aria-hidden="true" />Private</span></dd>
        </div>
      </dl>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { isCustomFieldApplicableToObject, nativePlayerFieldIds, type CatalogueObject, type ObjectFieldSettings } from '../../domain/workspace'
const { object, settings } = defineProps<{ object: CatalogueObject; settings: ObjectFieldSettings }>()
const facts = computed(() => {
  const rows: Array<{ id: string; name: string; value: string; private: boolean }> = []
  const add = (id: string, name: string, value: unknown, shared: boolean) => rows.push({
    id, name, value: value === undefined || value === null || value === '' ? 'Not recorded' : typeof value === 'boolean' ? value ? 'Yes' : 'No' : String(value),
    private: !shared || object.playerFieldMasks.includes(id),
  })
  if (object.family === 'CelestialBody' && ['planet', 'moon'].includes(object.subtype)) {
    add(nativePlayerFieldIds.atmosphere, 'Atmosphere', object.atmosphere, settings.nativePlayerSharing.atmosphere)
  }
  if (object.family === 'Installation') add(nativePlayerFieldIds.portClass, 'Port class', object.portClass, settings.nativePlayerSharing.portClass)
  for (const field of settings.customFields) {
    if (isCustomFieldApplicableToObject(field, object)) add(field.id, field.name, object.customFieldValues?.[field.id], field.playerShared)
  }
  return rows
})
</script>
