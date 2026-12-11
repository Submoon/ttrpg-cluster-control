<template>
  <section v-if="selectedObject && presentedObject" ref="inspectorElement" class="entity-inspector" aria-label="Object inspector">
    <header class="entity-inspector-header">
      <div class="min-w-0">
        <h2 class="object-title mt-2 mb-1 [overflow-wrap:anywhere] text-[1.45rem]">
          <span class="object-mark object-mark-large" aria-hidden="true">{{ objectMark(presentedObject) }}</span>
          <span>{{ selectedObject.name }}</span>
        </h2>
        <p class="entity-inspector-subtitle m-0">
          {{ catalogueSubtypeLabel(presentedObject) }} · {{ props.routeObjectContext?.summary ?? selectedSystem?.name }}
        </p>
      </div>
      <div class="entity-inspector-header-actions">
      <UButton v-if="!objectSession" ref="editButton" color="neutral" variant="outline" size="sm" icon="i-lucide-pencil" aria-label="Edit map object" :disabled="props.saving" @click="emit('request-object-edit')">Edit</UButton>
      <span v-else class="text-xs text-muted">Editing</span>
      <UButton
        class="workspace-control panel-close-button shrink-0"
        color="neutral"
        variant="outline"
        size="sm"
        type="button"
        icon="i-lucide-x"
        aria-label="Hide inspector"
        @click="emit('hide')"
      />
      </div>
    </header>

    <div class="entity-inspector-body">
      <section class="entity-inspector-section" aria-label="Current player visibility">
        <PublicationModeControl
          :model-value="selectedObject.publication"
          :parent-publication="selectedSystem?.publication"
          label="Player visibility"
          labeled-select
          :focus-target-id="controlId('publication')"
          :disabled="props.saving || props.publicationBusy"
          @select="setObjectPublication"
        />
        <p class="m-0 text-xs text-muted">Changes to visibility apply immediately.</p>
        <UButton v-if="props.routeObjectContext" color="neutral" variant="outline" size="sm"
          :disabled="props.saving || props.publicationBusy"
          @click="emit('stage-route-object-discovery', $event.currentTarget)"
        >Add to discovery</UButton>
      </section>
    <form :id="formId" novalidate @submit.prevent="applyObjectSession">
      <MapObjectReadout v-if="!objectSession" :object="selectedObject" :settings="props.workspace.objectFieldSettings" />
      <div
        v-if="summaryMessage || errorEntries.length"
        id="object-inspector-validation-summary"
        class="entity-inspector-feedback entity-inspector-feedback--error"
        role="alert"
        aria-live="assertive"
        tabindex="-1"
      >
        <strong>{{ errorEntries.length ? `${errorEntries.length} form ${errorEntries.length === 1 ? 'issue' : 'issues'}` : 'Could not apply these changes' }}</strong>
        <p v-if="summaryMessage">{{ summaryMessage }}</p>
        <p v-else>Review the marked fields before applying.</p>
        <ul v-if="errorEntries.length">
          <li v-for="[key, message] in errorEntries" :key="key">
            <UButton
              class="entity-inspector-issue-action"
              color="error"
              variant="link"
              size="xs"
              type="button"
              @click="focusControl(key)"
            >{{ message }}</UButton>
          </li>
        </ul>
      </div>

      <section v-if="objectSession" class="entity-inspector-section" aria-labelledby="object-details-heading">
        <div class="entity-inspector-section-heading">
          <div>
            <h3 id="object-details-heading">Object details</h3>
          </div>
        </div>
        <p v-if="fieldError('publication')" class="feedback m-0 error-text" role="alert">
          {{ fieldError('publication') }}
        </p>
        <fieldset class="entity-inspector-fields" :disabled="!objectSession || props.saving">
          <UFormField v-if="selectedObject.family === 'Other'" label="Type label" :error="fieldError('subtype')">
            <UInput
              :id="controlId('subtype')"
              v-model="objectDraft.subtype"
              class="entity-inspector-full"
              autocomplete="off"
              maxlength="80"
            />
          </UFormField>
          <UFormField label="Name" :error="fieldError('name')">
            <UInput
              :id="controlId('name')"
              v-model="objectDraft.name"
              class="entity-inspector-full"
              autocomplete="off"
              maxlength="80"
            />
          </UFormField>
          <UFormField label="Player text" class="entity-inspector-full-row" :error="fieldError('playerText')">
            <UTextarea
              :id="controlId('playerText')"
              v-model="objectDraft.playerText"
              class="entity-inspector-full"
              :rows="4"
              autoresize
            />
            <template v-if="!props.routeObjectContext" #description>This text appears in the player preview when this object is Revealed.</template>
          </UFormField>
          <UFormField label="GM notes" class="entity-inspector-full-row" :error="fieldError('description')">
            <UTextarea
              :id="controlId('description')"
              v-model="objectDraft.description"
              class="entity-inspector-full"
              :rows="5"
              autoresize
            />
            <template #description>Private Warden notes are never included in the player preview.</template>
          </UFormField>
        </fieldset>
      </section>

      <InspectorDisclosure v-model:open="placementOpen" label="Location" :summary="placementSummary">
      <section class="entity-inspector-section" aria-label="Placement and relationships">
        <div class="entity-inspector-section-heading">
          <div class="flex flex-wrap justify-end gap-2">
            <UButton
              v-if="props.systemTransferEnabled"
              class="workspace-control"
              color="neutral"
              variant="outline"
              size="xs"
              type="button"
              :disabled="props.saving || props.transferBusy || !selectedSystem"
              @click="requestSystemTransfer"
            >
              Change Zone…
            </UButton>
            <UButton
              v-else-if="props.routeObjectContext"
              class="workspace-control"
              color="neutral"
              variant="outline"
              size="xs"
              type="button"
              :disabled="props.saving || props.transferBusy"
              @click="emit('place-catalogue-object', 'system', $event.currentTarget)"
            >
              Detach…
            </UButton>
            <UButton
              v-if="props.routeTransferEnabled"
              class="workspace-control"
              color="neutral"
              variant="outline"
              size="xs"
              type="button"
              :disabled="props.saving || props.transferBusy"
              @click="emit('place-catalogue-object', 'route', $event.currentTarget)"
            >
              Place on Jump Route…
            </UButton>
          </div>
        </div>
        <dl v-if="!objectSession" class="entity-inspector-facts">
          <div v-if="selectedObject.placement.kind === 'orbit'"><dt>Playback</dt><dd>{{ selectedObject.isStatic ? 'Static' : 'Moves with its Orbit' }}</dd></div>
          <div v-if="selectedObject.family === 'JumpPoint'"><dt>Physical Station</dt><dd>{{ physicalStations.find(station => station.id === selectedObject?.jumpStationId)?.name ?? 'Not associated' }}</dd></div>
        </dl>
        <fieldset v-if="objectSession" class="entity-inspector-fields entity-inspector-fields--paired" :disabled="props.saving">
          <UFormField v-if="!props.routeObjectContext" label="Placement" class="entity-inspector-full-row" :error="fieldError('placement')">
            <USelect
              :id="controlId('placement')"
              :model-value="objectDraft.placement"
              :items="placementItems"
              @update:model-value="updatePlacement"
            />
          </UFormField>
          <UFormField
            v-else-if="selectedObject.placement.kind === 'route' && objectSession"
            label="Route position (%)"
            class="entity-inspector-full-row"
            :error="fieldError('routePercentage')"
          >
            <UInput :id="controlId('routePercentage')" v-model="objectDraft.routePercentage" inputmode="decimal" />
          </UFormField>
          <UCheckbox
            :id="controlId('isStatic')"
            :model-value="objectDraft.isStatic"
            :disabled="!objectSession || props.saving"
            class="entity-inspector-full-row"
            label="Static"
            description="Keep this object's place on its Orbit during playback."
            @update:model-value="objectDraft.isStatic = $event === true"
          />
          <UFormField v-if="selectedObject.family === 'JumpPoint'" label="Physical Station association" class="entity-inspector-full-row" :error="fieldError('jumpStationId')">
            <USelect
              :id="controlId('jumpStationId')"
              :model-value="stationSelectValue"
              :items="stationItems"
              @update:model-value="value => objectDraft.jumpStationId = decodeSelectValue('station', stationChoices, String(value))"
            />
          </UFormField>
          <p v-if="selectedObject.family === 'JumpPoint' && physicalStations.length === 0" class="empty-copy entity-inspector-full-row m-0">
            Add a separate Station object from the catalogue to record its physical location.
          </p>
        </fieldset>
      </section>
      </InspectorDisclosure>

      <InspectorDisclosure v-if="objectSession" v-model:open="propertiesOpen" label="Properties" summary="Appearance, catalogue and custom fields">
      <section class="entity-inspector-section">
        <UFormField label="Marker color" :error="fieldError('markerColor')">
          <MarkerColorField :model-value="objectDraft.markerColor" :default-color="defaultMarkerColor" :trigger-id="controlId('markerColor')" :hex-input-id="controlId('markerColor-hex')" :error="fieldError('markerColor')" :disabled="props.saving" @update:model-value="objectDraft.markerColor = $event" />
        </UFormField>
      </section>
      <section v-if="hasNativeFields" class="entity-inspector-section" aria-labelledby="object-native-fields-heading">
        <div class="entity-inspector-section-heading">
          <div>
            <h3 id="object-native-fields-heading">Catalogue fields</h3>
          </div>
        </div>
        <fieldset class="entity-inspector-fields entity-inspector-fields--paired" :disabled="!objectSession || props.saving">
          <div v-if="hasAtmosphere" class="grid min-w-0 gap-2">
            <UFormField label="Atmosphere" :error="fieldError('native:atmosphere')">
              <USelect
                :id="controlId('native:atmosphere')"
                :model-value="atmosphereSelectValue"
                :items="atmosphereItems"
                @update:model-value="value => objectDraft.atmosphere = decodeSelectValue('native:atmosphere', atmosphereChoices, String(value))"
              />
            </UFormField>
            <UCheckbox
              :id="controlId(`playerFieldMask:${nativeFieldIds.atmosphere}`)"
              :model-value="isPlayerFieldMasked(nativeFieldIds.atmosphere)"
              label="Hide this value from players"
              aria-label="Hide this value from players"
              aria-description="For Atmosphere."
              @update:model-value="value => updatePlayerFieldMask(nativeFieldIds.atmosphere, value)"
            />
          </div>
          <div v-if="selectedObject.family === 'Installation'" class="grid min-w-0 gap-2">
            <UFormField label="Port class" :error="fieldError('native:portClass')">
              <USelect
                :id="controlId('native:portClass')"
                :model-value="portClassSelectValue"
                :items="portClassItems"
                @update:model-value="value => objectDraft.portClass = decodeSelectValue('native:portClass', portClassChoices, String(value))"
              />
            </UFormField>
            <UCheckbox
              :id="controlId(`playerFieldMask:${nativeFieldIds.portClass}`)"
              :model-value="isPlayerFieldMasked(nativeFieldIds.portClass)"
              label="Hide this value from players"
              aria-label="Hide this value from players"
              aria-description="For Port class."
              @update:model-value="value => updatePlayerFieldMask(nativeFieldIds.portClass, value)"
            />
          </div>
        </fieldset>
      </section>

      <section class="entity-inspector-section" aria-labelledby="object-custom-fields-heading">
        <div class="entity-inspector-section-heading">
          <div>
            <h3 id="object-custom-fields-heading">Custom fields</h3>
          </div>
          <UButton
            class="workspace-control"
            color="neutral"
            variant="outline"
            size="xs"
            type="button"
            aria-label="Manage field definitions"
            @click="emit('open-field-definitions')"
          >
            Manage
          </UButton>
        </div>
        <fieldset class="entity-inspector-fields" :disabled="!objectSession || props.saving">
          <div
            v-for="field in applicableCustomFields"
            :key="field.id"
            class="grid min-w-0 gap-2"
          >
            <UFormField
              :label="field.name"
              :error="fieldError(`custom:${field.id}`)"
            >
              <USelect
                v-if="field.type === 'single-select' || field.type === 'boolean'"
                :id="controlId(`custom:${field.id}`)"
                :model-value="customSelectValue(field)"
                :items="customSelectItems(field)"
                @update:model-value="value => setCustomSelectValue(field, String(value))"
              />
              <UTextarea
                v-else-if="field.type === 'text'"
                :id="controlId(`custom:${field.id}`)"
                :model-value="objectDraft.customFieldValues[field.id]"
                @update:model-value="value => objectDraft.customFieldValues[field.id] = String(value ?? '')"
                class="entity-inspector-full"
                :rows="3"
                autoresize
              />
              <UInput
                v-else
                :id="controlId(`custom:${field.id}`)"
                :model-value="objectDraft.customFieldValues[field.id]"
                @update:model-value="value => objectDraft.customFieldValues[field.id] = String(value ?? '')"
                type="number"
                step="any"
                inputmode="decimal"
              />
            </UFormField>
            <UCheckbox
              :id="controlId(`playerFieldMask:${field.id}`)"
              :model-value="isPlayerFieldMasked(field.id)"
              label="Hide this value from players"
              aria-label="Hide this value from players"
              :aria-description="`For ${field.name}.`"
              @update:model-value="value => updatePlayerFieldMask(field.id, value)"
            />
          </div>
          <p v-if="applicableCustomFields.length === 0" class="empty-copy m-0">No custom fields apply to this object.</p>
        </fieldset>
      </section>

      </InspectorDisclosure>
      <section class="entity-inspector-delete">
        <UButton
          class="workspace-control entity-inspector-delete-button"
          color="error"
          variant="outline"
          size="sm"
          type="button"
          :aria-label="`Delete ${selectedObject.name}`"
          :disabled="props.saving"
          @click="emit('delete-object')"
        >
          Delete object…
        </UButton>
      </section>
    </form>
    </div>

    <footer class="entity-inspector-footer">
      <div class="entity-inspector-footer-status">
        <span class="entity-inspector-draft-status" role="status" aria-live="polite">
          {{ objectSession ? (changedFieldCount ? `${changedFieldCount} changed ${changedFieldCount === 1 ? 'field' : 'fields'}` : 'No unapplied changes') : 'Object details' }}
        </span>
        <UButton
          v-if="errorEntries.length || summaryMessage"
          class="workspace-control entity-inspector-error-link"
          color="error"
          variant="ghost"
          size="xs"
          @click="focusSummary"
        >
          Review {{ errorEntries.length || 1 }} {{ (errorEntries.length || 1) === 1 ? 'issue' : 'issues' }}
        </UButton>
        <WorkspaceFeedback
          class="entity-inspector-save-feedback"
          :active="true"
          :has-chart-name-draft="props.hasChartNameDraft"
          :has-uncommitted-names="props.hasUncommittedNames"
          :save-state="props.saveState"
          :save-message="props.saveMessage"
          :save-error="props.saveError"
          :export-error="props.exportError"
          @resume-chart-draft="emit('resume-chart-draft')"
          @retry-save="emit('retry-save')"
          @export-current-json="emit('export-current-json')"
        />
      </div>
      <div class="entity-inspector-footer-actions" :class="{ 'entity-inspector-footer-actions--editing': objectSession }">
        <slot v-if="!objectSession" name="before-edit" />
        <UButton
          v-if="objectSession"
          class="workspace-control"
          color="primary"
          type="submit"
          :form="formId"
          :disabled="props.saving || !changedFieldCount"
        >
          <span>Apply changes</span><span class="sr-only">Save map object</span>
        </UButton>
        <UButton
          v-if="objectSession"
          class="workspace-control"
          color="neutral"
          variant="outline"
          type="button"
          :disabled="props.saving"
          @click="discardObjectSession"
        >
          <span>Discard changes</span><span class="sr-only">Cancel map object edits</span>
        </UButton>
      </div>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch, type ComponentPublicInstance } from 'vue'
