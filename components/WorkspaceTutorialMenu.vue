<template>
  <section class="grid gap-3" aria-labelledby="map-help-tutorials">
    <h3 id="map-help-tutorials" class="m-0 text-base font-semibold" tabindex="-1">Tutorials</h3>
    <div class="flex flex-wrap gap-2">
      <UButton variant="subtle" @click="emit('start', { guide: 'stellar-system', target: { zoneId } })">Build a stellar system</UButton>
      <UButton variant="subtle" @click="emit('start', { guide: 'connect-zones', target: { zoneId } })">Connect two Zones</UButton>
      <UButton variant="subtle" @click="emit('start', { guide: 'editor-basics', target: { zoneId } })">Inspect, save and share</UButton>
    </div>
    <UCollapsible>
      <UButton color="neutral" variant="outline" trailing-icon="i-lucide-chevron-down">Start a chapter</UButton>
      <template #content>
        <div class="mt-2 grid max-w-md gap-2">
          <UFormField label="Tutorial chapter">
            <USelect v-model="chapter" :items="chapters" class="w-full" />
          </UFormField>
          <UFormField v-if="choices.length" label="Tutorial target">
            <USelect v-model="selectedTarget" :items="choices" class="w-full" />
          </UFormField>
          <template v-if="prerequisite">
            <p class="m-0">Start with this chapter to create a target.</p>
            <UButton class="justify-self-start" variant="subtle" @click="chapter = prerequisite">
              {{ tutorialChapters[prerequisite] }}
            </UButton>
          </template>
          <UButton v-else class="justify-self-start" variant="subtle" @click="startChapter">Start chapter</UButton>
        </div>
      </template>
    </UCollapsible>
    <UCollapsible>
      <UButton color="neutral" variant="outline" trailing-icon="i-lucide-chevron-down">Feature tips</UButton>
      <template #content>
        <div class="mt-2 flex flex-wrap gap-2">
          <UButton v-for="tip in tutorialTips" :key="tip.id" variant="subtle" @click="emit('start', { tip: tip.id })">
            {{ tip.label }}
          </UButton>
        </div>
      </template>
    </UCollapsible>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { LocalWorkspace } from '../domain/workspace'
import { tutorialTips, type TutorialRequest } from '../composables/useWorkspaceTutorials'
import { tutorialChapters, tutorialChoices, tutorialPrerequisite, type TutorialChapter } from '../utils/editor-tutorial'

const props = defineProps<{ workspace: LocalWorkspace; preferredZoneId?: string | null }>()
const emit = defineEmits<{ start: [request: TutorialRequest] }>()
const chapter = ref<TutorialChapter>('star')
const selectedTarget = ref<string>()
const chapters = (Object.keys(tutorialChapters) as TutorialChapter[]).map(value => ({ value, label: tutorialChapters[value] }))
const zoneId = computed(() => props.workspace.cluster.systems.find(zone => zone.id === props.preferredZoneId)?.id
  ?? props.workspace.cluster.systems[0]!.id)
const choices = computed(() => tutorialChoices(props.workspace, chapter.value))
const prerequisite = computed(() => choices.value.length ? undefined : tutorialPrerequisite(props.workspace, chapter.value))

watch([chapter, choices], ([, options], previous) => {
  if (previous?.[0] === chapter.value && options.some(option => option.value === selectedTarget.value)) return
  selectedTarget.value = (options.find(option => option.zoneId === zoneId.value) ?? options[0])?.value
}, { immediate: true })

function startChapter() {
  const target = choices.value.find(option => option.value === selectedTarget.value)
  if (target || chapter.value === 'zone') {
    emit('start', { guide: chapter.value, target: target ?? { zoneId: zoneId.value } })
  }
}
</script>
