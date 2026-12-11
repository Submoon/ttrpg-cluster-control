<template>
  <UModal
    :open="props.mode !== null && !props.suspended"
    :title="title"
    :description="description"
    :close="false"
    :dismissible="!props.draft && !props.busy"
    :transition="false"
    :content="{ onCloseAutoFocus: restoreFocus }"
    :ui="{ content: 'max-h-[calc(100dvh-1rem)]', body: 'min-h-0 overflow-y-auto', footer: 'shrink-0 flex-wrap justify-end' }"
    @update:open="!$event && emit('close')"
  >
    <template #body>
      <div data-tutorial="encounter-table" ref="view-start" tabindex="-1" class="grid gap-3 outline-none">
        <UAlert v-if="props.error" role="alert" color="error" variant="soft" title="Could not save encounter table" :description="props.error" />
        <template v-if="props.mode === 'table'">
          <div v-if="props.draft?.kind === 'remove'" role="alert" class="grid gap-1">
            <p class="font-medium">Remove {{ props.draft.name }}?</p>
            <p class="text-sm text-muted">You can undo this edit. Recorded encounters stay in the session journal.</p>
          </div>
          <form v-else-if="props.draft?.kind === 'edit'" :id="formId" class="grid gap-3" @submit.prevent="emit('save')">
            <UFormField label="Table name" required>
              <UInput
                :model-value="props.draft.name"
                class="w-full"
                :maxlength="maxNameLength"
                required
                :disabled="props.busy"
                @update:model-value="emit('set-table-name', String($event ?? ''))"
              />
            </UFormField>
            <EncounterEntriesEditor data-tutorial="encounter-entries"
              :draft="props.draft"
              :busy="props.busy"
              @add-entry="emit('add-entry')"
              @remove-entry="emit('remove-entry', $event)"
            />
          </form>
          <section v-else-if="journalOpen" aria-label="Table journal">
            <EncounterJournalRecords :records="props.records" />
          </section>
          <template v-else-if="props.tableId">
            <div class="sticky top-0 z-10 grid gap-2 rounded-lg bg-default pb-2">
              <div class="flex items-end gap-2">
                <UFormField label="Table" class="min-w-0 flex-1">
                  <USelect
                    :model-value="props.tableId"
                    :items="tableOptions"
                    class="w-full"
                    @update:model-value="emit('select-table', $event)"
                  />
                </UFormField>
                <UButton color="neutral" variant="soft" icon="i-lucide-plus" @click="emit('begin-create')">New table</UButton>
              </div>
              <div class="flex flex-wrap gap-2">
                <UButton data-tutorial="encounter-draw" size="sm" icon="i-lucide-dices" :disabled="!props.canRoll" @click="emit('record')">Draw at random</UButton>
                <UButton
                  data-tutorial="encounter-journal"
                  ref="journal-trigger"
                  size="sm"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-book-open"
                  @click="switchJournalView(true)"
                >Show table journal</UButton>
              </div>
              <section aria-label="Latest result" aria-live="polite" class="max-h-40 overflow-y-auto">
                <EncounterJournalRecords v-if="props.records.length" :records="props.records.slice(0, 1)" />
              </section>
            </div>
            <p v-if="!props.table?.length" class="text-sm text-muted">Add entries to choose an encounter or roll a d100.</p>
            <template v-else>
              <p v-if="!props.canRoll" class="text-sm text-muted">Assign d100 ranges to enable random draws.</p>
              <ol class="divide-y divide-default rounded-lg border border-default">
                <li
                  v-for="(entry, index) in props.table"
                  :key="index"
                  class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 p-2"
                >
                  <span class="pt-1.5 font-mono text-xs tabular-nums text-muted">
                    {{ entry.rangeStart !== undefined && entry.rangeEnd !== undefined ? `${formatD100(entry.rangeStart)}–${formatD100(entry.rangeEnd)}` : '––' }}
                  </span>
                  <details v-if="entry.notes" class="group min-w-0 pt-1 [overflow-wrap:anywhere]">
                    <summary class="flex cursor-pointer list-none items-start gap-1 text-sm font-medium [&::-webkit-details-marker]:hidden">
                      <UIcon name="i-lucide-chevron-right" class="mt-0.5 size-4 shrink-0 text-muted group-open:rotate-90" />
                      {{ entry.title }}
                    </summary>
                    <p class="ml-5 mt-1 whitespace-pre-wrap text-sm text-muted">{{ entry.notes }}</p>
                  </details>
                  <p v-else class="min-w-0 pt-1 pl-5 text-sm font-medium [overflow-wrap:anywhere]">{{ entry.title }}</p>
                  <UButton size="xs" color="neutral" variant="soft" :aria-label="choiceLabel(entry.title, index)" @click="emit('record', index)">Choose</UButton>
                </li>
              </ol>
            </template>
          </template>
          <p v-else class="text-sm text-muted">This element has no encounter tables.</p>
        </template>
        <section v-else-if="props.mode === 'journal'" aria-label="Session results">
          <EncounterJournalRecords :records="props.records" show-table />
        </section>
      </div>
    </template>
    <template #footer>
      <template v-if="props.draft">
        <UButton color="neutral" variant="ghost" :disabled="props.busy" @click="emit('cancel-edit')">Cancel</UButton>
        <UButton v-if="props.draft.kind === 'remove'" color="error" :loading="props.busy" @click="emit('save')">Remove table</UButton>
        <UButton data-tutorial="encounter-save" v-else type="submit" :form="formId" :loading="props.busy">Save table</UButton>
      </template>
      <template v-else>
        <UButton v-if="journalOpen" color="neutral" variant="soft" icon="i-lucide-arrow-left" @click="switchJournalView(false)">Back to table</UButton>
        <template v-else-if="props.mode === 'table'">
          <UButton v-if="props.tableId" color="error" variant="ghost" @click="emit('begin-removal')">Remove table</UButton>
          <UButton data-tutorial="encounter-edit" v-if="props.tableId" @click="emit('begin-edit')">Edit table</UButton>
          <UButton data-tutorial="encounter-create" v-else @click="emit('begin-create')">Create table</UButton>
        </template>
        <UButton color="neutral" variant="ghost" @click="emit('close')">Close</UButton>
      </template>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import type { EncounterResult, EncounterTableDraft } from '../composables/editor-workflows/useEncounterTables'
