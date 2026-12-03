import { computed } from 'vue'
import type { PlayerClusterDocument } from '../domain/player-projection'
import { prepareOrbitalMotion } from '../utils/orbital-motion'
import { useOrbitalPlayback } from './useOrbitalPlayback'

/** Reads only Orbit geometry and motion permissions in the detached player document. */
export function usePlayerOrbitalPlayback(readDocument: () => PlayerClusterDocument, active: () => boolean) {
  const motionByScope = computed(() => {
    const document = readDocument()
    const motion = new Map<string, NonNullable<ReturnType<typeof prepareOrbitalMotion>>>()
    for (const system of document.systems) {
      if (system.disclosure !== 'revealed') continue
      const prepared = prepareOrbitalMotion(system.map)
      if (prepared) motion.set(system.id, prepared)
    }
    for (const branch of document.routeBranches) {
      const prepared = prepareOrbitalMotion(branch.map)
      if (prepared) motion.set(branch.id, prepared)
    }
    return motion
  })
  const hasMotion = computed(() => motionByScope.value.size > 0)
  const playback = useOrbitalPlayback(readDocument, active, () => hasMotion.value)
  const hasMotionFor = (id: string) => motionByScope.value.has(id)
  function frameFor(id: string) {
    const motion = motionByScope.value.get(id)
    return motion && playback.elapsedMs.value > 0 ? motion.frameAt(playback.elapsedMs.value) : undefined
  }
  return { ...playback, hasMotion, hasMotionFor, frameFor }
}
