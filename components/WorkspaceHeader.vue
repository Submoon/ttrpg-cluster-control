<template>
  <UDashboardGroup class="static block overflow-visible" :persistent="false" storage-key="workspace-header">
    <UDashboardNavbar
      as="header"
      class="workspace-header"
      :class="{ 'workspace-header-compact-editor': compactEditorHeader }"
      :toggle="false"
      toggle-side="right"
      :ui="{ center: 'workspace-header-center' }"
      :inert="props.compactModalOpen ? true : undefined"
    >
      <template #left>
        <div class="workspace-header-brand" aria-label="TTRPG Cluster Control">
          <img class="workspace-header-mark" :src="logo" alt="" width="28" height="28" />
          <span class="workspace-header-wordmark">TTRPG Cluster Control</span>
        </div>
      </template>

      <template #default>
        <section
          v-if="workspace"
          class="workspace-header-cluster"
          aria-label="Current Jump Cluster"
        >
          <h1 :aria-labelledby="workspaceHeadingLabelId">
            <!-- The map name opens the Jump Cluster menu; it repeats the full name only when the header truncates it. -->
            <UDropdownMenu
              v-model:open="workspaceMenuOpen"
              :items="workspaceMenuItems"
              :modal="false"
              :content="{ side: 'bottom', align: 'center', sideOffset: 4, collisionPadding: 12 }"
              :ui="{ label: 'workspace-header-full-name', item: 'min-h-[var(--control-size)]' }"
            >
              <UButton
                class="workspace-control workspace-header-name-trigger"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="`${workspace.cluster.name}, Jump Cluster menu`"
              >
                <span :id="workspaceHeadingLabelId" ref="workspaceNameText" class="workspace-header-name-text">{{ workspace.cluster.name }}</span>
                <UIcon name="i-lucide-chevron-down" class="workspace-header-name-disclosure-icon" aria-hidden="true" />
              </UButton>
            </UDropdownMenu>
          </h1>
        </section>
        <section
          v-else-if="!workspace && props.publicTitle"
          class="workspace-header-cluster workspace-header-public"
          aria-label="Player map"
        >
          <span class="workspace-header-eyebrow">{{ props.publicEyebrow }}</span>
          <h1>{{ props.publicTitle }}</h1>
        </section>
      </template>

      <template #right>
        <div v-show="!compactEditorHeader" class="workspace-header-utilities">
          <slot name="player-actions" />
          <!-- While a map is open, project links leave the editing row for About. The landing page keeps the privacy
            policy visible because sign-in providers require it on the home page. -->
          <template v-if="!workspace">
            <NuxtLink v-if="props.showPrivacyLink" class="workspace-header-link" to="/privacy">
              Privacy policy
            </NuxtLink>
            <UButton
              class="workspace-control"
              :to="githubRepositoryUrl"
              target="_blank"
              rel="noopener"
              icon="i-lucide-github"
              color="neutral"
              variant="ghost"
              size="sm"
              :aria-label="githubLinkLabel"
              title="GitHub repository"
            />
          </template>
          <UDropdownMenu
            v-else
            :items="aboutItems"
            :modal="false"
            :content="{ align: 'end', sideOffset: 4, collisionPadding: 12 }"
            :ui="{ item: 'min-h-[var(--control-size)]' }"
          >
            <UButton class="workspace-control" color="neutral" variant="ghost" size="sm" trailing-icon="i-lucide-chevron-down">
              About
            </UButton>
          </UDropdownMenu>
          <UTooltip :text="themeToggleLabel">
            <UButton
              class="workspace-control"
              color="neutral"
              variant="ghost"
              size="sm"
              :icon="themeToggleIcon"
              :aria-label="themeToggleLabel"
              @click="colorMode.preference = nextColorMode"
            />
          </UTooltip>
          <span v-if="$slots['editor-actions']" class="workspace-header-divider" aria-hidden="true" />
          <slot name="editor-actions" />
        </div>
      </template>

      <template #toggle>
        <UDashboardSidebarToggle
          v-if="compactEditorHeader"
          ref="mobileMenuToggle"
          class="workspace-control workspace-mobile-menu-toggle lg:inline-flex"
          side="right"
          size="sm"
          :aria-label="mobileMenuOpen ? 'Close workspace menu' : 'Open workspace menu'"
          :aria-expanded="mobileMenuOpen"
        />
      </template>
    </UDashboardNavbar>

    <UDashboardSidebar
      v-if="compactEditorHeader"
      v-model:open="mobileMenuOpen"
      class="workspace-mobile-menu-sidebar"
      mode="slideover"
      side="right"
      toggle-side="right"
      :menu="{
        title: 'Workspace menu',
        description: 'Jump Cluster tools and settings',
        side: 'right',
        transition: false,
        content: { onCloseAutoFocus: restoreMenuToggleFocus },
      }"
      :ui="{
        root: 'lg:hidden',
        overlay: 'lg:block',
        content: 'lg:flex',
        header: 'h-auto min-h-14 items-start justify-between gap-3 py-4',
        body: 'border-t border-default py-3',
      }"
    >
      <template #header>
        <section v-if="workspace" class="workspace-mobile-menu-cluster" aria-label="Current Jump Cluster">
          <span class="workspace-header-eyebrow">Current Jump Cluster</span>
          <h2>{{ workspace.cluster.name }}</h2>
        </section>
      </template>
      <template #toggle>
        <UDashboardSidebarToggle class="lg:inline-flex" side="right" size="sm" aria-label="Close workspace menu" />
      </template>
      <UNavigationMenu
        as="nav"
        aria-label="Workspace options"
        orientation="vertical"
        color="neutral"
        :items="mobileOptions"
        :ui="{ root: 'w-full', link: 'min-h-11 gap-3 px-3 text-sm', list: 'gap-0.5' }"
      />
    </UDashboardSidebar>
  </UDashboardGroup>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
