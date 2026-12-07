/** Owns one independent D3 camera for a continuous public player map. */
import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { easeCubicInOut, interpolateZoom, select, zoom, zoomIdentity, type ZoomBehavior } from 'd3'
import type { PlayerUsableRectReader } from '../utils/player-inspection'
import { fitPlayerContinuousTarget } from '../utils/player-continuous-map-layout'
import {
  clientRectToSvgViewportRect,
  clampMapViewport,
  fitMapViewport,
  getSvgViewportRect,
  MAP_ZOOM_MAX_SCALE,
  MAP_ZOOM_MIN_SCALE,
  svgViewportExtent,
  type MapViewport,
  type SvgViewportRect as CameraBounds,
} from '../utils/map-zoom'

interface PlayerContinuousMapViewportOptions {
  element: Readonly<Ref<SVGSVGElement | null>>
  contentBounds: Readonly<Ref<CameraBounds>>
  active: Readonly<Ref<boolean>>
  navigationEnabled: Readonly<Ref<boolean>>
  getUsableClientRect: Readonly<Ref<PlayerUsableRectReader | undefined>>
  onCameraChange?: (camera: MapViewport) => void
  onManualCameraInteraction?: () => void
}

interface MousePan {
  pointerId: number
  element: SVGSVGElement
  view: Window
  startClientX: number
  startClientY: number
  lastClientX: number
  lastClientY: number
  dragging: boolean
}

/**
 * Keeps camera state in the mounted player view. It reads only the public scene bounds supplied by
 * its caller and never writes or derives state from the Warden editor.
 */