import {
  canPlaceObjectInOrbit,
  isCustomFieldApplicableToObject,
  nativePlayerFieldIds,
  type CustomFieldDefinition,
  type LocalWorkspace,
  type PublicationMode,
  type StarSystem,
  type CatalogueObject,
  type RouteContents,
  type SystemObject,
} from '../../domain/workspace'
import type { EntityInspectorSession, ObjectDraft, ObjectInspectorFocusRequest } from '../../composables/editor-workflows/types'
import type { SystemObjectTransferIntent } from '../../composables/editor-workflows/system-object-transfer-types'
import { objectDraftValuesFor } from '../../composables/editor-workflows/entity-draft-values'
import { catalogueSubtypeLabel } from '../../utils/catalogue-labels'
import { objectMark } from '../../utils/catalogue-marks'
import { useEditorCommands } from '../../composables/editor-workflows/editor-command-context'
import MarkerColorField from './MarkerColorField.vue'
import WorkspaceFeedback from '../WorkspaceFeedback.vue'
import InspectorDisclosure from './InspectorDisclosure.vue'
import MapObjectReadout from './MapObjectReadout.vue'
import { inspectorDraftChangeCount } from '../../utils/inspector-draft-changes'

const props = defineProps<{
  workspace: LocalWorkspace
  selectedSystem?: StarSystem
  selectedObject?: CatalogueObject
  routeObjectContext?: { summary: string; contents: RouteContents }
  draftObject?: SystemObject
  focusRequest: ObjectInspectorFocusRequest | null
  focusEnabled: boolean
  session: Pick<Extract<EntityInspectorSession, { kind: 'object' }>, 'kind' | 'id' | 'targetId' | 'draft' | 'error' | 'errors'> | null
  baseline?: ObjectDraft
  hasModifiedEntitySession: boolean
  saving: boolean
  editorError: string
  hasChartNameDraft: boolean
  hasUncommittedNames: boolean
  saveState: 'idle' | 'saving' | 'saved' | 'error'
  saveMessage: string
  saveError: string | null
  exportError: string
  publicationBusy?: boolean
  transferBusy?: boolean
  systemTransferEnabled?: boolean
  routeTransferEnabled?: boolean
}>()

