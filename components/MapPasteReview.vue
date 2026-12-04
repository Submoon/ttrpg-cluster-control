<template>
  <UModal
    :open="review !== null"
    title="Review paste"
    description="Check these changes before adding the independent copy."
    :content="{ onCloseAutoFocus: returnFocus }"
    :ui="{ content: 'max-h-[calc(100dvh-2rem)] overflow-hidden', body: 'min-h-0 overflow-y-auto' }"
    @update:open="open => { if (!open) emit('cancel') }"
  >
    <template #body>
      <div v-if="review" class="grid gap-4">
        <section v-if="review.keyChanges.length" aria-label="Location key replacements">
          <h3 class="text-sm font-semibold">Location key replacements</h3>
          <ul class="list-disc ps-5">
            <li v-for="change in review.keyChanges" :key="change.replacementKey" class="break-words">
              {{ change.name }} · {{ change.originalKey }} → {{ change.replacementKey }}
            </li>
          </ul>
        </section>
        <section v-if="review.detached.length" aria-label="External references omitted">
          <h3 class="text-sm font-semibold">External references omitted</h3>
          <ul class="list-disc ps-5">
            <li v-for="(item, index) in review.detached" :key="index" class="break-words">{{ item }}</li>
          </ul>
        </section>
        <section v-if="review.fieldChanges.length" aria-label="Destination Field changes">
          <h3 class="text-sm font-semibold">Destination Field changes</h3>
          <ul class="list-disc ps-5">
            <li v-for="(item, index) in review.fieldChanges" :key="index" class="break-words">{{ item }}</li>
          </ul>
        </section>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap justify-end gap-2">
        <UButton color="neutral" variant="ghost" @click="emit('cancel')">Cancel</UButton>
        <UButton color="primary" @click="emit('confirm')">Paste copy</UButton>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { MapPasteProposal } from '../utils/workspace-map-copy'

defineProps<{ review: Pick<MapPasteProposal, 'keyChanges' | 'detached' | 'fieldChanges'> | null }>()
const emit = defineEmits<{ cancel: []; confirm: []; 'return-focus': [content: Element | null] }>()

function returnFocus(event: Event): void {
  event.preventDefault()
  emit('return-focus', event.target instanceof Element ? event.target : null)
}
</script>
