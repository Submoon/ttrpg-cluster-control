<template>
  <div class="orbital-playback-controls" :class="{ 'is-compact': props.compact }" role="group" aria-label="Orbital animation">
    <UTooltip :text="playLabel" :disabled="!props.compact" :content="{ side: 'left' }">
      <UButton
        :class="{ 'workspace-control': props.compact }"
        color="neutral"
        variant="outline"
        size="xs"
        :icon="props.playing ? 'i-lucide-pause' : 'i-lucide-play'"
        :aria-label="props.compact ? playLabel : undefined"
        :aria-describedby="props.unavailable ? noticeId : undefined"
        :disabled="!props.canPlay"
        @click="emit('toggle')"
      ><template v-if="!props.compact">{{ playLabel }}</template></UButton>
    </UTooltip>
    <USelect
      v-if="props.hasMotion && !props.compact"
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
      :class="{ 'workspace-control': props.compact }"
      color="neutral"
      variant="outline"
      size="xs"
      icon="i-lucide-rotate-ccw"
      :aria-label="props.resetLabel"
      :title="props.resetLabel"
      :disabled="!props.canReset"
      @click="emit('reset')"
    />
    <span v-if="props.unavailable" :id="noticeId" class="orbital-playback-notice" :class="{ 'sr-only': props.compact }">{{ props.unavailable }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { orbitalPlaybackSpeeds, type OrbitalPlaybackSpeed } from '../../composables/useOrbitalPlayback'

const props = withDefaults(defineProps<{
  playing: boolean
  speed: OrbitalPlaybackSpeed
  hasMotion: boolean
  canPlay: boolean
  canReset: boolean
  unavailable: string
  resetLabel?: string
  /** Icon-only play and reset for the compact map rail; speed stays in the wide layout. */
  compact?: boolean
}>(), { resetLabel: 'Restore published positions', compact: false })

const emit = defineEmits<{ toggle: []; reset: []; 'update:speed': [speed: OrbitalPlaybackSpeed] }>()
const speedOptions = orbitalPlaybackSpeeds.map(value => ({ label: `${value}×`, value }))
const noticeId = useId()
const playLabel = computed(() => props.playing ? 'Pause orbital animation' : 'Play orbital animation')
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

.orbital-playback-controls.is-compact {
  flex-wrap: nowrap;
}

/* In the narrow map rail the icons stack; short landscape screens keep them in a row beside zoom. */
@media (max-width: 760px) {
  .orbital-playback-controls.is-compact { flex-direction: column; }
}

.orbital-playback-controls.is-compact :deep(button) {
  min-width: var(--control-size);
  justify-content: center;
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
