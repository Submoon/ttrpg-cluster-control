import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PlayerClusterDocument } from '../domain/player-projection'
import { preparePlayerOrbitalMotion } from '../utils/player-orbital-motion'

/** Owns one transient elapsed time for the mounted continuous player map. */
export function usePlayerOrbitalPlayback(
  readDocument: () => PlayerClusterDocument,
  active: () => boolean,
) {
  const elapsedMs = ref(0)
  const playing = ref(false)
  const reducedMotion = ref(false)
  const ready = ref(false)
  const motionByScope = computed(() => {
    const document = readDocument()
    const motion = new Map<string, NonNullable<ReturnType<typeof preparePlayerOrbitalMotion>>>()
    for (const system of document.systems) {
      if (system.disclosure !== 'revealed') continue
      const prepared = preparePlayerOrbitalMotion(system.map)
      if (prepared) motion.set(system.id, prepared)
    }
    for (const branch of document.routeBranches) {
      const prepared = preparePlayerOrbitalMotion(branch.map)
      if (prepared) motion.set(branch.id, prepared)
    }
    return motion
  })
  const hasMotion = computed(() => motionByScope.value.size > 0)
  const canPlay = computed(() => ready.value && active() && hasMotion.value && !reducedMotion.value)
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
    reducedMotion.value = motionPreference?.matches ?? false
    if (reducedMotion.value) reset()
  }

  function pauseWhenHidden(): void {
    if (window.document.hidden) pause()
  }

  const hasMotionFor = (id: string) => motionByScope.value.has(id)
  function frameFor(id: string) {
    const motion = motionByScope.value.get(id)
    return motion && elapsedMs.value > 0 ? motion.frameAt(elapsedMs.value) : undefined
  }

  watch([readDocument, active], reset, { flush: 'sync' })
  onMounted(() => {
    motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    syncMotionPreference()
    motionPreference.addEventListener('change', syncMotionPreference)
    window.document.addEventListener('visibilitychange', pauseWhenHidden)
    ready.value = true
  })
  onBeforeUnmount(() => {
    motionPreference?.removeEventListener('change', syncMotionPreference)
    window.document.removeEventListener('visibilitychange', pauseWhenHidden)
    pause()
  })

  return { hasMotion, hasMotionFor, frameFor, elapsedMs, playing, reducedMotion, canPlay, canReset, play, pause, reset }
}
