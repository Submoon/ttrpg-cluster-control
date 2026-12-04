<template>
  <UModal
    :open="props.mode !== null && !props.suspended"
    :title="props.mode === 'journal' ? 'Encounter journal' : 'Encounter table'"
    :description="props.mode === 'journal' ? 'Encounters recorded for this Jump Cluster during the current session.' : props.ownerName"
    :close="false"
    :dismissible="!props.draft && !props.busy"
    :content="{ onCloseAutoFocus: restoreFocus }"
    :ui="{ content: 'max-h-[calc(100dvh-1rem)]', body: 'min-h-0 overflow-y-auto', footer: 'shrink-0 flex-wrap justify-end' }"
    @update:open="!$event && emit('close')"
  >
    <template #body>
      <div ref="view-start" tabindex="-1" class="grid gap-4 outline-none">
        <UAlert v-if="props.error" role="alert" color="error" variant="soft" title="Could not save encounter table" :description="props.error" />
        <template v-if="props.mode === 'table'">
          <div v-if="props.draft?.kind === 'remove'" role="alert" class="grid gap-1">
            <p class="font-medium">Remove this encounter table?</p>
            <p class="text-sm text-muted">You can undo this edit. Recorded encounters stay in the session journal.</p>
          </div>
          <form v-else-if="props.draft?.kind === 'edit'" :id="formId" class="grid gap-3" @submit.prevent="emit('save')">
            <p class="text-sm text-muted">Enter inclusive d100 ranges from 00 to 99. Gaps give no encounter.</p>
            <fieldset v-for="(row, index) in props.draft.rows" :key="row.key" class="grid gap-2 rounded-lg border border-default p-3">
              <legend class="px-1 text-sm font-medium">Entry {{ index + 1 }}</legend>
              <UFormField :label="`Entry ${index + 1} title`" required>
                <UInput v-model="row.title" class="w-full" :maxlength="maxNameLength" required :disabled="props.busy" />
              </UFormField>
              <div class="grid grid-cols-2 gap-2">
                <UFormField label="From" required>
                  <UInput v-model="row.rangeStart" class="w-full tabular-nums" inputmode="numeric" maxlength="2" placeholder="00" required :disabled="props.busy" />
                </UFormField>
                <UFormField label="To" required>
                  <UInput v-model="row.rangeEnd" class="w-full tabular-nums" inputmode="numeric" maxlength="2" placeholder="99" required :disabled="props.busy" />
                </UFormField>
              </div>
              <UFormField :label="`Entry ${index + 1} notes`">
                <UTextarea v-model="row.notes" class="w-full" :rows="3" :disabled="props.busy" />
              </UFormField>
              <UButton
                class="justify-self-start"
                color="neutral"
                variant="ghost"
                icon="i-lucide-trash-2"
                :aria-label="`Remove entry ${index + 1}`"
                :disabled="props.busy"
                @click="emit('remove-entry', row.key)"
              >Remove entry</UButton>
            </fieldset>
            <UButton class="justify-self-start" color="neutral" variant="soft" icon="i-lucide-plus" :disabled="props.busy" @click="emit('add-entry')">Add entry</UButton>
          </form>
          <template v-else>
            <div v-if="props.table?.length" class="grid gap-3">
              <UButton class="justify-self-start" icon="i-lucide-dices" :disabled="!props.canRoll" @click="emit('record')">Draw at random</UButton>
              <p v-if="!props.canRoll" class="text-sm text-muted">Assign d100 ranges to enable random draws.</p>
              <ol class="divide-y divide-default rounded-lg border border-default">
                <li v-for="(entry, index) in props.table" :key="index" class="flex items-center justify-between gap-3 p-2.5">
                  <div class="min-w-0 [overflow-wrap:anywhere]">
                    <p class="text-sm font-medium">{{ entry.title }}</p>
                    <p v-if="entry.rangeStart !== undefined && entry.rangeEnd !== undefined" class="text-xs tabular-nums text-muted">
                      {{ formatD100(entry.rangeStart) }}–{{ formatD100(entry.rangeEnd) }}
                    </p>
                    <p v-if="entry.notes" class="mt-1 whitespace-pre-wrap text-sm text-muted">{{ entry.notes }}</p>
                  </div>
                  <UButton color="neutral" variant="soft" :aria-label="choiceLabel(entry.title, index)" @click="emit('record', index)">Choose</UButton>
                </li>
              </ol>
            </div>
            <p v-else class="text-sm text-muted">{{ props.table ? 'Add entries to choose an encounter or draw one at random.' : 'This element has no encounter table.' }}</p>
          </template>
        </template>
        <section
          v-if="!props.draft"
          :aria-label="props.mode === 'table' ? 'Table journal' : 'Session results'"
          aria-live="polite"
          class="grid gap-2"
        >
          <h3 v-if="props.mode === 'table'" class="text-sm font-semibold">Table journal</h3>
          <p v-if="props.records.length === 0" class="text-sm text-muted">No encounters recorded in this session.</p>
          <ol v-else class="grid gap-2">
            <li v-for="(result, index) in props.records" :key="props.records.length - index" class="rounded-lg border border-default bg-elevated/50 p-3">
              <p class="text-xs text-muted [overflow-wrap:anywhere]">
                {{ result.ownerName }} · {{ result.method === 'manual' ? 'Manual choice' : 'Random draw' }}
                <template v-if="result.roll !== undefined"> · Rolled {{ formatD100(result.roll) }}</template>
              </p>
              <p class="mt-1 font-medium [overflow-wrap:anywhere]">{{ result.title }}</p>
              <p v-if="result.notes" class="mt-1 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{{ result.notes }}</p>
            </li>
          </ol>
        </section>
      </div>
    </template>
    <template #footer>
      <template v-if="props.draft">
        <UButton color="neutral" variant="ghost" :disabled="props.busy" @click="emit('cancel-edit')">Cancel</UButton>
        <UButton v-if="props.draft.kind === 'remove'" color="error" :loading="props.busy" @click="emit('save')">Remove table</UButton>
        <UButton v-else type="submit" :form="formId" :loading="props.busy">Save table</UButton>
      </template>
      <template v-else>
        <UButton v-if="props.mode === 'table' && props.table" color="error" variant="ghost" @click="emit('begin-removal')">Remove table</UButton>
        <UButton v-if="props.mode === 'table'" @click="emit('begin-edit')">{{ props.table ? 'Edit table' : 'Create table' }}</UButton>
        <UButton color="neutral" variant="ghost" @click="emit('close')">Close</UButton>
      </template>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { computed, nextTick, useId, useTemplateRef, watch } from 'vue'
