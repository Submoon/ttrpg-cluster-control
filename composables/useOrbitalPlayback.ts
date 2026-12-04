import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export const orbitalPlaybackSpeeds = [0.25, 0.5, 1, 2, 4] as const
export type OrbitalPlaybackSpeed = typeof orbitalPlaybackSpeeds[number]

/** Owns one transient elapsed time for a mounted map and restores its saved pose on context changes. */
export function useOrbitalPlayback(
  readContext: () => unknown,
  active: () => boolean,
  hasMotion: () => boolean,
  options: { mapReducesMotion?: () => boolean; pauseWhenHidden?: boolean } = {},
) {
  const elapsedMs = ref(0)
  const speed = ref<OrbitalPlaybackSpeed>(1)
  const playing = ref(false)
  const prefersReducedMotion = ref(false)
  const ready = ref(false)
  const reducedMotion = computed(() => prefersReducedMotion.value || (options.mapReducesMotion?.() ?? false))
  const canPlay = computed(() => ready.value && active() && hasMotion() && !reducedMotion.value)
  const canReset = computed(() => playing.value || elapsedMs.value > 0)
  let frame: number | undefined
  let motionPreference: MediaQueryList | undefined
  let segmentStartedAt = 0
  let segmentElapsedMs = 0

  function elapsedAt(time: number): number {
    return segmentElapsedMs + Math.max(0, time - segmentStartedAt) * speed.value
  }

  function setSpeed(nextSpeed: OrbitalPlaybackSpeed): void {
    if (speed.value === nextSpeed) return
    // Close the current interval at the old rate before starting the next one.
    if (playing.value) {
      const time = window.performance.now()
      segmentElapsedMs = elapsedAt(time)
      segmentStartedAt = time
    }
    speed.value = nextSpeed
  }

  function pause(): void {
    playing.value = false
    if (frame !== undefined) window.cancelAnimationFrame(frame)
    frame = undefined
  }

  function reset(): void {
    pause()
    elapsedMs.value = 0
  }

  function play(): void {
    if (!canPlay.value || playing.value) return
    segmentStartedAt = window.performance.now()
    segmentElapsedMs = elapsedMs.value
    playing.value = true
    function tick(time: number): void {
      elapsedMs.value = elapsedAt(time)
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
  }

  function syncMotionPreference(): void {
    prefersReducedMotion.value = motionPreference?.matches ?? false
  }

  function pauseWhenHidden(): void {
    if (window.document.hidden) pause()
  }

  watch([readContext, active, reducedMotion], reset, { flush: 'sync' })
  onMounted(() => {
    motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    syncMotionPreference()
    motionPreference.addEventListener('change', syncMotionPreference)
    if (options.pauseWhenHidden !== false) window.document.addEventListener('visibilitychange', pauseWhenHidden)
    ready.value = true
  })
  onBeforeUnmount(() => {
    motionPreference?.removeEventListener('change', syncMotionPreference)
    if (options.pauseWhenHidden !== false) window.document.removeEventListener('visibilitychange', pauseWhenHidden)
    pause()
  })

  return { elapsedMs, speed, setSpeed, playing, reducedMotion, canPlay, canReset, play, pause, reset }
}