const emit = defineEmits<{
  'request-object-edit': []
  'stage-route-object-discovery': [opener: EventTarget | null]
  'object-focus-request-consumed': [requestId: number]
  'open-field-definitions': []
  'apply-entity-session': [sessionId: number]
  'discard-entity-session': [sessionId: number]
  'update-object-placement': [sessionId: number, placement: string]
  'delete-object': []
  'clear-error': []
  hide: []
  'resume-chart-draft': []
  'retry-save': []
  'export-current-json': []
  'place-catalogue-object': [destination: 'system' | 'route', opener: EventTarget | null]
  'system-transfer-intent': [intent: Extract<SystemObjectTransferIntent, { kind: 'open' }>]
}>()
const commands = useEditorCommands()
const colorMode = useColorMode()
const defaultMarkerColor = computed(() => colorMode.value === 'dark' ? '#e8eee7' : '#26302c')

const selectedObject = computed(() => props.selectedObject)
const presentedObject = computed(() => props.draftObject ?? props.selectedObject)
const selectedSystem = computed(() => props.selectedSystem)
const inspectorElement = ref<HTMLElement | null>(null)
const editButton = ref<ComponentPublicInstance | null>(null)
const propertiesOpen = ref(false)
const placementOpen = ref(false)
function requestSystemTransfer(): void {
  const system = selectedSystem.value
  const object = selectedObject.value
  if (!system || !object || props.transferBusy || props.saving) return
  emit('system-transfer-intent', { kind: 'open', sourceSystemId: system.id, rootObjectId: object.id })
}
const objectSession = computed(() => {
  const session = props.session
  if (!session || session.kind !== 'object' || session.targetId !== selectedObject.value?.id) return null
  return session
})
const objectDraft = computed<ObjectDraft>(() => objectSession.value?.draft
  ?? objectDraftValuesFor(selectedObject.value, props.workspace.objectFieldSettings))
