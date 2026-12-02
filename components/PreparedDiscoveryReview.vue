<template>
  <div class="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div v-if="props.review.lastLinkDocument" class="flex flex-wrap gap-1" role="group" aria-label="Compare with">
        <UButton size="sm" color="neutral" :variant="reference === 'current' ? 'soft' : 'ghost'" :aria-pressed="reference === 'current'" @click="selectReference('current')">Current player view</UButton>
        <UButton size="sm" color="neutral" :variant="reference === 'last-link' ? 'soft' : 'ghost'" :aria-pressed="reference === 'last-link'" @click="selectReference('last-link')">Last generated link</UButton>
      </div>
      <div class="flex gap-1 lg:hidden" role="group" aria-label="Review display">
        <UButton size="sm" color="neutral" :variant="compactPane === 'changes' ? 'soft' : 'ghost'" :aria-pressed="compactPane === 'changes'" @click="compactPane = 'changes'">Changes</UButton>
        <UButton size="sm" color="neutral" :variant="compactPane === 'map' ? 'soft' : 'ghost'" :aria-pressed="compactPane === 'map'" @click="compactPane = 'map'">Map</UButton>
      </div>
    </div>

    <div class="grid min-h-0 gap-4 lg:grid-cols-[minmax(0,1fr)_clamp(23rem,32vw,36rem)]">
      <section
        ref="mapPane" aria-label="Compare player maps" tabindex="-1"
        class="min-h-0 min-w-0 flex-col overflow-auto overscroll-contain lg:flex"
        :class="compactPane === 'map' ? 'flex' : 'hidden'"
      >
        <div class="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap gap-1" role="group" aria-label="Map snapshot">
            <UButton size="sm" color="neutral" :variant="side === 'before' ? 'solid' : 'outline'" :aria-pressed="side === 'before'" @click="side = 'before'">{{ beforeLabel }}</UButton>
            <UButton size="sm" color="neutral" :variant="side === 'after' ? 'solid' : 'outline'" :aria-pressed="side === 'after'" @click="side = 'after'">After applying</UButton>
          </div>
          <span v-if="addedObjects.size" class="inline-flex items-center gap-1.5 text-xs text-muted">
            <UIcon name="i-lucide-plus-circle" class="text-success" aria-hidden="true" />
            Newly visible objects
          </span>
        </div>
        <PlayerDocumentView
          ref="playerView"
          :document="shownDocument"
          :active="props.active"
          :review-added-objects="addedObjects"
          :aria-label="side === 'after' ? 'Proposed player view' : 'Before player view'"
          heading-level="h2"
          discovery-review
          hide-image-exports
        />
      </section>

      <div class="min-w-0 overflow-auto overscroll-contain lg:block lg:border-l lg:border-default lg:pl-4" :class="compactPane === 'changes' ? 'block' : 'hidden'">
        <div class="grid min-w-0 gap-3">
          <UAlert
            v-if="props.review.unavailable.length"
            color="warning" variant="soft" icon="i-lucide-triangle-alert"
            :title="props.review.canApply ? 'Unavailable targets will be skipped' : 'There are no available targets to apply'"
          >
            <template #description>
              <ul class="m-0 list-disc pl-5">
                <li v-for="change in props.review.unavailable" :key="change.id">{{ props.labelFor(change) }}</li>
              </ul>
            </template>
          </UAlert>
          <UAlert
            v-if="props.review.withheldObjects.length"
            color="warning" variant="soft" icon="i-lucide-lock-keyhole" title="Objects still withheld by their Zones"
          >
            <template #description>
              <ul class="m-0 list-disc pl-5">
                <li v-for="object in props.review.withheldObjects" :key="object.id">
                  {{ object.objectName }} stays withheld until {{ object.zoneName }} is Revealed.
                </li>
              </ul>
            </template>
          </UAlert>
          <UAlert
            v-if="props.review.withheldRoutes.length"
            color="warning" variant="soft" icon="i-lucide-lock-keyhole" title="Shared Jump Routes still withheld"
          >
            <template #description>
              <ul class="m-0 list-disc pl-5">
                <li v-for="route in props.review.withheldRoutes" :key="route.id">
                  {{ route.routeName }} stays withheld because
                  <template v-if="route.hiddenZoneNames.length === 1">{{ route.hiddenZoneNames[0] }} is Hidden.</template>
                  <template v-else>both {{ route.hiddenZoneNames.join(' and ') }} are Hidden.</template>
                </li>
              </ul>
            </template>
          </UAlert>
          <PlayerDiscoveryDifferences
            :title="reference === 'current' ? 'Changes to the current player view' : 'Changes since the last generated link'"
            :before-label="beforeLabel"
            :differences="differences"
            @locate="locate"
          />
          <UAlert
            v-if="props.review.unchangedSettings.length"
            color="neutral" variant="soft" title="Targets already using their planned settings"
          >
            <template #description>
              <ul class="m-0 list-disc pl-5">
                <li v-for="change in props.review.unchangedSettings" :key="change.id">{{ props.labelFor(change) }}</li>
              </ul>
            </template>
          </UAlert>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import type { reviewPreparedDiscovery } from '../domain/player-discovery-review'
