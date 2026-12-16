<template>
  <div class="grid min-w-0 gap-1.5">
    <div :class="props.labeledSelect ? 'grid min-w-0 gap-1.5' : 'flex min-w-0 flex-wrap items-center justify-between gap-2'">
      <span class="text-sm font-medium">{{ sectionLabel }}</span>
      <USelect
        v-if="props.labeledSelect"
        class="w-full min-w-0"
        :ui="{ value: 'whitespace-normal text-start break-words' }"
        :id="props.focusTargetId"
        :model-value="props.modelValue"
        :items="publicationModes.map(mode => ({ label: publicationPresentation(mode).label, value: mode }))"
        :aria-label="sectionLabel"
        :aria-describedby="describedBy"
        :disabled="props.disabled"
        @update:model-value="emit('select', $event)"
      />
      <div
        v-else
        :id="props.focusTargetId"
        role="group"
        :aria-label="sectionLabel"
        :aria-describedby="describedBy"
        :aria-invalid="props.invalid ? 'true' : undefined"
        :tabindex="props.focusTargetId ? -1 : undefined"
        class="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--line-soft)] bg-[var(--panel-soft)] p-1"
      >
        <UTooltip
          v-for="mode in publicationModes"
          :key="mode"
          :text="publicationPresentation(mode).label"
          :ui="{ content: 'data-[state=closed]:animate-none!' }"
        >
          <UButton
            :aria-label="`Set visibility to ${publicationPresentation(mode).label}`"
            :aria-pressed="props.modelValue === mode"
            :disabled="props.disabled"
            :color="props.modelValue === mode ? 'primary' : 'neutral'"
            :variant="props.modelValue === mode ? 'soft' : 'ghost'"
            class="size-9 min-h-9 min-w-9 justify-center px-0"
            size="sm"
            type="button"
            @click="emit('select', mode)"
          >
            <UIcon :name="publicationPresentation(mode).icon" class="size-4" aria-hidden="true" />
          </UButton>
        </UTooltip>
      </div>
    </div>
    <p :id="statusId" class="m-0 flex items-start gap-1.5 text-xs leading-relaxed text-[var(--text-muted)]" aria-live="polite">
      <UIcon v-if="status.parentBlocked" name="i-lucide-lock-keyhole" aria-hidden="true" class="mt-0.5 shrink-0" />
      <span>{{ status.description }}</span>
    </p>
    <details v-if="props.draft" class="text-xs leading-relaxed text-[var(--text-muted)]">
      <summary class="cursor-pointer">How player visibility works in Edit</summary>
      <p class="mt-1">
        Preview player view uses applied changes. Apply this edit to change what players can see.
        <template v-if="props.presentationContext !== 'system'">
          Revealed objects can show their Player text. GM notes stay private.
        </template>
      </p>
    </details>
  </div>
</template>

<script setup lang="ts">
import type { PublicationMode } from '../domain/workspace'
import { publicationModes, publicationPresentation, publicationStatus } from '../utils/publication-presentation'

const props = defineProps<{
  modelValue: PublicationMode
  parentPublication?: PublicationMode
  disabled?: boolean
  draft?: boolean
  label?: string
  focusTargetId?: string
  describedBy?: string
  invalid?: boolean
  presentationContext?: 'object' | 'system'
  labeledSelect?: boolean
}>()

const emit = defineEmits<{
  select: [mode: PublicationMode]
}>()

const sectionLabel = computed(() => props.label ?? (props.draft ? 'Draft visibility' : 'Configured visibility'))
const statusId = useId()
const describedBy = computed(() => props.describedBy ? `${statusId} ${props.describedBy}` : statusId)
const status = computed(() => publicationStatus(
  props.modelValue,
  props.parentPublication,
  props.presentationContext,
))
</script>
