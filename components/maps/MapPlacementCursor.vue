<template>
  <div v-if="position" class="map-placement-cursor" aria-hidden="true"
    :class="{ 'flips-left': position.flipLeft, 'flips-up': position.flipUp }"
    :style="{ left: `${position.x}px`, top: `${position.y}px` }">
    <UIcon v-if="type.kind === 'orbit'" name="i-lucide-orbit" />
    <span v-else class="object-mark">{{ catalogueMarks[type.subtype] }}</span>
    <span>{{ label }}<small v-if="type.kind === 'orbit'">{{ sizing ? 'Click to finish · Esc to cancel' : 'Click an object or empty point' }}</small></span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { catalogueTypes } from '../../domain/workspace'
import type { SystemCreationType } from '../../composables/editor-workflows/types'
import { catalogueMarks } from '../../utils/catalogue-marks'

const { type, position, sizing } = defineProps<{
  type: SystemCreationType
  position: { x: number; y: number; flipLeft: boolean; flipUp: boolean } | null
  sizing: boolean
}>()
const label = computed(() => type.kind === 'orbit' ? 'Orbit' : catalogueTypes.find(item => item.value === type.subtype)?.label ?? 'Object')
</script>

<style scoped>
.map-placement-cursor { position: absolute; z-index: 20; display: flex; align-items: center; gap: 0.45rem; max-width: 13rem; padding: 0.4rem 0.55rem; border: 1px solid var(--accent); border-radius: 0.3rem; background: var(--panel-bg); color: var(--text-primary); font-size: 0.8rem; box-shadow: 0 2px 6px rgb(0 0 0 / 15%); pointer-events: none; transform: translate(18px, 18px); }
.map-placement-cursor .object-mark { color: var(--accent); }
.map-placement-cursor small { display: block; color: var(--text-muted); font-size: 0.7rem; }
.map-placement-cursor.flips-left { transform: translate(calc(-100% - 18px), 18px); }
.map-placement-cursor.flips-up { transform: translate(18px, calc(-100% - 18px)); }
.map-placement-cursor.flips-left.flips-up { transform: translate(calc(-100% - 18px), calc(-100% - 18px)); }
</style>
