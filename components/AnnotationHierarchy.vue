<template>
  <nav class="grid gap-3" aria-label="Saved annotations">
    <div class="panel-heading">
      <h2 class="m-0 text-xl">Annotations</h2>
    </div>
    <AnnotationHierarchyGroup
      v-for="group in groups"
      :key="group.id"
      :name="group.name"
      :annotations="group.annotations"
      :zone-publication="group.zonePublication"
      :selection="selection"
      :disabled="disabled"
      @select="(id, toggle) => emit('select', id, group.id, toggle)"
      @context="(id, point, opener) => emit('context', id, point, opener)"
    />
    <p v-if="!groups.length" class="empty-copy m-0">No annotations yet. Use Add to draw a shape or place text.</p>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { LocalWorkspace, Point } from '../domain/workspace'
import AnnotationHierarchyGroup from './AnnotationHierarchyGroup.vue'

const props = defineProps<{ cluster: LocalWorkspace['cluster'], selectedIds: readonly string[], disabled: boolean }>()
const emit = defineEmits<{
  select: [id: string, zoneId?: string, toggle?: boolean]
  context: [id: string, point: Point, opener: HTMLElement]
}>()
const groups = computed(() => ([
  { id: undefined, name: `Jump Cluster · ${props.cluster.name}`, annotations: props.cluster.annotations, zonePublication: undefined },
  ...props.cluster.systems.map(zone => ({
    id: zone.id, name: `Zone · ${zone.name}`, annotations: zone.annotations, zonePublication: zone.publication,
  })),
].filter(group => group.annotations.length)))
const selection = computed(() => new Set(props.selectedIds))
</script>