import type { EncounterResult, EncounterTableDraft } from '../composables/editor-workflows/useEncounterTables'
import { formatD100 } from '../domain/encounter-ranges'
import type { EncounterEntry } from '../domain/workspace-model'
import { maxNameLength } from '../domain/workspace-validation'
import { createDialogFocusTarget, restoreDialogFocus } from '../utils/dialog-focus'

const props = defineProps<{
  mode: 'table' | 'journal' | null
  opener: HTMLElement | null
  fallbackFocusTarget: HTMLElement | null
  ownerName: string
  table?: readonly EncounterEntry[]
  canRoll: boolean
  records: readonly EncounterResult[]
  draft: EncounterTableDraft | null
  busy: boolean
  suspended: boolean
  error: string
}>()
const emit = defineEmits<{
  close: []
  record: [index?: number]
  'begin-edit': []
  'begin-removal': []
  'add-entry': []
  'remove-entry': [key: number]
  'cancel-edit': []
  save: []
}>()

const formId = useId()
const viewStart = useTemplateRef<HTMLElement>('view-start')
const repeatedTitles = computed(() => {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const { title } of props.table ?? []) {
    if (seen.has(title)) repeated.add(title)
    seen.add(title)
  }
  return repeated
})

function choiceLabel(title: string, index: number): string {
  return repeatedTitles.value.has(title) ? `Choose ${title} (entry ${index + 1})` : `Choose ${title}`
}

function restoreFocus(event: Event): void {
  event.preventDefault()
  if (props.suspended || props.mode !== null) return
  const opener = props.opener
  void nextTick(() => {
    if (props.mode !== null || props.suspended) return
    restoreDialogFocus(createDialogFocusTarget(opener), createDialogFocusTarget(props.fallbackFocusTarget))
  })
}

watch(() => props.draft?.kind, () => {
  if (props.mode && !props.suspended) viewStart.value?.focus({ preventScroll: true })
}, { flush: 'post' })
</script>
