import { computed, onBeforeUnmount, ref, type Ref } from 'vue'
import type { TransitionDecision, TransitionGuard, TransitionOptions } from './types'
import type { ChartNamesSession } from './useChartNamesSession'
import type { RouteInspectorSession } from './useRouteInspectorSession'
import type { AnnotationDraft, useMapAnnotations } from './useMapAnnotations'

/** Owns pending Apply/Discard/Stay sequencing across independent parent-owned draft sessions. */
export function useEditorTransitions(options: {
  chart: {
    session: Ref<ChartNamesSession | null>
    editing: Ref<boolean>
    hasUncommittedNames: Readonly<Ref<boolean>>
    apply(onApplied?: () => void): Promise<boolean>
    discard(sessionId?: number): void
  }
  entity: {
    session: Readonly<Ref<{ id: number } | null>>
    hasModified: Readonly<Ref<boolean>>
    apply(sessionId?: number, onApplied?: () => void): Promise<boolean>
    discard(sessionId?: number): void
  }
  route: {
    session: Readonly<Ref<RouteInspectorSession | null>>
    hasModified: Readonly<Ref<boolean>>
    apply(sessionId: number, onApplied?: () => void): Promise<boolean>
    discard(sessionId?: number): void
  }
  annotation?: Pick<ReturnType<typeof useMapAnnotations>, 'draft' | 'busy' | 'save' | 'cancel'>
  clearEditorError(): void
  beforeWorkspaceOperation?(): Promise<boolean>
}) {
  const { chart, entity, route, annotation, clearEditorError } = options
  const transitionGuard = ref<TransitionGuard>(null)
  const chartNamesDialogOpen = computed(() => transitionGuard.value !== null)
  let pendingTransition: {
    leaveChart: boolean
    leaveEntitySession: boolean
    leaveRouteSession: boolean
    chartSessionId: number | null
    entitySessionId: number | null
    routeSessionId: number | null
    annotationDraft: AnnotationDraft | null
    resolve: (accepted: boolean) => void
    choiceInFlight: boolean
    isCurrent: () => boolean
    onDraftApplied?: () => void
  } | null = null

  /**
   * Resolves only the drafts named by this transition; a second pending request is rejected.
   * Apply means the controller published memory; the workspace owner reports durable save completion separately.
   */
  async function resolveTransition(
    transition: TransitionOptions = {},
    isCurrent: () => boolean = () => true,
  ): Promise<boolean> {
    if (pendingTransition || !isCurrent()) return false
    if (options.beforeWorkspaceOperation && !await options.beforeWorkspaceOperation()) return false
    if (pendingTransition || !isCurrent()) return false

    const leaveChart = transition.leaveChart !== false
    const leaveEntitySession = transition.leaveEntitySession !== false
    const leaveRouteSession = transition.leaveRouteSession !== false
    const hasChartDraft = leaveChart && chart.session.value !== null
    const chartNeedsResolution = hasChartDraft && chart.hasUncommittedNames.value
    const entityNeedsResolution = leaveEntitySession && entity.hasModified.value
    const routeNeedsResolution = leaveRouteSession && route.hasModified.value
    const annotationDraft = annotation?.draft.value ?? null
    if (annotationDraft && annotation?.busy.value) return false
    if (!chartNeedsResolution && !entityNeedsResolution && !routeNeedsResolution && !annotationDraft) {
      if (hasChartDraft) chart.discard()
      if (leaveEntitySession && entity.session.value) entity.discard(entity.session.value.id)
      if (leaveRouteSession && route.session.value) route.discard(route.session.value.id)
      return true
    }
    if (transition.resolveDrafts === false) return false

    return new Promise(resolve => {
      pendingTransition = {
        leaveChart,
        leaveEntitySession,
        leaveRouteSession,
        chartSessionId: chart.session.value?.id ?? null,
        entitySessionId: entity.session.value?.id ?? null,
        routeSessionId: route.session.value?.id ?? null,
        annotationDraft,
        resolve,
        choiceInFlight: false,
        isCurrent,
        onDraftApplied: transition.onDraftApplied,
      }
      transitionGuard.value = chartNeedsResolution ? 'chart' : entityNeedsResolution || routeNeedsResolution ? 'inspector' : 'annotation'
    })
  }

  function finishPendingTransition(accepted: boolean): void {
    const pending = pendingTransition
    if (!pending) return
    pendingTransition = null
    transitionGuard.value = null
    pending.resolve(accepted)
  }

  /** Cancels a pending draft transition when its owning workspace is replaced. */
  function cancelPendingTransition(): void {
    finishPendingTransition(false)
  }

  function advancePendingTransition(): void {
    const pending = pendingTransition
    if (!pending) return
    if (!pending.isCurrent()) {
      finishPendingTransition(false)
      return
    }
    const chartDraft = pending.leaveChart ? chart.session.value : null
    if (chartDraft && chartDraft.id !== pending.chartSessionId) {
      finishPendingTransition(false)
      return
    }
    if (!chartDraft) pending.chartSessionId = null
    if (chartDraft && chart.hasUncommittedNames.value) {
      transitionGuard.value = 'chart'
      return
    }
    const entityDraft = pending.leaveEntitySession ? entity.session.value : null
    if (entityDraft && entityDraft.id !== pending.entitySessionId) {
      finishPendingTransition(false)
      return
    }
    if (!entityDraft) pending.entitySessionId = null
    if (entityDraft && entity.hasModified.value) {
      transitionGuard.value = 'inspector'
      return
    }
    const routeDraft = pending.leaveRouteSession ? route.session.value : null
    if (routeDraft && routeDraft.id !== pending.routeSessionId) {
      finishPendingTransition(false)
      return
    }
    if (!routeDraft) pending.routeSessionId = null
    if (routeDraft && route.hasModified.value) {
      transitionGuard.value = 'inspector'
      return
    }
    if (pending.annotationDraft) {
      if (annotation?.draft.value !== pending.annotationDraft) {
        finishPendingTransition(false)
        return
      }
      transitionGuard.value = 'annotation'
      return
    }
    if (chartDraft && pending.leaveChart) chart.discard(chartDraft.id)
    if (entityDraft && pending.leaveEntitySession) entity.discard(entityDraft.id)
    if (routeDraft && pending.leaveRouteSession) route.discard(routeDraft.id)
    finishPendingTransition(true)
  }

  async function resolveTransitionChoice(decision: TransitionDecision): Promise<void> {
    const pending = pendingTransition
    const guard = transitionGuard.value
    if (!pending || !guard || pending.choiceInFlight) return
    if (!pending.isCurrent()) {
      finishPendingTransition(false)
      return
    }
    pending.choiceInFlight = true
    const onApplied = () => {
      if (pendingTransition === pending) pending.onDraftApplied?.()
    }
    try {
      if (decision === 'stay') {
        if (guard === 'chart' && chart.session.value?.id === pending.chartSessionId) chart.editing.value = true
        finishPendingTransition(false)
        return
      }
      if (guard === 'annotation') {
        if (!annotation || annotation.draft.value !== pending.annotationDraft || annotation.busy.value) {
          finishPendingTransition(false)
          return
        }
        if (decision === 'apply') {
          if (!await annotation.save(onApplied)) {
            if (pendingTransition === pending) finishPendingTransition(false)
            return
          }
        } else {
          annotation.cancel()
        }
        if (pendingTransition !== pending) return
        if (annotation.draft.value) {
          finishPendingTransition(false)
          return
        }
        pending.annotationDraft = null
        advancePendingTransition()
        return
      }
      if (guard === 'chart') {
        const chartDraft = chart.session.value
        if (!chartDraft) {
          pending.chartSessionId = null
          advancePendingTransition()
          return
        }
        if (chartDraft.id !== pending.chartSessionId) {
          finishPendingTransition(false)
          return
        }
        if (decision === 'apply') {
          if (!await chart.apply(onApplied)) {
            if (pendingTransition !== pending) return
            finishPendingTransition(false)
            return
          }
          if (pendingTransition !== pending) return
          if (chart.session.value) {
            finishPendingTransition(false)
            return
          }
          pending.chartSessionId = null
        } else {
          chart.discard(chartDraft.id)
          pending.chartSessionId = null
        }
        if (pendingTransition !== pending) return
        advancePendingTransition()
        return
      }

      const routeDraft = route.session.value
      if (pending.leaveRouteSession && routeDraft && routeDraft.id !== pending.routeSessionId) {
        finishPendingTransition(false)
        return
      }
      if (pending.leaveRouteSession && routeDraft && route.hasModified.value) {
        if (decision === 'apply') {
          if (!await route.apply(routeDraft.id, onApplied)) {
            if (pendingTransition !== pending) return
            finishPendingTransition(false)
            return
          }
          if (pendingTransition !== pending) return
          if (!pending.isCurrent()) {
            finishPendingTransition(false)
            return
          }
          const nextRouteSession = route.session.value
          if (nextRouteSession?.id === routeDraft.id) {
            finishPendingTransition(false)
            return
          }
          if (nextRouteSession && !(routeDraft.routeId === null
            && nextRouteSession.routeId === null && !route.hasModified.value)) {
            finishPendingTransition(false)
            return
          }
          pending.routeSessionId = nextRouteSession?.id ?? null
        } else {
          route.discard(routeDraft.id)
          pending.routeSessionId = null
        }
      } else if (pending.leaveRouteSession && !routeDraft) {
        pending.routeSessionId = null
      }
      const entityDraft = entity.session.value
      if (pending.leaveEntitySession && entityDraft && entityDraft.id !== pending.entitySessionId) {
        finishPendingTransition(false)
        return
      }
      if (pending.leaveEntitySession && entityDraft && entity.hasModified.value) {
        if (decision === 'apply') {
          if (!await entity.apply(entityDraft.id, onApplied)) {
            if (pendingTransition !== pending) return
            finishPendingTransition(false)
            return
          }
          if (pendingTransition !== pending) return
          if (entity.session.value) {
            finishPendingTransition(false)
            return
          }
          pending.entitySessionId = null
        } else {
          entity.discard(entityDraft.id)
          pending.entitySessionId = null
        }
      } else if (pending.leaveEntitySession && !entityDraft) {
        pending.entitySessionId = null
      }
      if (pendingTransition !== pending) return
      clearEditorError()
      advancePendingTransition()
    } finally {
      if (pendingTransition === pending) pending.choiceInFlight = false
    }
  }

  onBeforeUnmount(() => finishPendingTransition(false))

  return { transitionGuard, chartNamesDialogOpen, resolveTransition, resolveTransitionChoice, cancelPendingTransition }
}