const changedFieldCount = computed(() => props.baseline ? inspectorDraftChangeCount(objectDraft.value, props.baseline) : 0)
const nativeFieldIds = nativePlayerFieldIds
const unsetSelectValue = '__entity_inspector_unset__'
const selectValuePrefix = '__entity_inspector_option__:'
const formId = computed(() => `object-inspector-form-${selectedObject.value?.id ?? 'current'}`)
const errorEntries = computed(() => Object.entries(objectSession.value?.errors ?? {}))
const summaryMessage = computed(() => objectSession.value?.error || props.editorError)
const customFields = computed(() => props.workspace.objectFieldSettings.customFields)
const applicableCustomFields = computed(() => selectedObject.value
  ? customFields.value.filter(field => isCustomFieldApplicableToObject(field, selectedObject.value!))
  : [])
const physicalStations = computed(() => (props.routeObjectContext?.contents.objects ?? selectedSystem.value?.objects ?? [])
  .filter(object => object.family === 'Installation' && object.subtype === 'station'))
const routePlacementSummary = computed(() => {
  const placement = selectedObject.value?.placement
  if (placement?.kind === 'route') {
    return new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 4 }).format(placement.progression)
  }
  if (placement?.kind !== 'orbit' || !props.routeObjectContext) return ''
  const { objects, orbits } = props.routeObjectContext.contents
  const orbit = orbits.find(candidate => candidate.id === placement.orbitId)
  if (!orbit) return ''
  const host = objects.find(candidate => candidate.id === orbit.hostId)
  return `Orbit ${orbit.order} around ${host?.name ?? 'missing host'}`
})
const placeableOrbits = computed(() => {
  const system = selectedSystem.value
  const object = selectedObject.value
  if (!system || !object) return []
  return system.orbits
    .filter(orbit => canPlaceObjectInOrbit(system, object.id, orbit.id))
    .sort((left, right) => left.order - right.order)
})
const hasAtmosphere = computed(() => selectedObject.value?.family === 'CelestialBody'
  && (selectedObject.value.subtype === 'planet' || selectedObject.value.subtype === 'moon'))
