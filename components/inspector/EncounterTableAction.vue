<template>
  <UButton
    block
    size="sm"
    class="w-full justify-center"
    color="neutral"
    variant="soft"
    icon="i-lucide-dices"
    @click="emit('open', $event.currentTarget)"
  >Encounter table</UButton>
</template>

<script setup lang="ts">
const emit = defineEmits<{ open: [opener: EventTarget | null] }>()
</script>
