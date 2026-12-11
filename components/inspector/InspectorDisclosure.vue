<template>
  <UCollapsible v-model:open="open" :unmount-on-hide="false" class="entity-inspector-disclosure">
    <UButton color="neutral" variant="ghost" class="entity-inspector-disclosure-trigger" :aria-label="label" :aria-describedby="summary ? summaryId : undefined">
      <UIcon :name="open ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'" aria-hidden="true" />
      <span><span class="block">{{ label }}</span><span v-if="summary" :id="summaryId" class="entity-inspector-subtitle block">{{ summary }}</span></span>
    </UButton>
    <template #content><div class="entity-inspector-disclosure-content"><slot /></div></template>
  </UCollapsible>
</template>

<script setup lang="ts">
defineProps<{ label: string; summary?: string }>()
const summaryId = useId()
const open = defineModel<boolean>('open', { default: false })
</script>