const hasNativeFields = computed(() => hasAtmosphere.value || selectedObject.value?.family === 'Installation')
type StoredSelectOption = { label: string; storedValue: string }
const placementItems = computed(() => [
  { label: 'Zone-level position', value: 'system' },
  ...placeableOrbits.value.map(orbit => ({
    label: `Orbit ${orbit.order} around ${orbit.hostId === null
      ? 'unoccupied center'
      : selectedSystem.value?.objects.find(object => object.id === orbit.hostId)?.name ?? 'unknown object'}`,
    value: `orbit:${orbit.id}`,
  })),
])
const placementSummary = computed(() => {
  if (props.routeObjectContext) return `${props.routeObjectContext.summary} · ${routePlacementSummary.value}`
  const placement = placementItems.value.find(item => item.value === objectDraft.value.placement)?.label ?? 'Zone-level position'
  return `${selectedSystem.value?.name ?? 'Zone'} · ${placement}`
})
const stationChoices = computed<StoredSelectOption[]>(() => {
  const branch = props.routeObjectContext?.contents ?? selectedSystem.value
  const counts = new Map<string, number>()
  const occurrences = new Map<string, number>()
  for (const { name } of physicalStations.value) counts.set(name, (counts.get(name) ?? 0) + 1)
  const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 })

  return physicalStations.value.map(({ id, name, placement }) => {
    const count = counts.get(name) ?? 1
    if (count === 1) return { label: name, storedValue: id }

    const occurrence = (occurrences.get(name) ?? 0) + 1
    occurrences.set(name, occurrence)
    let position: string
    if (placement.kind === 'route') {
      position = `${percent.format(placement.progression)} along the route`
    } else if (placement.kind === 'system') {
      position = `X ${percent.format(placement.x)}, Y ${percent.format(placement.y)}`
    } else {
      const orbit = branch?.orbits.find(candidate => candidate.id === placement.orbitId)
      const host = branch?.objects.find(candidate => candidate.id === orbit?.hostId)
      position = orbit ? `Orbit ${orbit.order} around ${host?.name ?? 'unoccupied center'}` : 'Orbit'
    }
    return { label: `${name} (${position}, ${occurrence} of ${count})`, storedValue: id }
  })
})
const stationItems = computed(() => encodeSelectItems('station', stationChoices.value, 'No physical Station'))
const stationSelectValue = computed(() => encodeSelectedValue('station', stationChoices.value, objectDraft.value.jumpStationId))
const atmosphereChoices = computed<StoredSelectOption[]>(() => props.workspace.objectFieldSettings.atmosphereOptions.map(option => ({
  label: option,
  storedValue: option,
})))
const atmosphereItems = computed(() => encodeSelectItems('native:atmosphere', atmosphereChoices.value))
const atmosphereSelectValue = computed(() => encodeSelectedValue('native:atmosphere', atmosphereChoices.value, objectDraft.value.atmosphere))
const portClassChoices = computed<StoredSelectOption[]>(() => props.workspace.objectFieldSettings.portClassOptions.map(option => ({
  label: option,
  storedValue: option,
})))
const portClassItems = computed(() => encodeSelectItems('native:portClass', portClassChoices.value))
const portClassSelectValue = computed(() => encodeSelectedValue('native:portClass', portClassChoices.value, objectDraft.value.portClass))