import type { PlayerReviewMapTarget } from '../domain/player-projection-comparison'
import type { PreparedDiscoveryChange } from '../domain/workspace-model'
import PlayerDiscoveryDifferences from './PlayerDiscoveryDifferences.vue'
import PlayerDocumentView from './PlayerDocumentView.vue'

type Reference = 'current' | 'last-link'
type Side = 'before' | 'after'

const props = defineProps<{
  review: ReturnType<typeof reviewPreparedDiscovery>
  active: boolean
  labelFor: (change: PreparedDiscoveryChange) => string
}>()

const reference = ref<Reference>('current')
const side = ref<Side>('after')
const compactPane = ref<'changes' | 'map'>('changes')
const playerView = useTemplateRef('playerView')
const mapPane = useTemplateRef<HTMLElement>('mapPane')
const beforeLabel = computed(() => reference.value === 'current' ? 'Visible now' : 'In last link')
const beforeDocument = computed(() => reference.value === 'last-link' && props.review.lastLinkDocument
  ? props.review.lastLinkDocument : props.review.currentDocument)
const shownDocument = computed(() => side.value === 'before' ? beforeDocument.value : props.review.document)
const differences = computed(() => reference.value === 'last-link' && props.review.sinceLastLink
  ? props.review.sinceLastLink : props.review.differences)
const addedObjects = computed(() => {
  const idsByOwner = new Map<string, Set<string>>()
  if (side.value === 'after') {
    for (const difference of differences.value) {
      if (difference.status !== 'added' || difference.kind !== 'object') continue
      const location = difference.after.location
      if (!location || location.kind === 'route' || location.detail?.kind !== 'object') continue
      const ids = idsByOwner.get(location.id) ?? new Set<string>()
      ids.add(location.detail.id)
      idsByOwner.set(location.id, ids)
    }
  }
  return idsByOwner
})

watch(() => props.review.lastLinkDocument, (document) => {
  if (!document) selectReference('current')
})

function selectReference(value: Reference): void {
  if (reference.value === value) return
  reference.value = value
  side.value = 'after'
}

async function locate(snapshot: Side, target: PlayerReviewMapTarget): Promise<void> {
  const opener = document.activeElement
  side.value = snapshot
  compactPane.value = 'map'
  const snapshotDocument = shownDocument.value
  await nextTick()
  if (snapshotDocument !== shownDocument.value) return
  if (opener && !opener.getClientRects().length) mapPane.value?.focus({ preventScroll: true })
  await playerView.value?.locateReviewTarget(target, snapshotDocument)
}
</script>