import type { DropdownMenuItem, NavigationMenuItem } from '@nuxt/ui'
import logo from '~/assets/cluster-control-logo-256.png'
import type { LocalWorkspace, StarSystem } from '../domain/workspace'

const props = withDefaults(defineProps<{
  workspace: LocalWorkspace | null
  activeView?: 'cluster' | 'system'
  selectedSystem?: StarSystem | null
  compactModalOpen?: boolean
  isCompactViewport?: boolean
  showPrivacyLink?: boolean
  hasFieldDraft?: boolean
  publicTitle?: string
  publicEyebrow?: string
}>(), {
  activeView: 'cluster',
  selectedSystem: null,
  compactModalOpen: false,
  isCompactViewport: false,
  publicEyebrow: 'Player view',
})

const emit = defineEmits<{
  'open-fields': []
  'open-help': []
  'open-cluster-details': []
  'rename-cluster': []
}>()

const githubRepositoryUrl = 'https://github.com/Submoon/ttrpg-cluster-control'
const githubLinkLabel = 'GitHub repository (opens in a new tab)'
const workspace = computed(() => props.workspace)
const colorMode = useColorMode()
const mobileMenuOpen = defineModel<boolean>('mobileMenuOpen', { default: false })
const workspaceMenuOpen = ref(false)
const workspaceHeadingLabelId = `workspace-header-name-${useId()}`
const mobileMenuToggle = ref<{ $el?: HTMLElement } | null>(null)
const compactEditorHeader = computed(() => Boolean(workspace.value && props.isCompactViewport))
const nextColorMode = computed(() => colorMode.value === 'dark' ? 'light' : 'dark')
// The theme icon names the mode a click switches to; it renders after hydration so it never flips on load.
const colorModeHydrated = ref(false)
onMounted(() => { colorModeHydrated.value = true })
const themeToggleLabel = computed(() => colorModeHydrated.value ? `Switch to ${nextColorMode.value} mode` : 'Switch color mode')
const themeToggleIcon = computed(() => !colorModeHydrated.value
  ? 'i-lucide-sun-moon'
  : nextColorMode.value === 'dark' ? 'i-lucide-moon' : 'i-lucide-sun')