function controlId(key: string): string {
  return `object-inspector-${encodeURIComponent(selectedObject.value?.id ?? 'current')}-${encodeURIComponent(key)}`
}

function fieldError(key: string): string | undefined {
  return objectSession.value?.errors[key]
}

async function focusControl(key: string): Promise<void> {
  openFieldSection(key)
  await nextTick()
  const control = document.getElementById(controlId(key))
  if (!(control instanceof HTMLElement)) return
  control.scrollIntoView({ block: 'center', behavior: 'smooth' })
  control.focus({ preventScroll: true })
}

function openFieldSection(key: string): void {
  if (['placement', 'routePercentage', 'isStatic', 'jumpStationId'].includes(key)) placementOpen.value = true
  if (key.startsWith('native:') || key.startsWith('custom:') || key.startsWith('playerFieldMask:') || key.startsWith('markerColor')) propertiesOpen.value = true
}
watch(errorEntries, entries => entries.forEach(([key]) => openFieldSection(key)))
watch(objectSession, async (current, previous) => {
  if (current || !previous || !props.focusEnabled || !inspectorElement.value?.contains(document.activeElement)) return
  await nextTick()
  if (!objectSession.value && props.focusEnabled) editButton.value?.$el?.focus()
})

function focusSummary(): void {
  const summary = document.getElementById('object-inspector-validation-summary')
  summary?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  summary?.focus({ preventScroll: true })
}

