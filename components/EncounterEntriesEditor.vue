<template>
  <div class="grid gap-3">
    <p class="text-xs text-muted">Use inclusive d100 ranges from 00 to 99. Gaps give no encounter.</p>
    <ol v-if="draft.rows.length" class="divide-y divide-default rounded-lg border border-default">
      <li v-for="(row, index) in draft.rows" :key="row.key">
        <button
          type="button"
          class="grid w-full grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-2 px-3 py-2 text-left hover:bg-elevated/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
          :aria-expanded="expandedKey === row.key"
          :aria-controls="entryPanelId(row.key)"
          :aria-label="`Entry ${index + 1}: ${row.title.trim() || 'Untitled entry'}`"
          :disabled="busy"
          @click="expandedKey = expandedKey === row.key ? null : row.key"
        >
          <UIcon :name="expandedKey === row.key ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'" class="size-4 text-muted" />
          <span class="font-mono text-xs tabular-nums text-muted">{{ rangeLabel(row.rangeStart, row.rangeEnd) }}</span>
          <span class="truncate text-sm font-medium">{{ row.title.trim() || `Entry ${index + 1}` }}</span>
        </button>
        <div :id="entryPanelId(row.key)">
          <fieldset v-if="expandedKey === row.key" class="grid gap-2 border-t border-default p-3">
            <legend class="sr-only">Entry {{ index + 1 }}</legend>
            <UFormField :label="`Entry ${index + 1} title`" required>
              <UInput v-model="row.title" class="w-full" :maxlength="maxNameLength" required :disabled="busy" />
            </UFormField>
            <div class="grid grid-cols-2 gap-2">
              <UFormField label="From" required>
                <UInput v-model="row.rangeStart" class="w-full tabular-nums" inputmode="numeric" maxlength="2" placeholder="00" required :disabled="busy" />
              </UFormField>
              <UFormField label="To" required>
                <UInput v-model="row.rangeEnd" class="w-full tabular-nums" inputmode="numeric" maxlength="2" placeholder="99" required :disabled="busy" />
              </UFormField>
            </div>
            <UFormField :label="`Entry ${index + 1} notes`">
              <UTextarea v-model="row.notes" class="w-full" :rows="3" :disabled="busy" />
            </UFormField>
            <UButton
              class="justify-self-start"
              color="neutral"
              variant="ghost"
              icon="i-lucide-trash-2"
              :aria-label="`Remove entry ${index + 1}`"
              :disabled="busy"
              @click="emit('remove-entry', row.key)"
            >Remove entry</UButton>
          </fieldset>
        </div>
      </li>
    </ol>
    <UButton class="justify-self-start" color="neutral" variant="soft" icon="i-lucide-plus" :disabled="busy" @click="emit('add-entry')">Add entry</UButton>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue'
import type { EncounterTableDraft } from '../composables/editor-workflows/useEncounterTables'
import { maxNameLength } from '../domain/workspace-validation'

const props = defineProps<{ draft: Extract<EncounterTableDraft, { kind: 'edit' }>; busy: boolean }>()
const emit = defineEmits<{ 'add-entry': []; 'remove-entry': [key: number] }>()
const listId = useId()
const expandedKey = ref<number | null>(null)

function entryPanelId(key: number): string {
  return `${listId}-entry-${key}`
}

function rangeLabel(start: string, end: string): string {
  return start && end ? `${start.padStart(2, '0')}–${end.padStart(2, '0')}` : '––'
}

watch(() => props.draft.rows.at(-1)?.key, (key, previous) => {
  if (key === undefined || (previous !== undefined && key <= previous)) return
  expandedKey.value = key
  void nextTick(() => document.getElementById(entryPanelId(key))?.querySelector('input')?.focus())
})
</script>
