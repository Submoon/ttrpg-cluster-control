<template>
  <p v-if="!records.length" class="text-sm text-muted">No encounters recorded in this session.</p>
  <ol v-else class="grid gap-2">
    <li v-for="(result, index) in records" :key="records.length - index" class="rounded-lg border border-default bg-elevated/50 p-3">
      <p class="text-xs text-muted [overflow-wrap:anywhere]">
        <template v-if="showTable">{{ result.ownerName }} · {{ result.tableName }} · </template>
        {{ result.method === 'manual' ? 'Manual choice' : 'Random draw' }}
        <template v-if="result.roll !== undefined"> · Rolled {{ formatD100(result.roll) }}</template>
      </p>
      <p class="mt-1 font-medium [overflow-wrap:anywhere]">{{ result.title }}</p>
      <p v-if="result.notes" class="mt-1 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{{ result.notes }}</p>
    </li>
  </ol>
</template>

<script setup lang="ts">
import type { EncounterResult } from '../composables/editor-workflows/useEncounterTables'
import { formatD100 } from '../domain/encounter-ranges'

defineProps<{ records: readonly EncounterResult[]; showTable?: boolean }>()
</script>