function updatePlacement(value: string | number): void {
  const session = objectSession.value
  if (!session) return
  emit('update-object-placement', session.id, String(value))
}

function setObjectPublication(mode: PublicationMode): void {
  const object = selectedObject.value
  const system = selectedSystem.value
  if (!object) return
  if (props.routeObjectContext) {
    const routeId = Object.entries(props.workspace.cluster.routeContents)
      .find(([, contents]) => contents.objects.some(candidate => candidate.id === object.id))?.[0]
    if (routeId) void commands.publication.set({ targets: [{ kind: 'route-object', id: object.id, routeId }], mode })
    return
  }
  if (!system) return
  void commands.publication.set({
    targets: [{ kind: 'object', id: object.id, systemId: system.id }],
    mode,
  })
}

function isPlayerFieldMasked(fieldId: string): boolean {
  return objectDraft.value.playerFieldMasks.includes(fieldId)
}

function updatePlayerFieldMask(fieldId: string, value: boolean | 'indeterminate'): void {
  if (!objectSession.value) return
  const masks = objectDraft.value.playerFieldMasks
  const isMasked = masks.includes(fieldId)
  if (isMasked === (value === true)) return
  objectDraft.value.playerFieldMasks = (value === true
    ? [...masks, fieldId]
    : masks.filter(candidate => candidate !== fieldId))
    .sort()
}

function customSelectChoices(field: CustomFieldDefinition): StoredSelectOption[] {
  if (field.type === 'single-select') {
    return field.options.map(option => ({ label: option, storedValue: option }))
  }
  return [
    { label: 'Yes', storedValue: 'true' },
    { label: 'No', storedValue: 'false' },
  ]
}

function customSelectItems(field: CustomFieldDefinition): Array<{ label: string; value: string }> {
  const key = `custom:${field.id}`
  return encodeSelectItems(key, customSelectChoices(field))
}

function customSelectValue(field: CustomFieldDefinition): string {
  const value = objectDraft.value.customFieldValues[field.id] ?? ''
  return encodeSelectedValue(`custom:${field.id}`, customSelectChoices(field), value)
}

function setCustomSelectValue(field: CustomFieldDefinition, value: string): void {
  objectDraft.value.customFieldValues[field.id] = decodeSelectValue(
    `custom:${field.id}`,
    customSelectChoices(field),
    value,
  )
}

function encodeSelectItems(
  key: string,
  options: StoredSelectOption[],
  emptyLabel = 'Not recorded',
): Array<{ label: string; value: string }> {
  return [
    { label: emptyLabel, value: unsetSelectValue },
    ...options.map((option, index) => ({
      label: option.label,
      value: `${selectValuePrefix}${encodeURIComponent(key)}:${index}`,
    })),
  ]
}

