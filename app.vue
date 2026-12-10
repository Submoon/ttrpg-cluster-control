<template>
  <UApp :toaster="{ ui: { viewport: 'app-toast-viewport' } }">
    <NuxtPage />
  </UApp>
</template>

<style>
/* Tutorial invitations leave the map tools reachable while their buttons remain interactive. */
.app-toast-viewport:has(.editor-tutorial-invitation) {
  bottom: calc(5.5rem + env(safe-area-inset-bottom));
  pointer-events: none;
}

.app-toast-viewport .editor-tutorial-invitation {
  pointer-events: none;
}

.editor-tutorial-invitation button {
  pointer-events: auto;
}

body:has(.workspace-add-menu[data-map-obstruction], [data-tutorial="annotation-placement"], [data-tutorial="annotation-save"])
  .app-toast-viewport .editor-tutorial-invitation {
  visibility: hidden;
}

/* Keep global notifications above the Fields dialog actions. */
body:has(.field-definitions-modal[data-state='open']) .app-toast-viewport {
  bottom: calc(7rem + env(safe-area-inset-bottom));
}
</style>