import { formatD100 } from '../domain/encounter-ranges'
import type { EncounterEntry, EncounterTable } from '../domain/workspace-model'
import { maxNameLength } from '../domain/workspace-validation'
import { createDialogFocusTarget, restoreDialogFocus } from '../utils/dialog-focus'
import EncounterEntriesEditor from './EncounterEntriesEditor.vue'
import EncounterJournalRecords from './EncounterJournalRecords.vue'

const props = defineProps<{
  mode: 'table' | 'journal' | null
  opener: HTMLElement | null
  fallbackFocusTarget: HTMLElement | null
  ownerName: string
  tables: readonly EncounterTable[]
  tableId?: string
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
  'select-table': [id: string]
  'begin-create': []
  'begin-edit': []
  'set-table-name': [name: string]
  'begin-removal': []
  'add-entry': []
  'remove-entry': [key: number]
  'cancel-edit': []
  save: []
}>()

const formId = useId()
const viewStart = useTemplateRef<HTMLElement>('view-start')
const journalTrigger = useTemplateRef<{ $el: HTMLElement }>('journal-trigger')
const journalOpen = ref(false)
let tableScrollTop = 0
const title = computed(() => {
  if (props.mode === 'journal') return 'Encounter journal'
  return journalOpen.value ? 'Table journal' : 'Encounter table'
})
const description = computed(() => {
  if (props.mode === 'journal') return 'Encounters recorded for this Jump Cluster during the current session.'
  const tableName = journalOpen.value ? props.tables.find(table => table.id === props.tableId)?.name : undefined
  return tableName ? `${props.ownerName} · ${tableName}` : props.ownerName
})
const tableOptions = computed(() => props.tables.map(table => ({ label: table.name, value: table.id })))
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

function switchJournalView(open: boolean): void {
  const scrollBody = viewStart.value?.parentElement
  if (open) tableScrollTop = scrollBody?.scrollTop ?? 0
  journalOpen.value = open
  void nextTick(() => {
    if (props.mode !== 'table' || journalOpen.value !== open) return
    if (scrollBody) scrollBody.scrollTop = open ? 0 : tableScrollTop
    const target = open ? viewStart.value : journalTrigger.value?.$el
    target?.focus({ preventScroll: true })
  })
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

watch([() => props.mode, () => props.tableId, () => props.draft?.kind], () => { journalOpen.value = false })
watch(() => props.draft?.kind, () => {
  if (props.mode && !props.suspended) viewStart.value?.focus({ preventScroll: true })
}, { flush: 'post' })
</script>