function encodeSelectedValue(key: string, options: StoredSelectOption[], storedValue: string): string {
  if (storedValue === '') return unsetSelectValue
  const index = options.findIndex(option => option.storedValue === storedValue)
  return index < 0
    ? `${selectValuePrefix}${encodeURIComponent(key)}:unavailable`
    : `${selectValuePrefix}${encodeURIComponent(key)}:${index}`
}

function decodeSelectValue(key: string, options: StoredSelectOption[], encodedValue: string): string {
  if (encodedValue === unsetSelectValue) return ''
  const expectedPrefix = `${selectValuePrefix}${encodeURIComponent(key)}:`
  if (!encodedValue.startsWith(expectedPrefix)) return ''
  const index = Number(encodedValue.slice(expectedPrefix.length))
  if (!Number.isInteger(index) || index < 0) return ''
  return options[index]?.storedValue ?? ''
}

function applyObjectSession(): void {
  const session = objectSession.value
  if (session) emit('apply-entity-session', session.id)
}

function discardObjectSession(): void {
  const session = objectSession.value
  if (session) emit('discard-entity-session', session.id)
}

watch(() => [
  props.focusRequest?.id,
  props.focusEnabled,
  props.saving,
  selectedObject.value?.id,
  objectSession.value?.id,
] as const, async ([requestId]) => {
  if (requestId === undefined) return
  await nextTick()
  const request = props.focusRequest
  if (!request || request.id !== requestId) return

  const object = selectedObject.value
  const session = objectSession.value
  if (!props.focusEnabled || !object || request.objectId !== object.id) {
    emit('object-focus-request-consumed', requestId)
    return
  }

  // Keep the one-shot request pending until the active edit field is enabled. Save state is
  // part of the watched source, so the request is retried when the durable write settles.
  if (!session || props.saving) return

  const firstField = object.family === 'Other' ? 'subtype' : 'name'
  const control = document.getElementById(controlId(firstField))
  if (control instanceof HTMLElement && !control.matches(':disabled')) {
    control.scrollIntoView({ block: 'center', behavior: 'smooth' })
    control.focus({ preventScroll: true })
    emit('object-focus-request-consumed', requestId)
  }
}, { flush: 'post' })

</script>

<style scoped>
.entity-inspector-feedback { min-width: 0; }
.entity-inspector-fields--paired { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.entity-inspector-full,
.entity-inspector-full-row { width: 100%; }
.entity-inspector-fields--paired :deep(.entity-inspector-full-row) { grid-column: 1 / -1; }
.entity-inspector-feedback { border: 1px solid var(--line); border-radius: .4rem; padding: .65rem .75rem; background: var(--panel-soft); font-size: .74rem; line-height: 1.45; }
.entity-inspector-feedback strong { display: block; margin-bottom: .2rem; }
.entity-inspector-feedback p { margin: 0; color: var(--text-secondary); }
.entity-inspector-feedback--error { border-color: color-mix(in srgb, var(--error) 60%, var(--line)); background: color-mix(in srgb, var(--error) 10%, var(--panel-bg)); }
.entity-inspector-feedback--error strong,
.entity-inspector-feedback--error li :deep(.entity-inspector-issue-action) { color: var(--error); }
.entity-inspector-feedback ul { display: grid; gap: .16rem; margin: .35rem 0 0; padding-left: 1.1rem; }
.entity-inspector-feedback li :deep(.entity-inspector-issue-action) { text-decoration: underline; text-underline-offset: .12em; }
.entity-inspector-delete-button { justify-self: start; }
.entity-inspector-footer-status { display: grid; min-width: 0; grid-template-columns: 1fr; gap: .25rem; color: var(--text-muted); font-size: .68rem; }
.entity-inspector-draft-status { font-size: .68rem; }
.entity-inspector-save-feedback { min-width: 0; }
.entity-inspector-error-link { justify-self: start; }

@media (max-width: 760px), (max-width: 1024px) and (max-height: 600px) {
  .entity-inspector-fields--paired { grid-template-columns: minmax(0, 1fr); }
}
</style>