// Settings and Help already sit in the header and the compact menu; this menu only holds Jump Cluster actions.
const workspaceNameText = ref<HTMLElement | null>(null)
const workspaceNameTruncated = ref(false)
watch(workspaceMenuOpen, (open) => {
  const name = workspaceNameText.value
  if (open && name) workspaceNameTruncated.value = name.scrollWidth > name.clientWidth
})
const workspaceMenuItems = computed<DropdownMenuItem[][]>(() => [
  ...(workspaceNameTruncated.value ? [[{ type: 'label' as const, label: workspace.value?.cluster.name ?? '' }]] : []),
  [
    { label: 'Jump Cluster details', icon: 'i-lucide-info', onSelect: () => emit('open-cluster-details') },
    { label: 'Rename Jump Cluster…', icon: 'i-lucide-pencil', onSelect: () => emit('rename-cluster') },
  ],
])
const aboutItems = computed<DropdownMenuItem[]>(() => [
  ...(props.showPrivacyLink ? [{
    label: 'Privacy policy',
    icon: 'i-lucide-shield',
    to: '/privacy',
    target: '_blank',
    'aria-label': 'Privacy policy (opens in a new tab)',
  }] : []),
  {
    label: 'GitHub repository',
    icon: 'i-lucide-github',
    to: githubRepositoryUrl,
    target: '_blank',
    'aria-label': githubLinkLabel,
  },
])
const mobileOptions = computed<NavigationMenuItem[]>(() => [
  {
    label: 'Help',
    icon: 'i-lucide-circle-help',
    'aria-haspopup': 'dialog',
    onClick: () => emit('open-help'),
  },
  {
    label: 'Settings',
    icon: 'i-lucide-settings',
    badge: props.hasFieldDraft ? { label: 'Draft', color: 'warning', variant: 'subtle' } : undefined,
    'aria-label': 'Open settings',
    'aria-haspopup': 'dialog',
    onClick: () => emit('open-fields'),
  },
  {
    label: `Switch to ${nextColorMode.value} mode`,
    icon: nextColorMode.value === 'dark' ? 'i-lucide-moon' : 'i-lucide-sun',
    onClick: () => { colorMode.preference = nextColorMode.value },
  },
  ...(props.showPrivacyLink ? [{
    label: 'Privacy policy',
    icon: 'i-lucide-shield',
    to: '/privacy',
    target: '_blank',
    rel: 'noopener',
    'aria-label': 'Privacy policy (opens in a new tab)',
  }] : []),
  {
    label: 'GitHub repository',
    icon: 'i-lucide-github',
    to: githubRepositoryUrl,
    target: '_blank',
    rel: 'noopener',
    'aria-label': githubLinkLabel,
  },
])

function restoreMenuToggleFocus(event: Event): void {
  event.preventDefault()
  void nextTick(focusMobileMenuToggle)
}

function focusMobileMenuToggle(): HTMLElement | null {
  const target = mobileMenuToggle.value?.$el
  if (!target?.isConnected || target.closest('[inert], [aria-hidden="true"]') || target.getClientRects().length === 0) return null
  target.focus({ preventScroll: true })
  return target
}

defineExpose({ focusMobileMenuToggle })

watch(compactEditorHeader, isCompact => {
  if (!isCompact) mobileMenuOpen.value = false
})

watch(() => workspace.value?.cluster.id, () => {
  workspaceMenuOpen.value = false
  mobileMenuOpen.value = false
})
</script>

<style scoped>
/* App chrome is a full-width band with a bottom rule; map chrome floats as cards below it. Equal side columns keep the
   map name on the same centre line as the map command bar. */
:global(.workspace-header) {
  position: relative;
  z-index: 20;
  height: auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  min-width: 0;
  min-height: 3.25rem;
  align-items: center;
  gap: clamp(0.75rem, 2vw, 1.75rem);
  border: 0;
  border-bottom: 1px solid var(--line-soft);
  border-radius: 0;
  padding: 0.45rem clamp(0.75rem, 1.8vw, 1.5rem);
  background: var(--panel-bg);
  color: var(--text-primary);
}

:global(.workspace-header [data-slot="left"]) {
  grid-column: 1;
  min-width: 0;
}

:global(.workspace-header [data-slot="center"]) {
  grid-column: 2;
  display: flex;
  min-width: 0;
  justify-content: center;
}