export function usePlayerContinuousMapViewport(options: PlayerContinuousMapViewportOptions) {
  const camera = ref<MapViewport>({ x: 0, y: 0, k: 1 })
  const minimumScale = ref(MAP_ZOOM_MIN_SCALE)
  const svgPixelScale = ref(1)
  const cameraInitialized = ref(false)
  const acceptsInput = computed(() => options.active.value && options.navigationEnabled.value)
  const canZoomIn = computed(() => acceptsInput.value && camera.value.k < MAP_ZOOM_MAX_SCALE - 0.001)
  const canZoomOut = computed(() => acceptsInput.value && camera.value.k > minimumScale.value + 0.001)
  const sceneTransform = computed(() => `translate(${camera.value.x} ${camera.value.y}) scale(${camera.value.k})`)
  let zoomBehavior: ZoomBehavior<SVGSVGElement, unknown> | undefined
  let resizeObserver: ResizeObserver | undefined
  let disposed = false
  let mousePan: MousePan | undefined
  let draggedClick: { view: Window; pointerId: number; timeout: number } | undefined
  let wheelFrame: number | undefined
  let pendingWheelCamera: MapViewport | undefined
  let applyingCamera = false
  const cameraFlight = ref<number>()
  const cameraInFlight = computed(() => cameraFlight.value !== undefined)

  onMounted(() => {
    attachZoom()
    measureSvg()
    const element = options.element.value
    if (typeof ResizeObserver !== 'undefined' && element) {
      resizeObserver = new ResizeObserver(() => {
        measureSvg()
        if (!cameraInitialized.value) fitPlayerMap()
      })
      resizeObserver.observe(element)
    }
    if (options.active.value) fitPlayerMap()
  })

  onBeforeUnmount(() => {
    disposed = true
    cancelCameraFlight()
    resizeObserver?.disconnect()
    detachInput()
  })

  watch([options.active, options.navigationEnabled], ([active, navigationEnabled]) => {
    if (active) {
      if (navigationEnabled) attachZoom()
      else detachInput()
      measureSvg()
      if (!cameraInitialized.value) fitPlayerMap()
    } else {
      cancelCameraFlight()
      detachInput()
    }
  }, { flush: 'sync' })

  function attachZoom(): void {
    const element = options.element.value
    if (disposed || !element || !acceptsInput.value) return
    if (!zoomBehavior) {
      zoomBehavior = zoom<SVGSVGElement, unknown>()
        .filter(event => !disposed && acceptsInput.value
          // D3's native mouse gesture installs window listeners that outlive a hidden SVG.
          && event.type !== 'mousedown'
          && (!event.ctrlKey || event.type === 'wheel')
          && !event.button)
        .scaleExtent([minimumScale.value, MAP_ZOOM_MAX_SCALE])
        .touchable(() => true)
        .on('zoom.player', function (event) {
          if (disposed || !acceptsInput.value || options.element.value !== this || !this.isConnected) return
          if (!applyingCamera && event.sourceEvent) cancelCameraFlight()
          const next = { x: event.transform.x, y: event.transform.y, k: event.transform.k }
          if (!applyingCamera && event.sourceEvent?.type === 'wheel') {
            pendingWheelCamera = next
            // A wheel burst can deliver several transforms before the SVG has a chance to paint.
            wheelFrame ??= requestAnimationFrame(() => {
              const next = pendingWheelCamera
              wheelFrame = undefined
              pendingWheelCamera = undefined
              if (next && acceptsInput.value && options.element.value === this && this.isConnected) {
                publishCamera(next)
              }
            })
          } else {
            cancelWheelFrame()
            publishCamera(next)
          }
        })
    } else {
      zoomBehavior.scaleExtent([minimumScale.value, MAP_ZOOM_MAX_SCALE])
    }
    select(element).call(zoomBehavior)
      .on('pointerdown.player-camera', startMousePan)
      .on('lostpointercapture.player-camera', cancelMousePan)
    applyCamera(camera.value)
  }

  function detachInput(): void {
    cancelWheelFrame()
    cancelMousePan()
    clearDraggedClick()
    const element = options.element.value
    if (element) select(element).interrupt().on('.zoom', null).on('.player-camera', null)
  }

  function publishCamera(next: MapViewport): void {
    camera.value = next
    options.onCameraChange?.(next)
  }

  function cancelWheelFrame(): void {
    if (wheelFrame !== undefined) cancelAnimationFrame(wheelFrame)
    wheelFrame = undefined
    pendingWheelCamera = undefined
  }

  function cancelCameraFlight(): void {
    if (cameraFlight.value !== undefined) cancelAnimationFrame(cameraFlight.value)
    cameraFlight.value = undefined
  }

  function startMousePan(event: PointerEvent): void {
    clearDraggedClick()
    if (disposed || !acceptsInput.value || !event.isPrimary || event.pointerType === 'touch'
      || event.button !== 0 || event.ctrlKey) return
    cancelMousePan()
    const element = options.element.value
    const view = element?.ownerDocument.defaultView
    if (!element || !element.isConnected || !element.getScreenCTM() || !view) return
    if (pendingWheelCamera) {
      const current = pendingWheelCamera
      cancelWheelFrame()
      publishCamera(current)
    }
    select(element).interrupt()
    mousePan = {
      pointerId: event.pointerId, element, view,
      startClientX: event.clientX, startClientY: event.clientY,
      lastClientX: event.clientX, lastClientY: event.clientY, dragging: false,
    }
    view.addEventListener('pointermove', moveMousePan, true)
    view.addEventListener('pointerup', finishMousePan, true)
    view.addEventListener('pointercancel', cancelMousePan, true)
    view.addEventListener('blur', cancelMousePan)
    view.addEventListener('dragstart', preventMouseSelection, true)
    view.addEventListener('selectstart', preventMouseSelection, true)
  }

  function moveMousePan(event: PointerEvent): void {
    const pan = mousePan
    if (!pan || pan.pointerId !== event.pointerId) return
    if (disposed || !options.active.value || options.element.value !== pan.element || !pan.element.isConnected
      || event.buttons !== 1) {
      cancelMousePan()
      return
    }
    if (!pan.dragging) {
      if (Math.hypot(event.clientX - pan.startClientX, event.clientY - pan.startClientY) < 4) return
      pan.dragging = true
      options.onManualCameraInteraction?.()
      if (mousePan !== pan || disposed || !options.active.value) return
      try {
        pan.element.setPointerCapture(pan.pointerId)
      } catch {
        // The owned window listeners still finish a contact when capture is unavailable.
      }
    }
    cancelCameraFlight()
    event.preventDefault()
    const matrix = pan.element.getScreenCTM()
    if (!matrix) {
      cancelMousePan()
      return
    }
    // Translate the current camera by only this delivered movement, retaining intervening zoom or keys.
    const screenToSvg = matrix.inverse()
    const previous = new DOMPoint(pan.lastClientX, pan.lastClientY).matrixTransform(screenToSvg)
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(screenToSvg)
    pan.lastClientX = event.clientX
    pan.lastClientY = event.clientY
    applyCamera({ x: camera.value.x + point.x - previous.x, y: camera.value.y + point.y - previous.y, k: camera.value.k })
  }

  function preventMouseSelection(event: Event): void {
    if (mousePan) event.preventDefault()
  }

  function finishMousePan(event: PointerEvent): void {
    const pan = mousePan
    if (!pan || pan.pointerId !== event.pointerId) return
    cancelMousePan()
    if (!pan.dragging || disposed || !options.active.value) return
    // Suppress only this released drag's immediate compatibility click, before map inspection.
    draggedClick = { view: pan.view, pointerId: pan.pointerId, timeout: pan.view.setTimeout(clearDraggedClick, 0) }
    pan.view.addEventListener('click', suppressDraggedClick, true)
  }

  function cancelMousePan(event?: Event): void {
    const pan = mousePan
    if (!pan || (event && 'pointerId' in event && event.pointerId !== pan.pointerId)) return
    mousePan = undefined
    pan.view.removeEventListener('pointermove', moveMousePan, true)
    pan.view.removeEventListener('pointerup', finishMousePan, true)
    pan.view.removeEventListener('pointercancel', cancelMousePan, true)
    pan.view.removeEventListener('blur', cancelMousePan)
    pan.view.removeEventListener('dragstart', preventMouseSelection, true)
    pan.view.removeEventListener('selectstart', preventMouseSelection, true)
    if (pan.element.hasPointerCapture(pan.pointerId)) pan.element.releasePointerCapture(pan.pointerId)
  }

  function clearDraggedClick(): void {
    if (!draggedClick) return
    draggedClick.view.clearTimeout(draggedClick.timeout)
    draggedClick.view.removeEventListener('click', suppressDraggedClick, true)
    draggedClick = undefined
  }

  function suppressDraggedClick(event: MouseEvent): void {
    if (!draggedClick || !event.isTrusted || event.detail === 0 || event.button !== 0) return
    if ('pointerId' in event && event.pointerId !== draggedClick.pointerId) return
    clearDraggedClick()
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  function measureSvg(): void {
    if (disposed) return
    const element = options.element.value
    if (!element) return
    // D3 uses the drawable SVG for input; explicit framing measures the unobstructed area below.
    zoomBehavior?.extent(svgViewportExtent(getSvgViewportRect(element)))
    const matrix = element.getScreenCTM()
    if (!matrix) return
    const horizontal = Math.hypot(matrix.a, matrix.b)
    const vertical = Math.hypot(matrix.c, matrix.d)
    const measured = Math.min(horizontal, vertical)
    if (Number.isFinite(measured) && measured > 0) svgPixelScale.value = measured
  }

  function usableViewportRect(): CameraBounds | undefined {
    const element = options.element.value
    if (!element) return undefined
    const full = getSvgViewportRect(element)
    const reader = options.getUsableClientRect.value
    if (!reader) return full
    const client = element.getBoundingClientRect()
    const mapClientRect = {
      left: client.left + element.clientLeft,
      top: client.top + element.clientTop,
      right: client.left + element.clientLeft + element.clientWidth,
      bottom: client.top + element.clientTop + element.clientHeight,
    }
    const usableClientRect = reader(mapClientRect)
    if (!usableClientRect) return undefined
    const usable = clientRectToSvgViewportRect(element, usableClientRect)
    if (!usable) return undefined
    const left = Math.max(full.x, usable.x)
    const top = Math.max(full.y, usable.y)
    const right = Math.min(full.x + full.width, usable.x + usable.width)
    const bottom = Math.min(full.y + full.height, usable.y + usable.height)
    return right > left && bottom > top
      ? { x: left, y: top, width: right - left, height: bottom - top }
      : undefined
  }

  function updateMinimumScale(rect = usableViewportRect(), allowIncrease = false): void {
    const fitted = rect ? fitMapViewport(options.contentBounds.value, rect, Number.MIN_VALUE) : undefined
    const fittedMinimum = fitted ? Math.min(MAP_ZOOM_MIN_SCALE, fitted.k) : MAP_ZOOM_MIN_SCALE
    minimumScale.value = allowIncrease ? fittedMinimum : Math.min(minimumScale.value, fittedMinimum)
    zoomBehavior?.scaleExtent([minimumScale.value, MAP_ZOOM_MAX_SCALE])
  }

  function applyCamera(next: MapViewport): void {
    if (disposed || !options.active.value) return
    const element = options.element.value
    const bounded = clampMapViewport(next, minimumScale.value)
    if (!element || !bounded) return
    if (zoomBehavior && acceptsInput.value) {
      // D3 can retain the source event from an in-flight wheel gesture. Programmatic framing
      // still needs to publish synchronously so callers can remeasure the resulting geometry.
      applyingCamera = true
      try {
        select(element).call(zoomBehavior.transform, zoomIdentity.translate(bounded.x, bounded.y).scale(bounded.k))
      } finally {
        applyingCamera = false
      }
    } else {
      publishCamera(bounded)
    }
  }

  function frameBounds(
    bounds: SvgViewportRect,
    preferredScale?: number,
    requiredScale = minimumScale.value,
    animated = false,
  ): boolean {
    const fitted = resolveFrame(bounds, preferredScale, requiredScale)
    return fitted ? setViewport(fitted, animated) : false
  }

  function resolveFrame(
    bounds: SvgViewportRect,
    preferredScale?: number,
    requiredScale = minimumScale.value,
  ): MapViewport | undefined {
    if (disposed || !options.active.value) return undefined
    const viewport = usableViewportRect()
    if (!viewport) return undefined
    updateMinimumScale(viewport)
    return fitPlayerContinuousTarget(bounds, viewport, minimumScale.value, preferredScale, requiredScale)
  }

  /** Applies a camera calculated by a pure viewport solver through the mounted D3 camera. */
  function setViewport(next: MapViewport, animated = false): boolean {
    if (disposed || !options.active.value) return false
    updateMinimumScale()
    const bounded = clampMapViewport(next, minimumScale.value)
    if (!bounded) return false
    cancelCameraFlight()
    if (!animated || !flyTo(bounded)) applyCamera(bounded)
    cameraInitialized.value = true
    return true
  }

  function frameView(bounds: SvgViewportRect): boolean {
    const viewport = usableViewportRect()
    if (!viewport) return false
    const fitted = fitMapViewport(bounds, viewport, Number.MIN_VALUE, 0)
    if (!fitted) return false
    // The Warden may deliberately share a wider scene than the public chart would fit on its own.
    minimumScale.value = Math.min(minimumScale.value, fitted.k)
    return setViewport(fitted, true)
  }

  function flyTo(destination: MapViewport): boolean {
    const viewport = usableViewportRect()
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!viewport || motionPreference.matches || (
      camera.value.x === destination.x && camera.value.y === destination.y && camera.value.k === destination.k
    )) return false
    const cx = viewport.x + viewport.width / 2
    const cy = viewport.y + viewport.height / 2
    const span = Math.max(viewport.width, viewport.height)
    const view = ({ x, y, k }: MapViewport): [number, number, number] => [(cx - x) / k, (cy - y) / k, span / k]
    const interpolate = interpolateZoom(view(camera.value), view(destination))
    if (!Number.isFinite(interpolate.duration)) return false
    const duration = Math.max(280, Math.min(850, Math.abs(interpolate.duration)))
    const started = performance.now()
    const advance = (time: number) => {
      const progress = Math.max(0, (time - started) / duration)
      if (progress >= 1 || motionPreference.matches) {
        applyCamera(destination)
        cameraFlight.value = undefined
        return
      }
      const [x, y, width] = interpolate(easeCubicInOut(progress))
      const k = Math.min(MAP_ZOOM_MAX_SCALE, Math.max(minimumScale.value, span / width))
      applyCamera({ x: cx - x * k, y: cy - y * k, k })
      cameraFlight.value = requestAnimationFrame(advance)
    }
    cameraFlight.value = requestAnimationFrame(advance)
    return true
  }

  function fitPlayerMap(): boolean {
    if (disposed || !options.active.value) return false
    const viewport = usableViewportRect()
    if (!viewport) return false
    updateMinimumScale(viewport, true)
    const fitted = fitMapViewport(options.contentBounds.value, viewport, minimumScale.value)
    if (!fitted) return false
    cancelCameraFlight()
    applyCamera(fitted)
    cameraInitialized.value = true
    return true
  }

  function zoomBy(factor: number): void {
    if (disposed || !acceptsInput.value || !Number.isFinite(factor) || factor <= 0) return
    const element = options.element.value
    if (!element || !zoomBehavior) return
    cancelCameraFlight()
    options.onManualCameraInteraction?.()
    select(element).call(zoomBehavior.scaleBy, factor)
  }

  function panBy(horizontal: number, vertical: number): void {
    if (disposed || !acceptsInput.value || !Number.isFinite(horizontal) || !Number.isFinite(vertical)) return
    cancelCameraFlight()
    options.onManualCameraInteraction?.()
    applyCamera({
      x: camera.value.x + horizontal,
      y: camera.value.y + vertical,
      k: camera.value.k,
    })
  }

  function handleMapKeydown(event: KeyboardEvent): void {
    if (disposed || !acceptsInput.value) return
    switch (event.key) {
      case 'ArrowLeft': panBy(40, 0); break
      case 'ArrowRight': panBy(-40, 0); break
      case 'ArrowUp': panBy(0, 40); break
      case 'ArrowDown': panBy(0, -40); break
      case '+':
      case '=': zoomBy(1.2); break
      case '-': zoomBy(1 / 1.2); break
      case '0':
        options.onManualCameraInteraction?.()
        fitPlayerMap()
        break
      default: return
    }
    event.preventDefault()
  }

  function focusMap(): void {
    if (disposed || !options.active.value) return
    options.element.value?.focus({ preventScroll: true })
  }

  return {
    camera,
    cameraInFlight,
    canZoomIn,
    canZoomOut,
    cancelCameraFlight,
    fitPlayerMap,
    focusMap,
    frameBounds,
    frameView,
    getUsableViewportRect: usableViewportRect,
    handleMapKeydown,
    measureSvg,
    minimumScale,
    panBy,
    resolveFrame,
    sceneTransform,
    setViewport,
    svgPixelScale,
    zoomBy,
  }
}
