import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

/** Owns one transient elapsed time for a mounted map and restores its saved pose on context changes. */
export function useOrbitalPlayback(
  readContext: () => unknown,
  active: () => boolean,
  hasMotion: () => boolean,
  options: { mapReducesMotion?: () => boolean; pauseWhenHidden?: boolean } = {},
) {
  const elapsedMs = ref(0)
  const playing = ref(false)
  const prefersReducedMotion = ref(false)
  const ready = ref(false)
  const reducedMotion = computed(() => prefersReducedMotion.value || (options.mapReducesMotion?.() ?? false))
  const canPlay = computed(() => ready.value && active() && hasMotion() && !reducedMotion.value)
  const canReset = computed(() => playing.value || elapsedMs.value > 0)
  let frame: number | undefined
  let motionPreference: MediaQueryList | undefined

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
    const started = window.performance.now()
    const previousElapsed = elapsedMs.value
    playing.value = true
    function tick(time: number): void {
      elapsedMs.value = previousElapsed + Math.max(0, time - started)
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

  return { elapsedMs, playing, reducedMotion, canPlay, canReset, play, pause, reset }
}