:global(.workspace-header [data-slot="right"]) {
  grid-column: 3;
  min-width: 0;
  justify-content: flex-end;
}

.workspace-header-brand,
.workspace-header-utilities {
  display: flex;
  min-width: 0;
  align-items: center;
}

.workspace-header-brand {
  flex: 0 0 auto;
  gap: 0.55rem;
  color: var(--text-primary);
  white-space: nowrap;
}

.workspace-header-mark {
  flex: none;
}

/* The product name stays quieter than the map being edited. */
.workspace-header-wordmark {
  color: var(--text-secondary);
  font-family: Georgia, serif;
  font-size: 0.9rem;
}

.workspace-header-eyebrow {
  color: var(--text-muted);
  font-size: 0.75rem;
}

.workspace-header-cluster {
  display: grid;
  min-width: 0;
  flex: 1 1 auto;
  justify-items: center;
  gap: 0.18rem;
  text-align: center;
}

.workspace-header-cluster h1 {
  max-width: min(42vw, 34rem);
  margin: 0;
  overflow: hidden;
  color: var(--text-primary);
  font-family: Georgia, serif;
  font-size: 1.2rem;
  font-weight: 500;
  line-height: 1.1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.workspace-header-name-trigger {
  max-width: 100%;
  justify-content: center;
  color: inherit;
  font: inherit;
  font-weight: inherit;
}

.workspace-header-name-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.workspace-header-name-disclosure-icon {
  flex: none;
  color: var(--text-muted);
}

:global(.workspace-header-full-name) {
  max-width: min(70vw, 28rem);
  color: var(--text-primary);
  font-family: Georgia, serif;
  font-size: 0.95rem;
  font-weight: 500;
  white-space: normal;
  overflow-wrap: anywhere;
}

.workspace-header-link {
  color: var(--text-secondary);
  font-size: 0.8125rem;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.workspace-header-link:hover { color: var(--text-primary); }

.workspace-header-divider {
  align-self: stretch;
  width: 1px;
  margin-block: 0.35rem;
  background: var(--line-soft);
}

.workspace-header-public h1 {
  max-width: min(44vw, 38rem);
  font-size: clamp(1rem, 1.45vw, 1.25rem);
}

.workspace-header-utilities {
  flex: 0 0 auto;
  justify-content: flex-end;
  gap: 0.5rem;
}


.workspace-mobile-menu-cluster {
  display: grid;
  min-width: 0;
  gap: 0.35rem;
}

.workspace-mobile-menu-cluster h2 {
  margin: 0;
  color: var(--text-primary);
  font-family: Georgia, serif;
  font-size: 1.2rem;
  font-weight: 500;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

@media (max-width: 760px), (max-height: 600px) {
  :global(.workspace-header) {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem 0.65rem;
    padding: 0.45rem 0.6rem;
  }

  :global(.workspace-header [data-slot="center"]) {
    order: 3;
    flex: 1 1 100%;
    justify-content: flex-start;
  }

  :global(.workspace-header [data-slot="right"]) {
    flex: 0 1 auto;
  }

  :global(.workspace-header-compact-editor [data-slot="center"]) {
    display: flex;
    order: 0;
    flex: 1 1 0;
  }

  :global(.workspace-header-compact-editor [data-slot="left"]) {
    flex: 0 0 auto;
  }

  .workspace-header-compact-editor .workspace-header-wordmark { display: none; }
  .workspace-header-compact-editor .workspace-header-cluster h1 { max-width: 100%; }
  .workspace-header-compact-editor .workspace-header-cluster { width: 100%; }

  :global(.workspace-header-compact-editor [data-slot="right"]) {
    flex: 0 0 auto;
  }

  .workspace-header-brand {
    flex: 1 1 auto;
  }


  .workspace-header-cluster {
    order: 3;
    flex: 1 1 100%;
    justify-items: start;
    text-align: left;
  }

  .workspace-header-cluster h1 {
    max-width: min(76vw, 30rem);
  }

  .workspace-header-public h1 { max-width: min(66vw, 30rem); }

  .workspace-header-utilities {
    flex: 0 1 auto;
    gap: 0.3rem;
  }

}
</style>
