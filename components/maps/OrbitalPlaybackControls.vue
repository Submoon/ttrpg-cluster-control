<template>
  <div class="orbital-playback-controls" role="group" aria-label="Orbital animation">
    <UButton
      color="neutral"
      variant="outline"
      size="xs"
      :icon="props.playing ? 'i-lucide-pause' : 'i-lucide-play'"
      :aria-describedby="props.unavailable ? noticeId : undefined"
      :disabled="!props.canPlay"
      @click="emit('toggle')"
    >{{ props.playing ? 'Pause orbital animation' : 'Play orbital animation' }}</UButton>
    <USelect
      v-if="props.hasMotion"
      :model-value="props.speed"
      :items="speedOptions"
      :disabled="!props.canPlay"
      color="neutral"
      variant="outline"
      size="xs"
      icon="i-lucide-gauge"
      :content="{ side: 'top' }"
      aria-label="Orbital animation speed"
      title="Orbital animation speed"
      @update:model-value="emit('update:speed', $event)"
    />
    <UButton
      v-if="props.hasMotion"
      color="neutral"
      variant="outline"
      size="xs"
      icon="i-lucide-rotate-ccw"
      :aria-label="props.resetLabel"
      :title="props.resetLabel"
      :disabled="!props.canReset"
      @click="emit('reset')"
    />
    <span v-if="props.unavailable" :id="noticeId" class="orbital-playback-notice">{{ props.unavailable }}</span>
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import { orbitalPlaybackSpeeds, type OrbitalPlaybackSpeed } from '../../composables/useOrbitalPlayback'

const props = withDefaults(defineProps<{
  playing: boolean
  speed: OrbitalPlaybackSpeed
  hasMotion: boolean
  canPlay: boolean
  canReset: boolean
  unavailable: string
  resetLabel?: string
}>(), { resetLabel: 'Restore published positions' })

const emit = defineEmits<{ toggle: []; reset: []; 'update:speed': [speed: OrbitalPlaybackSpeed] }>()
const speedOptions = orbitalPlaybackSpeeds.map(value => ({ label: `${value}×`, value }))
const noticeId = useId()
</script>

<style scoped>
.orbital-playback-controls {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: .25rem;
}

.orbital-playback-notice {
  flex-basis: 100%;
  min-width: 0;
  overflow-wrap: anywhere;
  margin-inline: .2rem;
  color: var(--ui-text-muted);
  font-size: .75rem;
  text-align: center;
}
</style>
