<template>
  <Teleport v-if="invitation" defer :to="container">
    <aside class="editor-tutorial-invitation" aria-label="Tutorial invitation">
      <div role="status">
        <p class="m-0 font-semibold">{{ invitation.title }}</p>
        <p v-if="invitation.description" class="mt-1 mb-0 text-sm text-muted">{{ invitation.description }}</p>
      </div>
      <div class="mt-3 flex flex-wrap gap-2">
        <UButton size="sm" :aria-label="invitation.actionLabel" @click="invitation.start">
          {{ invitation.label }}
        </UButton>
        <UButton size="sm" color="neutral" variant="ghost" @click="emit('dismiss')">Later</UButton>
      </div>
    </aside>
  </Teleport>
</template>

<script setup lang="ts">
import type { TutorialInvitation } from '../composables/useWorkspaceTutorials'

defineProps<{ invitation?: TutorialInvitation; container: string }>()
const emit = defineEmits<{ dismiss: [] }>()
</script>

<style>
.editor-tutorial-invitation {
  position: fixed;
  z-index: 20;
  inset: 36% auto auto 50%;
  translate: -50% -50%;
  box-sizing: border-box;
  width: min(21rem, calc(100vw - 2rem));
  padding: 0.875rem;
  border: 1px solid var(--line);
  border-radius: 0.5rem;
  background: var(--panel-bg);
  color: var(--text-primary);
  box-shadow: 0 0.5rem 1.75rem rgb(0 0 0 / 22%);
  pointer-events: none;
}

.editor-tutorial-invitation button {
  pointer-events: auto;
}

/* Preserve the placement surface and allow the Add palette to take precedence. */
body:has(.workspace-add-menu[data-map-obstruction], [data-tutorial="annotation-placement"], [data-tutorial="annotation-save"])
  .editor-tutorial-invitation {
  visibility: hidden;
}
</style>
