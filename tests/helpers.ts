import { readFile } from 'node:fs/promises'
import { expect, type Locator } from '@playwright/test'
import type { JumpRoute, PublicationMode, RouteContents, SystemFrameInsets } from '../domain/workspace'
import { CONTINUOUS_MAP_LOCAL_ORIGIN, CONTINUOUS_MAP_SYSTEM_SCALE } from '../utils/continuous-map-projection'

export type PublicationModeLabel = 'Hidden' | 'Unknown presence' | 'Known type' | 'Revealed'

/** Selects a mode on the explicit Inspector or chart-details draft control. */
export async function selectDraftPublication(scope: Locator, label: PublicationModeLabel): Promise<void> {
  const button = scope.getByRole('group', { name: 'Draft visibility', exact: true })
    .getByRole('button', { name: `Set visibility to ${label}`, exact: true })
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
}

/** Waits for the workspace writer's durable acknowledgement without a visible success notice. */
export async function waitForWorkspaceSaved(page: import('@playwright/test').Page): Promise<void> {
  await expect(page.locator('.workspace-feedback-content').first()).toHaveAttribute('data-save-state', 'saved')
}

/** Waits for client startup and workspace hydration to leave the opening screen, up to 30 seconds. */
export async function waitForWorkspaceStartup(page: import('@playwright/test').Page): Promise<void> {
  await expect(page.getByRole('heading', { name: "Opening this browser's workspace...", exact: true }))
    .toBeHidden({ timeout: 30_000 })
}

/** Returns the visible page-level or compact-panel workspace feedback owner. */
export function activeWorkspaceFeedback(page: import('@playwright/test').Page): import('@playwright/test').Locator {
  return page.locator('.workspace-feedback:not([inert]), .workspace-compact-recovery')
}

/** Returns the current Jump Cluster or Star System label in the map command navigation. */
export function workspaceMapContextType(page: import('@playwright/test').Page): import('@playwright/test').Locator {
  // The adjacent heading is user-controlled and may exactly match either context label.
  return page.getByRole('navigation', { name: 'Map context and commands', exact: true })
    .getByTestId('workspace-map-context-kind')
}

function wardenMapFilesToggle(page: import('@playwright/test').Page): Locator {
  return page.getByRole('navigation', { name: 'Map context and commands', exact: true })
    .getByRole('button', { name: 'Map files', exact: true })
}

export type WorldPoint = { x: number; y: number }

export type MapCameraTransform = { x: number; y: number; k: number }

/** Parses a map scene's D3 translate/scale attribute into camera coordinates for exact movement checks. */
export function parseMapCameraTransform(transform: string | null): MapCameraTransform {
  const number = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?`
  const match = transform
    ? new RegExp(`^translate\\(\\s*(${number})(?:\\s*,\\s*|\\s+)(${number})\\s*\\)\\s*scale\\(\\s*(${number})\\s*\\)$`, 'i').exec(transform)
    : null
  if (!match) throw new Error(`Could not read the map camera from "${transform}".`)
  return { x: Number(match[1]), y: Number(match[2]), k: Number(match[3]) }
}

type DomainIdentityAttribute = 'data-object-id' | 'data-orbit-id' | 'data-system-id'

function domainIdentitySelector(attribute: DomainIdentityAttribute, id: string): string {
  return `[${attribute}="${escapeAttributeSelectorValue(id)}"]`
}

async function domainIdentityValues(
  scope: import('@playwright/test').Locator,
  attribute: DomainIdentityAttribute,
): Promise<string[]> {
  return scope.evaluateAll((elements, identityAttribute) => elements
    .map(element => element.getAttribute(identityAttribute))
    .filter((id): id is string => id !== null), attribute)
}

async function newDomainIdentity(
  scope: import('@playwright/test').Locator,
  attribute: DomainIdentityAttribute,
  previousIds: ReadonlySet<string>,
): Promise<string> {
  const addedIds = (await domainIdentityValues(scope, attribute)).filter(id => !previousIds.has(id))
  if (addedIds.length !== 1 || !addedIds[0]) {
    throw new Error(`Expected one new ${attribute} value, observed ${addedIds.length}.`)
  }
  return addedIds[0]
}

export type DownloadWindow = Window & {
  __mapExportBlobs?: Blob[]
  __mapExportCapture?: {
    cleanup: () => void
  }
}

type WorkspaceWriteAbortWindow = Window & {
  __workspaceWriteAbort?: {
    id: string
    original: PropertyDescriptor
    aborted: number
  }
}

/** Aborts one real workspace IndexedDB write around an operation and always restores the prototype. */
export async function abortNextWorkspaceWrite(
  page: import('@playwright/test').Page,
  operation: () => Promise<void>,
): Promise<void> {
  const id = `${Date.now()}-${Math.random()}`

  try {
    await page.evaluate((probeId) => {
      const probeWindow = window as WorkspaceWriteAbortWindow
      if (probeWindow.__workspaceWriteAbort) {
        throw new Error('A workspace-write abort probe is already active.')
      }

      const original = Object.getOwnPropertyDescriptor(IDBObjectStore.prototype, 'put')
      if (!original || typeof original.value !== 'function') {
        throw new Error('IndexedDB put is unavailable.')
      }

      const state = { id: probeId, original, aborted: 0 }
      probeWindow.__workspaceWriteAbort = state
      Object.defineProperty(IDBObjectStore.prototype, 'put', {
        ...original,
        value: function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
          const request = original.value!.apply(this, args)
          if (!state.aborted && this.transaction.db.name === 'ttrpg-cluster-control'
            && this.name === 'workspace' && this.transaction.mode === 'readwrite' && args[1] === 'current') {
            state.aborted += 1
            this.transaction.abort()
          }
          return request
        },
      })
    }, id)

    await operation()
    const aborted = await page.evaluate(() =>
      (window as WorkspaceWriteAbortWindow).__workspaceWriteAbort?.aborted ?? 0,
    )
    expect(aborted).toBe(1)
  } finally {
    await page.evaluate((probeId) => {
      const probeWindow = window as WorkspaceWriteAbortWindow
      const state = probeWindow.__workspaceWriteAbort
      if (!state || state.id !== probeId) return
      Object.defineProperty(IDBObjectStore.prototype, 'put', state.original)
      delete probeWindow.__workspaceWriteAbort
    }, id)
  }
}

type WorkspaceWriteFailureGate = {
  originalPut: typeof IDBObjectStore.prototype.put
  abortCurrentWrites: number
  currentWriteCount: number
}

type WorkspaceWriteFailureWindow = Window & { __workspaceWriteFailureGate?: WorkspaceWriteFailureGate }

/** Injects a damaged record; recovery assertions remain on the public UI and complete exports. */
export async function overwriteWorkspaceRecord(
  page: import('@playwright/test').Page,
  key: 'current' | 'last-valid',
  value: unknown,
): Promise<void> {
  await page.evaluate(async (stored) => {
    const request = indexedDB.open('ttrpg-cluster-control')
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('Could not open the workspace database.'))
    })

    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction('workspace', 'readwrite')
        transaction.objectStore('workspace').put(stored.value, stored.key)
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => reject(transaction.error ?? new Error('Could not corrupt the workspace snapshot.'))
        transaction.onabort = () => reject(transaction.error ?? new Error('Could not corrupt the workspace snapshot.'))
      })
    } finally {
      database.close()
    }
  }, { key, value })
}

/** Aborts a bounded number of current-workspace writes to exercise durable-save recovery. */
export async function installWorkspaceWriteFailureGate(
  page: import('@playwright/test').Page,
  abortCurrentWrites = 1,
): Promise<void> {
  await page.evaluate((abortCount) => {
    const trackedWindow = window as WorkspaceWriteFailureWindow
    const originalPut = IDBObjectStore.prototype.put
    const gate: WorkspaceWriteFailureGate = { originalPut, abortCurrentWrites: abortCount, currentWriteCount: 0 }
    trackedWindow.__workspaceWriteFailureGate = gate
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      const request = originalPut.call(this, value, key)
      const isCurrentWorkspaceWrite = this.transaction.db.name === 'ttrpg-cluster-control'
        && this.name === 'workspace'
        && key === 'current'
        && this.transaction.mode === 'readwrite'
      if (isCurrentWorkspaceWrite) {
        gate.currentWriteCount += 1
        if (gate.abortCurrentWrites > 0) {
          gate.abortCurrentWrites -= 1
          this.transaction.abort()
        }
      }
      return request
    }
  }, abortCurrentWrites)
}

export async function readWorkspaceWriteFailureCount(page: import('@playwright/test').Page): Promise<number> {
  return page.evaluate(() => {
    const gate = (window as WorkspaceWriteFailureWindow).__workspaceWriteFailureGate
    if (!gate) throw new Error('The workspace write-failure gate is not installed.')
    return gate.currentWriteCount
  })
}

export async function restoreWorkspaceWriteFailureGate(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(() => {
    const trackedWindow = window as WorkspaceWriteFailureWindow
    const gate = trackedWindow.__workspaceWriteFailureGate
    if (!gate) return
    IDBObjectStore.prototype.put = gate.originalPut
    delete trackedWindow.__workspaceWriteFailureGate
  })
}

/** Captures real map export blobs so assertions can inspect their serialized contents. */
export async function captureMapExportBlobs(page: import('@playwright/test').Page): Promise<void> {
  await page.addInitScript(installMapExportCapture)
  await page.evaluate(installMapExportCapture)
}

/** Releases the current document's export observer; the page fixture calls this during teardown. */
export async function releaseMapExportBlobs(page: import('@playwright/test').Page): Promise<void> {
  if (page.isClosed()) return
  await page.evaluate(() => (window as DownloadWindow).__mapExportCapture?.cleanup())
}

function installMapExportCapture(): void {
  const downloadWindow = window as DownloadWindow
  if (downloadWindow.__mapExportCapture) return

  downloadWindow.__mapExportBlobs = []
  const original = URL.createObjectURL
  const patched = function (object: Blob | MediaSource): string {
    if (object instanceof Blob) downloadWindow.__mapExportBlobs?.push(object)
    return original.call(URL, object)
  }
  URL.createObjectURL = patched
  downloadWindow.__mapExportCapture = {
    cleanup() {
      if (URL.createObjectURL === patched) URL.createObjectURL = original
      delete downloadWindow.__mapExportCapture
      delete downloadWindow.__mapExportBlobs
    },
  }
}

export type ExportedObject = {
  id: string
  /** Raw legacy exports omit publication; current complete exports include it. */
  publication?: PublicationMode
  markerColor?: string
  name: string
  family: string
  subtype: string
  locationKey?: string
  description: string
  /** Supported legacy files omit the v4 player content metadata. */
  playerText?: string
  playerFieldMasks?: string[]
  placement: { kind: 'system'; x: number; y: number } | { kind: 'orbit'; orbitId: string }
  atmosphere?: string
  portClass?: string
  jumpStationId?: string | null
  customFieldValues?: Record<string, string | number | boolean>
}

export type ExportedSystem = {
  id: string
  name: string
  publication?: PublicationMode
  objects: ExportedObject[]
  orbits: Array<{ id: string; hostId: string | null; center?: WorldPoint; order: number }>
}

export type ExportedCustomFieldApplicabilityTarget =
  | { kind: 'category'; family: string }
  | { kind: 'subtype'; family: string; subtype: string }

export type ExportedMap<Route = JumpRoute> = {
  format: string
  version: number
  type: 'cluster' | 'system'
  cluster?: { id: string; name: string; playerTitle?: string; systems: ExportedSystem[]; routes: Route[]; routeContents?: Record<string, RouteContents> }
  system?: ExportedSystem
  objectFieldSettings: {
    atmosphereOptions: string[]
    portClassOptions: string[]
    nativePlayerSharing?: { atmosphere: boolean; portClass: boolean }
    customFields: Array<{
      id: string
      name: string
      type: string
      playerShared?: boolean
      options?: string[]
      applicability?: ExportedCustomFieldApplicabilityTarget[]
    }>
  }
  layout: {
    version: number
    systemPositions?: Record<string, WorldPoint>
    systemFrames?: Record<string, SystemFrameInsets>
    unresolvedExitPositions?: Record<string, WorldPoint>
    orbitRadii: Record<string, number | { horizontal: number; vertical: number }>
    orbitEllipseRadii?: Record<string, { horizontal: number; vertical: number }>
    orbitRotations?: Record<string, number>
    objectAngles: Record<string, number>
  }
}

export type ScreenPoint = { x: number; y: number }

/** Finds a real hit on the object, including a visible rim when its center is covered. */
export async function exposedContinuousObjectHitPoint(
  object: import('@playwright/test').Locator,
): Promise<ScreenPoint | null> {
  return object.locator('.continuous-warden-object-hit-target').evaluate(circle => {
    if (!(circle instanceof SVGCircleElement)) return null
    const owner = circle.closest('.continuous-warden-object')
    const matrix = circle.getScreenCTM()
    if (!owner || !matrix || getComputedStyle(circle).visibility === 'hidden') return null
    const center = new DOMPoint(circle.cx.baseVal.value, circle.cy.baseVal.value)
    const radius = circle.r.baseVal.value
    const pixels = [center]
    for (const fraction of [.45, .68, .87]) {
      for (let index = 0; index < 16; index += 1) {
        const angle = index * Math.PI / 8
        pixels.push(new DOMPoint(
          center.x + Math.cos(angle) * radius * fraction,
          center.y + Math.sin(angle) * radius * fraction,
        ))
      }
    }
    for (const pixel of pixels) {
      const { x, y } = pixel.matrixTransform(matrix)
      if (document.elementFromPoint(x, y)?.closest('.continuous-warden-object') === owner) return { x, y }
    }
    return null
  })
}

type AffineTransform = Readonly<{
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
}>

export type SvgCoordinates = Readonly<{
  matrix: AffineTransform
  toClient(point: WorldPoint): ScreenPoint
  fromClient(point: ScreenPoint): WorldPoint
}>

export type MouseDragDelivery = Readonly<{
  down: ScreenPoint
  up: ScreenPoint
}>

/** Reads a painted circle in Cluster coordinates, regardless of its rendering layer. */
export async function clusterCircleScenePosition(circle: Locator): Promise<ScreenPoint> {
  return circle.evaluate(element => {
    if (!(element instanceof SVGCircleElement)) throw new Error('The Cluster marker is missing its circle.')
    const markerMatrix = element.getScreenCTM()
    const sceneMatrix = element.ownerSVGElement?.querySelector<SVGGElement>('.cluster-map-content')?.getScreenCTM()
    if (!markerMatrix || !sceneMatrix) throw new Error('The Cluster marker coordinate spaces are unavailable.')
    const point = new DOMPoint(Number(element.getAttribute('cx')), Number(element.getAttribute('cy')))
      .matrixTransform(markerMatrix)
      .matrixTransform(sceneMatrix.inverse())
    return { x: point.x, y: point.y }
  })
}

/** Captures an SVG element's current screen transform as portable affine values. */
export async function snapshotSvgCoordinates(
  space: import('@playwright/test').Locator,
): Promise<SvgCoordinates> {
  const values = await space.evaluate((element) => {
    const transform = element instanceof SVGGraphicsElement ? element.getScreenCTM() : null
    if (!transform) throw new Error('The SVG coordinate space is not attached to the document.')
    return {
      a: transform.a,
      b: transform.b,
      c: transform.c,
      d: transform.d,
      e: transform.e,
      f: transform.f,
    }
  })
  const matrix = Object.freeze(values)
  const determinant = matrix.a * matrix.d - matrix.b * matrix.c
  if (!Number.isFinite(determinant) || determinant === 0) {
    throw new Error('The SVG coordinate space has a non-invertible screen transform.')
  }

  const coordinates: SvgCoordinates = {
    matrix,
    toClient(point) {
      return Object.freeze({
        x: matrix.a * point.x + matrix.c * point.y + matrix.e,
        y: matrix.b * point.x + matrix.d * point.y + matrix.f,
      })
    },
    fromClient(point) {
      const x = point.x - matrix.e
      const y = point.y - matrix.f
      return Object.freeze({
        x: (matrix.d * x - matrix.c * y) / determinant,
        y: (-matrix.b * x + matrix.a * y) / determinant,
      })
    },
  }
  return Object.freeze(coordinates)
}

type MouseDragProbeWindow = Window & {
  __testMouseDragProbe?: {
    id: string
    events: Array<{ type: 'down' | 'up'; x: number; y: number }>
    cleanup: () => void
  }
}

/** Drives native mouse input; use pointer events when a surface suppresses compatibility mouse events. */
export async function measureMouseDrag(
  page: import('@playwright/test').Page,
  start: ScreenPoint,
  end: ScreenPoint,
  options: { eventFamily?: 'mouse' | 'pointer' } = {},
): Promise<MouseDragDelivery> {
  const requestedStart = { x: Math.round(start.x), y: Math.round(start.y) }
  const requestedEnd = { x: Math.round(end.x), y: Math.round(end.y) }
  const probeId = `${Date.now()}-${Math.random()}`
  let mouseMayBeDown = false
  let observerMayBeInstalled = false
  let gestureFailed = false
  let gestureFailure: unknown
  let delivery: MouseDragDelivery | undefined
  const cleanupFailures: unknown[] = []

  try {
    observerMayBeInstalled = true
    await page.evaluate(({ id, eventFamily }) => {
      const probeWindow = window as MouseDragProbeWindow
      if (probeWindow.__testMouseDragProbe) {
        throw new Error('A native mouse drag probe is already active.')
      }

      const events: Array<{ type: 'down' | 'up'; x: number; y: number }> = []
      const downEvent = eventFamily === 'pointer' ? 'pointerdown' : 'mousedown'
      const upEvent = eventFamily === 'pointer' ? 'pointerup' : 'mouseup'
      const recordDown = (event: MouseEvent) => {
        events.push({ type: 'down', x: event.clientX, y: event.clientY })
      }
      const recordUp = (event: MouseEvent) => {
        events.push({ type: 'up', x: event.clientX, y: event.clientY })
      }
      const cleanup = () => {
        window.removeEventListener(downEvent, recordDown, true)
        window.removeEventListener(upEvent, recordUp, true)
      }
      probeWindow.__testMouseDragProbe = { id, events, cleanup }
      window.addEventListener(downEvent, recordDown, true)
      window.addEventListener(upEvent, recordUp, true)
    }, { id: probeId, eventFamily: options.eventFamily ?? 'mouse' })

    await page.mouse.move(requestedStart.x, requestedStart.y)
    mouseMayBeDown = true
    await page.mouse.down()
    await page.mouse.move(requestedEnd.x, requestedEnd.y, { steps: 6 })
    await page.mouse.up()
    mouseMayBeDown = false

    delivery = await page.evaluate((id) => {
      const probeWindow = window as MouseDragProbeWindow
      const probe = probeWindow.__testMouseDragProbe
      if (probe?.id !== id) throw new Error('The native mouse drag probe is no longer available.')
      const events = probe.events
      const down = events.find(event => event.type === 'down')
      const up = [...events].reverse().find(event => event.type === 'up')
      if (!down || !up) throw new Error('Could not measure the delivered native mouse drag.')
      return Object.freeze({
        down: Object.freeze({ x: down.x, y: down.y }),
        up: Object.freeze({ x: up.x, y: up.y }),
      })
    }, probeId)
  } catch (error) {
    gestureFailed = true
    gestureFailure = error
  } finally {
    if (mouseMayBeDown) {
      try {
        await page.mouse.up()
      } catch (error) {
        if (!page.isClosed()) cleanupFailures.push(error)
      }
    }
    if (observerMayBeInstalled) {
      try {
        await page.evaluate((id) => {
          const probeWindow = window as MouseDragProbeWindow
          const probe = probeWindow.__testMouseDragProbe
          if (probe?.id !== id) return
          probe.cleanup()
          delete probeWindow.__testMouseDragProbe
        }, probeId)
      } catch (error) {
        if (!page.isClosed()) cleanupFailures.push(error)
      }
    }
  }

  if (gestureFailed) {
    if (cleanupFailures.length > 0) {
      throw new AggregateError(
        [gestureFailure, ...cleanupFailures],
        'The native mouse drag failed, and cleanup also failed.',
      )
    }
    throw gestureFailure
  }
  if (cleanupFailures.length === 1) throw cleanupFailures[0]
  if (cleanupFailures.length > 1) {
    throw new AggregateError(cleanupFailures, 'Could not clean up after the native mouse drag.')
  }
  if (!delivery) throw new Error('The native mouse drag did not return its delivered input points.')
  return delivery
}

/** Chooses a map point through a real pointer, accounting for the current view and pixel rounding. */
async function clickNormalizedMapPoint(
  page: import('@playwright/test').Page,
  map: import('@playwright/test').Locator,
  point: WorldPoint,
  kind: 'cluster' | 'system',
): Promise<WorldPoint> {
  const zoomOut = workspaceZoomControls(page).getByRole('button', { name: 'Zoom out', exact: true })
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const target = await map.evaluate((element, request) => {
      const content = element.querySelector<SVGGElement>(request.kind === 'cluster' ? '.cluster-map-content' : '.system-map-content')
      const transform = content?.getScreenCTM()
      if (!transform) throw new Error('The map content is not attached to the document.')
      const origin = request.kind === 'cluster' ? { x: 112, y: 96 } : { x: 64, y: 72 }
      const size = request.kind === 'cluster' ? { x: 736, y: 368 } : { x: 832, y: 416 }
      const screen = new DOMPoint(origin.x + request.point.x * size.x, origin.y + request.point.y * size.y)
        .matrixTransform(transform)
      const clickPoint = { x: Math.floor(screen.x), y: Math.floor(screen.y) }
      const bounds = element.getBoundingClientRect()
      const hit = document.elementFromPoint(clickPoint.x, clickPoint.y)
      const delivered = new DOMPoint(clickPoint.x, clickPoint.y).matrixTransform(transform.inverse())
      return {
        clickPoint,
        point: { x: (delivered.x - origin.x) / size.x, y: (delivered.y - origin.y) / size.y },
        reachable: clickPoint.x >= Math.max(0, bounds.left) && clickPoint.y >= Math.max(0, bounds.top)
          && clickPoint.x < Math.min(window.innerWidth, bounds.right)
          && clickPoint.y < Math.min(window.innerHeight, bounds.bottom)
          && !!hit && (hit === element || element.contains(hit)),
      }
    }, { point, kind })
    if (target.reachable) {
      await page.mouse.click(target.clickPoint.x, target.clickPoint.y)
      return target.point
    }
    if (await zoomOut.isDisabled()) break
    await zoomOut.click()
  }
  throw new Error(`Map point (${point.x}, ${point.y}) is unreachable through public zoom controls.`)
}

export function clickNormalizedSystemPoint(
  page: import('@playwright/test').Page,
  map: import('@playwright/test').Locator,
  point: WorldPoint,
): Promise<WorldPoint> {
  return clickNormalizedMapPoint(page, map, point, 'system')
}

/** Clicks an Orbit's parametric position through the real map; returns the delivered normalized map point. */
export async function clickSystemOrbitPoint(
  page: import('@playwright/test').Page,
  map: import('@playwright/test').Locator,
  orbit: string | { id: string },
  angleDegrees: number,
): Promise<WorldPoint> {
  const ring = typeof orbit === 'string'
    ? map.getByRole('group', { name: orbit, exact: true }).locator('.orbit-ring')
    : map.locator(`${domainIdentitySelector('data-orbit-id', orbit.id)} .orbit-ring`)
  const point = await ring.evaluate((element, degrees) => {
    const ellipse = element as SVGEllipseElement
    const content = ellipse.closest('svg')?.querySelector<SVGGElement>('.system-map-content')
    const ringMatrix = ellipse.getScreenCTM()
    const contentMatrix = content?.getScreenCTM()
    if (!ringMatrix || !contentMatrix) throw new Error('The Orbit is not attached to the map.')
    const angle = degrees * Math.PI / 180
    const local = new DOMPoint(
      ellipse.cx.baseVal.value + ellipse.rx.baseVal.value * Math.cos(angle),
      ellipse.cy.baseVal.value + ellipse.ry.baseVal.value * Math.sin(angle),
    )
    const scene = local.matrixTransform(ringMatrix).matrixTransform(contentMatrix.inverse())
    return { x: (scene.x - 64) / 832, y: (scene.y - 72) / 416 }
  }, angleDegrees)
  return clickNormalizedSystemPoint(page, map, point)
}

export function clickNormalizedClusterPoint(
  page: import('@playwright/test').Page,
  map: import('@playwright/test').Locator,
  point: WorldPoint,
): Promise<WorldPoint> {
  return clickNormalizedMapPoint(page, map, point, 'cluster')
}

async function worldPointOnScreen(
  map: import('@playwright/test').Locator,
  point: WorldPoint,
): Promise<ScreenPoint> {
  const coordinates = await snapshotSvgCoordinates(map.locator('.system-map-content'))
  return coordinates.toClient(point)
}

/** Recovers a measured native drag through public Fit and bounded Zoom out controls. */
export async function ensureMapDragPointsReachable(
  page: import('@playwright/test').Page,
  map: import('@playwright/test').Locator,
  source: import('@playwright/test').Locator,
  point: WorldPoint,
): Promise<void> {
  const sourceCount = await source.count()
  if (sourceCount === 0) {
    const addToggle = page.getByRole('button', { name: /^(Add to map|Change type: .+)$/ })
    await expect(addToggle).toBeVisible()
    if (await addToggle.getAttribute('aria-expanded') !== 'true') await addToggle.click()
    await expect(source).toBeVisible()
  }
  const paletteSource = await source.getAttribute('draggable') === 'true'
  const ensureSourceVisible = async (): Promise<void> => {
    if (!paletteSource) return
    const addToggle = page.getByRole('button', { name: /^(Add to map|Change type: .+)$/ })
    if (await addToggle.getAttribute('aria-expanded') !== 'true') await addToggle.click()
    await expect(source).toBeVisible()
    await source.scrollIntoViewIfNeeded()
  }
  const closeChooserBeforeCameraChange = async (): Promise<void> => {
    if (!paletteSource) return
    await dismissAddChooser(page)
  }
  await ensureSourceVisible()
  await source.scrollIntoViewIfNeeded()

  const isReachable = async (): Promise<boolean> => {
    await ensureSourceVisible()
    const sourceBox = await source.boundingBox()
    if (!sourceBox) throw new Error('Could not find the map element to drag.')
    const start = { x: sourceBox.x + sourceBox.width / 2, y: sourceBox.y + sourceBox.height / 2 }
    const end = await worldPointOnScreen(map, point)
    const sourceReachable = await source.evaluate((element, point) => {
      const hit = document.elementFromPoint(point.x, point.y)
      return point.x >= 0 && point.y >= 0
        && point.x < window.innerWidth && point.y < window.innerHeight
        && !!hit && (hit === element || element.contains(hit))
    }, start)
    const targetReachable = await map.evaluate((element, point) => {
      const bounds = element.getBoundingClientRect()
      const hit = document.elementFromPoint(point.x, point.y)
      return point.x >= Math.max(0, bounds.left) && point.y >= Math.max(0, bounds.top)
        && point.x < Math.min(window.innerWidth, bounds.right)
        && point.y < Math.min(window.innerHeight, bounds.bottom)
        && !!hit && (hit === element || element.contains(hit))
    }, end)
    return sourceReachable && targetReachable
  }

  const zoomOut = workspaceZoomControls(page).getByRole('button', { name: 'Zoom out' })
  const startedAtMinimum = await zoomOut.isDisabled()
  if (await isReachable()) return

  await closeChooserBeforeCameraChange()
  await page.getByRole('button', { name: 'Fit map', exact: true }).click()
  if (startedAtMinimum) {
    await closeChooserBeforeCameraChange()
    await zoomOutMapToMinimum(page)
    if (!(await isReachable())) {
      throw new Error('Map drag points are unreachable at the required minimum zoom after Fit.')
    }
    return
  }

  for (let attempt = 0; attempt < 64; attempt += 1) {
    if (await isReachable()) return
    await closeChooserBeforeCameraChange()
    if (await zoomOut.isDisabled()) break
    await zoomOut.click()
  }

  throw new Error('Map drag points are still unreachable after public Fit and bounded Zoom out recovery.')
}

export async function dragToWorldPoint(
  page: import('@playwright/test').Page,
  map: import('@playwright/test').Locator,
  source: import('@playwright/test').Locator,
  point: WorldPoint,
  roundEndpoint = false,
): Promise<void> {
  await beginDragToWorldPoint(page, map, source, point, roundEndpoint)
  await page.mouse.up()
}

export async function beginDragToWorldPoint(
  page: import('@playwright/test').Page,
  map: import('@playwright/test').Locator,
  source: import('@playwright/test').Locator,
  point: WorldPoint,
  roundEndpoint = false,
): Promise<void> {
  await dismissAddChooser(page)
  await setWorkspaceMapMode(page, 'Move')
  const sourceBox = await source.boundingBox()
  if (!sourceBox) throw new Error('Could not find the map element to drag.')
  const screenPoint = await worldPointOnScreen(map, point)
  const destination = roundEndpoint
    ? { x: Math.round(screenPoint.x), y: Math.round(screenPoint.y) }
    : screenPoint

  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(destination.x, destination.y, { steps: 6 })
}

export async function dragHtmlElementToWorldPoint(
  page: import('@playwright/test').Page,
  source: import('@playwright/test').Locator,
  map: import('@playwright/test').Locator,
  point: WorldPoint,
  duringDrag?: () => Promise<void>,
): Promise<void> {
  if (!(await source.isVisible())) {
    await page.getByRole('button', { name: /^(Add to map|Change type: .+)$/ }).click()
  }
  await source.scrollIntoViewIfNeeded()
  await map.scrollIntoViewIfNeeded()
  const sourceBounds = await source.boundingBox()
  const bounds = await map.boundingBox()
  if (!sourceBounds || !bounds) throw new Error('Could not find the map or palette object to drag.')

  const destination = await worldPointOnScreen(map, point)
  await page.mouse.move(sourceBounds.x + sourceBounds.width / 2, sourceBounds.y + sourceBounds.height / 2)
  await page.mouse.down()
  await page.mouse.move(destination.x, destination.y, { steps: 12 })
  if (duringDrag) await duringDrag()
  await page.mouse.up()
}

export async function dragOrbitToWorldPoint(
  page: import('@playwright/test').Page,
  orbit: import('@playwright/test').Locator,
  point: WorldPoint,
  startAngle = 0,
): Promise<void> {
  await dismissAddChooser(page)
  await setWorkspaceMapMode(page, 'Move')
  await orbit.scrollIntoViewIfNeeded()
  const geometry = await orbit.evaluate((element) => {
    const shape = element as SVGCircleElement | SVGEllipseElement
    const radiusX = Number(shape.getAttribute('rx') ?? shape.getAttribute('r'))
    const radiusY = Number(shape.getAttribute('ry') ?? shape.getAttribute('r'))
    return {
      center: {
        x: Number(shape.getAttribute('cx')),
        y: Number(shape.getAttribute('cy')),
      },
      radiusX,
      radiusY,
    }
  })
  const coordinates = await snapshotSvgCoordinates(orbit)
  const start = coordinates.toClient({
    x: geometry.center.x + geometry.radiusX * Math.cos(startAngle),
    y: geometry.center.y + geometry.radiusY * Math.sin(startAngle),
  })
  await measureMouseDrag(page, start, coordinates.toClient(point))
}

export async function panMap(
  page: import('@playwright/test').Page,
  map: import('@playwright/test').Locator,
  delta: WorldPoint,
): Promise<void> {
  await dismissAddChooser(page)
  await map.scrollIntoViewIfNeeded()
  const start = await map.evaluate((element) => {
    const bounds = element.getBoundingClientRect()
    return { x: bounds.left + 12, y: bounds.bottom - 12 }
  })
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x + delta.x, start.y + delta.y, { steps: 6 })
  await page.mouse.up()
}

export async function dragBy(
  page: import('@playwright/test').Page,
  source: import('@playwright/test').Locator,
  delta: WorldPoint,
): Promise<void> {
  await source.scrollIntoViewIfNeeded()
  const sourceBox = await source.boundingBox()
  if (!sourceBox) throw new Error('Could not find the map element to drag.')

  // Capture the source while its Navigate-mode accessible name is still current.
  // Switching to Move changes map-entity labels to their Select action names.
  await dismissAddChooser(page)
  await setWorkspaceMapMode(page, 'Move')
  const x = sourceBox.x + sourceBox.width / 2
  const y = sourceBox.y + sourceBox.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + delta.x, y + delta.y, { steps: 6 })
  await page.mouse.up()
}

export async function setHeaderMapActionsOpen(
  page: import('@playwright/test').Page,
  open: boolean,
): Promise<void> {
  if (!open) {
    const players = page.getByRole('button', { name: 'Players', exact: true })
    if (await players.getAttribute('aria-expanded') === 'true') await players.click()
  }
  const toggle = wardenMapFilesToggle(page)
  await expect(toggle).toBeVisible()
  const isOpen = await toggle.getAttribute('aria-expanded') === 'true'
  if (isOpen !== open) {
    await dismissAddChooser(page)
    await toggle.click()
  }
  await expect(toggle).toHaveAttribute('aria-expanded', String(open))
}

export async function openMapFilesSection(
  page: import('@playwright/test').Page,
  section: 'Download or back up' | 'Import or restore' | 'Export an image' | 'Share with players',
  input: 'pointer' | 'keyboard' = 'pointer',
): Promise<Locator> {
  if (section === 'Share with players') {
    const players = page.getByRole('button', { name: 'Players', exact: true })
    if (await players.getAttribute('aria-expanded') !== 'true') {
      if (input === 'keyboard') await players.press('Enter')
      else await players.click()
    }
    const menu = page.getByRole('menu', { name: 'Players', exact: true })
    await expect(menu).toBeVisible()
    return menu
  }
  const toggle = wardenMapFilesToggle(page)
  if (input === 'keyboard') {
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.press('Enter')
  } else {
    await setHeaderMapActionsOpen(page, true)
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')

  const openMenus = page.locator('[data-state="open"]')
  const rootMenu = page.getByRole('menu', { name: 'Map files', exact: true }).and(openMenus)
  await expect(rootMenu).toBeVisible()
  const entry = rootMenu.getByRole('menuitem', { name: section, exact: true })
  if (await entry.getAttribute('aria-expanded') !== 'true') {
    if (input === 'keyboard') await entry.press('ArrowRight')
    else await entry.click()
  }
  await expect(entry).toHaveAttribute('aria-expanded', 'true')
  const submenu = page.getByRole('menu', { name: section, exact: true }).and(openMenus)
  await expect(submenu).toBeVisible()
  return submenu
}

/** Opens the Warden's player preview through Map files on desktop or compact layouts. */
export async function openPlayerPreview(page: import('@playwright/test').Page): Promise<Locator> {
  const mapFiles = wardenMapFilesToggle(page)
  if (!await mapFiles.isVisible()) {
    const closePanel = page.getByRole('dialog').getByRole('button', { name: /^Close (inspector|hierarchy) panel$/ })
    if (await closePanel.isVisible()) await closePanel.click()
  }
  const sharing = await openMapFilesSection(page, 'Share with players')
  await sharing.getByRole('menuitem', { name: 'Preview player view', exact: true }).click()
  const preview = page.getByRole('dialog', { name: 'Player view preview', exact: true })
  await expect(preview).toBeVisible()
  return preview
}

/** Finds the shared Dock containing map interaction modes and Add. */
export function workspaceNavigation(page: import('@playwright/test').Page): import('@playwright/test').Locator {
  return page.getByRole('toolbar', { name: 'Workspace navigation' })
}

/** Finds the separate bottom-right map zoom controls. */
export function workspaceZoomControls(page: import('@playwright/test').Page): import('@playwright/test').Locator {
  return page.getByRole('toolbar', { name: 'Map zoom controls' })
}

export function workspaceZoomOutput(page: import('@playwright/test').Page): import('@playwright/test').Locator {
  return workspaceZoomControls(page).locator('output').first()
}

export function wardenMap(page: import('@playwright/test').Page): Locator {
  return page.locator('svg.continuous-warden-map-svg')
}

export function wardenSystemMark(page: import('@playwright/test').Page, systemId: string): Locator {
  return wardenMap(page).locator(`.continuous-warden-name-target${domainIdentitySelector('data-system-id', systemId)}`)
}

export function wardenSystemAnchor(page: import('@playwright/test').Page, systemId: string): Locator {
  return wardenMap(page).locator(`.continuous-warden-system-anchor${domainIdentitySelector('data-system-id', systemId)}`)
}

export function wardenObjectMark(page: import('@playwright/test').Page, systemId: string, objectId: string): Locator {
  return wardenMap(page).locator(
    `.continuous-warden-object${domainIdentitySelector('data-system-id', systemId)}${domainIdentitySelector('data-object-id', objectId)}`,
  )
}

/** Converts an owner's legacy local SVG units through its rendered anchor and the common camera. */
export async function wardenLocalCoordinates(page: import('@playwright/test').Page, systemId: string): Promise<{
  toClient(point: WorldPoint): ScreenPoint
  fromClient(point: ScreenPoint): WorldPoint
}> {
  const mapCoordinates = await snapshotSvgCoordinates(wardenMap(page).locator('.cluster-map-content'))
  const markCoordinates = await snapshotSvgCoordinates(wardenSystemAnchor(page, systemId))
  const anchor = mapCoordinates.fromClient(markCoordinates.toClient({ x: 0, y: 0 }))
  return {
    toClient: point => mapCoordinates.toClient({
      x: anchor.x + (point.x - CONTINUOUS_MAP_LOCAL_ORIGIN.x) * CONTINUOUS_MAP_SYSTEM_SCALE,
      y: anchor.y + (point.y - CONTINUOUS_MAP_LOCAL_ORIGIN.y) * CONTINUOUS_MAP_SYSTEM_SCALE,
    }),
    fromClient: (point) => {
      const scenePoint = mapCoordinates.fromClient(point)
      return {
        x: CONTINUOUS_MAP_LOCAL_ORIGIN.x + (scenePoint.x - anchor.x) / CONTINUOUS_MAP_SYSTEM_SCALE,
        y: CONTINUOUS_MAP_LOCAL_ORIGIN.y + (scenePoint.y - anchor.y) / CONTINUOUS_MAP_SYSTEM_SCALE,
      }
    },
  }
}

/** Measures a painted object's anchor in its owner's local geometry, independent of the paint layer. */
/**
 * Resolves once the Warden camera transform has stayed unchanged for ten consecutive animation frames. Local
 * measurements combine several reads, so take them at rest after a gesture or reveal that can move the camera.
 */
export async function waitForCameraAtRest(page: import('@playwright/test').Page): Promise<void> {
  await wardenMap(page).locator('.cluster-map-content').evaluate(element => new Promise<void>((resolve) => {
    let previous = element.getAttribute('transform')
    let stableFrames = 0
    const check = () => {
      const current = element.getAttribute('transform')
      stableFrames = current === previous ? stableFrames + 1 : 0
      previous = current
      if (stableFrames >= 10) resolve()
      else requestAnimationFrame(check)
    }
    requestAnimationFrame(check)
  }))
}

export async function wardenObjectLocalPosition(mark: Locator): Promise<WorldPoint> {
  const systemId = await mark.getAttribute('data-system-id')
  if (!systemId) throw new Error('The painted object has no owning system.')
  const coordinates = await wardenLocalCoordinates(mark.page(), systemId)
  const painted = await snapshotSvgCoordinates(mark)
  return coordinates.fromClient(painted.toClient({ x: 0, y: 0 }))
}

/** Measures painted Orbit radii in owner-local units, independently of viewport projection. */
export async function wardenOrbitLocalRadii(mark: Locator): Promise<{ horizontal: number; vertical: number }> {
  return (await wardenOrbitLocalGeometry(mark)).radii
}

/** Measures committed or preview Orbit paint in owner-local units across camera changes. */
export async function wardenOrbitLocalGeometry(mark: Locator, systemId?: string): Promise<{
  center: WorldPoint
  radii: { horizontal: number; vertical: number }
}> {
  const ownerId = systemId ?? await mark.evaluate(element =>
    element.getAttribute('data-system-id') ?? element.closest('.continuous-warden-system')?.getAttribute('data-system-id'))
  if (!ownerId) throw new Error('The painted Orbit has no owning system.')
  const coordinates = await wardenLocalCoordinates(mark.page(), ownerId)
  const axes = await mark.evaluate(element => {
    if (!(element instanceof SVGEllipseElement)) throw new Error('The Orbit has no ellipse.')
    const matrix = element.getScreenCTM()
    if (!matrix) throw new Error('The Orbit has no painted coordinate space.')
    const cx = element.cx.baseVal.value
    const cy = element.cy.baseVal.value
    const screen = (x: number, y: number) => {
      const point = new DOMPoint(x, y).matrixTransform(matrix)
      return { x: point.x, y: point.y }
    }
    return { center: screen(cx, cy), horizontal: screen(cx + element.rx.baseVal.value, cy), vertical: screen(cx, cy + element.ry.baseVal.value) }
  })
  const center = coordinates.fromClient(axes.center)
  const horizontal = coordinates.fromClient(axes.horizontal)
  const vertical = coordinates.fromClient(axes.vertical)
  return {
    center,
    radii: {
      horizontal: Math.hypot(horizontal.x - center.x, horizontal.y - center.y),
      vertical: Math.hypot(vertical.x - center.x, vertical.y - center.y),
    },
  }
}

/** Delivers a native click to a normalized point in an explicit system's local layout. */
export async function clickWardenSystemPoint(
  page: import('@playwright/test').Page,
  systemId: string,
  point: WorldPoint,
): Promise<WorldPoint> {
  const map = wardenMap(page)
  const zoomOut = workspaceZoomControls(page).getByRole('button', { name: 'Zoom out', exact: true })
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const coordinates = await wardenLocalCoordinates(page, systemId)
    const client = coordinates.toClient({ x: 64 + 832 * point.x, y: 72 + 416 * point.y })
    const deliveredClient = { x: Math.round(client.x), y: Math.round(client.y) }
    const hitsMap = await map.evaluate((element, input) =>
      element.contains(document.elementFromPoint(input.x, input.y)), deliveredClient)
    if (hitsMap) {
      await page.mouse.click(deliveredClient.x, deliveredClient.y)
      const delivered = coordinates.fromClient(deliveredClient)
      return { x: (delivered.x - 64) / 832, y: (delivered.y - 72) / 416 }
    }
    if (await zoomOut.isDisabled()) break
    await zoomOut.click()
  }
  throw new Error(`System point (${point.x}, ${point.y}) is unreachable through public zoom controls.`)
}

/** Frames the selected entity through the same map controls on desktop and compact viewports. */
export async function centerWorkspaceSelection(page: import('@playwright/test').Page): Promise<void> {
  const compactClose = page.getByRole('button', { name: 'Close inspector panel', exact: true })
  if (await compactClose.isVisible()) await compactClose.click()
  await workspaceZoomControls(page).getByRole('button', { name: 'Center selected target', exact: true }).click()
}

/** Frames the Cluster without changing the inspected target or its draft. */
export async function fitWorkspaceMap(page: import('@playwright/test').Page): Promise<void> {
  await dismissAddChooser(page)
  await workspaceZoomControls(page).getByRole('button', { name: 'Fit map', exact: true }).click()
}

export type SingleSystemWorkspaceOptions = {
  clusterName?: string
  systemName?: string
  viewport?: { width: number; height: number }
}

/** Creates a fresh one-system workspace and frames its detail on the Cluster canvas. */
export async function createSingleSystemWorkspace(
  page: import('@playwright/test').Page,
  options: SingleSystemWorkspaceOptions = {},
): Promise<{ clusterName: string; systemName: string; systemId: string }> {
  const clusterName = options.clusterName ?? 'Kestrel Reach'
  const systemName = options.systemName ?? 'Vesper'
  if (options.viewport) await page.setViewportSize(options.viewport)

  await page.goto('/')
  await waitForWorkspaceStartup(page)
  await expect(page.getByRole('heading', { name: 'Give the unknown a name.' })).toBeVisible()
  await page.getByLabel('Jump Cluster', { exact: true }).fill(clusterName)
  await page.getByLabel('First Zone', { exact: true }).fill(systemName)
  await page.getByRole('button', { name: 'Create local workspace', exact: true }).click()
  const map = wardenMap(page)
  await expect(map).toHaveAccessibleName(`${clusterName} continuous map`)
  await fitWorkspaceMap(page)
  const system = map.locator('.continuous-warden-system-anchor[data-system-id]')
  await expect(system).toHaveCount(1)
  const systemId = await system.getAttribute('data-system-id')
  if (!systemId) throw new Error('The created system anchor is missing its domain identity.')
  await map.locator('.continuous-warden-name-target')
    .and(map.getByRole('button', { name: `Select ${systemName}`, exact: true })).click()
  await centerWorkspaceSelection(page)

  for (const panel of ['hierarchy', 'inspector'] as const) {
    const compactClose = page.getByRole('button', { name: `Close ${panel} panel`, exact: true })
    if (await compactClose.isVisible().catch(() => false)) {
      await compactClose.click()
      continue
    }

    const toggleName = panel === 'hierarchy' ? 'Hierarchy' : 'Inspect'
    const toggle = page.getByRole('button', { name: toggleName, exact: true })
    if (await toggle.isVisible().catch(() => false) && await toggle.getAttribute('aria-expanded') === 'true') {
      await toggle.click()
    }
  }

  await expect(page.getByRole('group', { name: 'Map interaction mode' })
    .getByRole('button', { name: 'Select', exact: true })).toHaveAttribute('aria-pressed', 'true')
  return { clusterName, systemName, systemId }
}

/** Creates and places the Star required by a browser fixture through the catalogue. */
export async function createSingleSystemWorkspaceWithPrimaryStar(
  page: import('@playwright/test').Page,
  options: SingleSystemWorkspaceOptions = {},
): Promise<{ clusterName: string; systemName: string; systemId: string; primaryObjectId: string }> {
  const workspace = await createSingleSystemWorkspace(page, options)
  const { systemId } = workspace
  await (await selectCatalogueObjectButton(page, 'star')).click()
  await dismissAddChooser(page)
  await clickWardenSystemPoint(page, systemId, { x: 0.5, y: 0.5 })
  const map = wardenMap(page)
  const primaryObjects = map.locator(`.continuous-warden-object${domainIdentitySelector('data-system-id', systemId)}`)
  await expect(primaryObjects).toHaveCount(1)
  const primaryObjectId = await primaryObjects.first().getAttribute('data-object-id')
  if (!primaryObjectId) throw new Error('The primary Star is missing its domain identity.')
  await quitSystemAdd(page)
  return { ...workspace, primaryObjectId }
}

/** Reaches the public minimum zoom without assuming a particular starting level. */
export async function zoomOutMapToMinimum(page: import('@playwright/test').Page): Promise<void> {
  const zoomOut = workspaceZoomControls(page).getByRole('button', { name: 'Zoom out' })
  if (!(await zoomOut.isDisabled())) await dismissAddChooser(page)
  for (let step = 0; step < 64 && !(await zoomOut.isDisabled()); step += 1) {
    await zoomOut.click()
  }
  await expect(zoomOut).toBeDisabled()
}

/** Opens the compact popover that contains the zoom slider and named pan controls. */
export async function openWorkspaceZoomNavigation(
  page: import('@playwright/test').Page,
): Promise<import('@playwright/test').Locator> {
  const toggle = workspaceZoomControls(page).getByRole('button', { name: 'Open map navigation controls' })
  await dismissAddChooser(page)
  if (await toggle.getAttribute('aria-expanded') !== 'true') {
    await toggle.click()
  }
  const controls = page.getByRole('group', { name: 'Map zoom' })
  await expect(controls).toBeVisible()
  return controls
}

/**
 * Opens Hierarchy through its edge tab and intentionally dismisses the Add chooser first.
 * Reuse the returned locator after preparing a palette drag source; calling this helper again dismisses that chooser.
 */
export async function openWorkspaceHierarchy(
  page: import('@playwright/test').Page,
  name: 'Zone hierarchy' | 'Jump Cluster contents' | 'Annotation hierarchy' = 'Jump Cluster contents',
): Promise<import('@playwright/test').Locator> {
  await dismissAddChooser(page)
  const desktopHierarchy = page.getByRole('complementary', { name, exact: true })
  const compactHierarchy = page.getByRole('dialog', { name, exact: true })
  if (!(await desktopHierarchy.isVisible()) && !(await compactHierarchy.isVisible())) {
    await page.getByRole('button', { name: 'Hierarchy', exact: true }).click()
  }
  await expect.poll(async () =>
    await desktopHierarchy.isVisible() || await compactHierarchy.isVisible(),
  ).toBe(true)
  return await compactHierarchy.isVisible() ? compactHierarchy : desktopHierarchy
}

/** Hides the Inspector through its visible panel control while preserving any chart draft. */
export async function hideWorkspaceInspector(page: import('@playwright/test').Page): Promise<void> {
  const inspector = page.locator('#workspace-inspector-panel')
  if (!(await inspector.isVisible())) return

  const compactClose = page.getByRole('button', { name: 'Close inspector panel', exact: true })
  const desktopHide = page.getByRole('button', { name: 'Hide inspector', exact: true })
  if (await compactClose.isVisible()) await compactClose.click()
  else if (await desktopHide.isVisible()) await desktopHide.click()
  await expect(inspector).toBeHidden()
}

/** Opens the chart editor from Hierarchy through the Inspector consultation panel. */
export async function openChartDetailsEditor(
  page: import('@playwright/test').Page,
): Promise<import('@playwright/test').Locator> {
  const editor = page.getByRole('form', { name: 'Edit Jump Cluster details', exact: true })
  if (await editor.isVisible()) return editor

  const inspector = page.locator('#workspace-inspector-panel')
  const chartDetails = inspector.getByRole('region', { name: 'Jump Cluster details', exact: true })
  const context = page.getByTestId('workspace-map-context-kind')
  await expect(context).toHaveText(/^(Jump Cluster|Zone)$/)
  const name = await context.textContent() === 'Jump Cluster' ? 'Jump Cluster contents' : 'Zone hierarchy'
  const compactHierarchy = page.getByRole('dialog', { name, exact: true })
  const hierarchyAlreadyOpen = await compactHierarchy.isVisible()
  if (hierarchyAlreadyOpen || !(await chartDetails.isVisible())) {
    // The map chrome is inert while a compact Inspector is open.
    if (await inspector.isVisible() && await inspector.getAttribute('role') === 'dialog') {
      await hideWorkspaceInspector(page)
    }

    const hierarchy = await compactHierarchy.isVisible()
      ? compactHierarchy
      : await openWorkspaceHierarchy(page, name)
    await hierarchy.getByRole('button', { name: 'Open Jump Cluster details', exact: true }).click()
    await expect(chartDetails).toBeVisible()
  }

  const edit = chartDetails.getByRole('button', { name: /^(Edit Jump Cluster details|Resume Jump Cluster details draft)$/ })
  await edit.click()
  await expect(editor).toBeVisible()
  return editor
}

/** Selects a map interaction mode through the shared Dock before a map gesture. */
export async function setWorkspaceMapMode(
  page: import('@playwright/test').Page,
  mode: 'Navigate' | 'Select' | 'Move',
): Promise<void> {
  const button = workspaceNavigation(page).getByRole('button', { name: mode, exact: true })
  if (await button.getAttribute('aria-pressed') !== 'true') {
    await dismissAddChooser(page)
    await button.click()
  }
}

/** Returns to the cluster through the real compact-context Back control. */
export async function returnToClusterMap(page: import('@playwright/test').Page): Promise<void> {
  const context = page.getByRole('navigation', { name: 'Map context and commands', exact: true })
  await expect(context).toBeVisible()
  const contextKind = workspaceMapContextType(page)
  await expect(contextKind).toHaveText(/^(Jump Cluster|Zone)$/)
  const back = context.getByRole('button', { name: 'Back to Jump Cluster', exact: true })
  if (await contextKind.textContent() === 'Zone') {
    // A closing review can still hide its focus-restoration target for one render.
    await expect(back).toBeVisible()
    await dismissAddChooser(page)
    await back.click()
  }
  await expect(contextKind).toHaveText('Jump Cluster')
}

/** Reveals the Dock's legacy action popover only when its requested command is not already visible. */
export async function dockAction(
  page: import('@playwright/test').Page,
  name: string,
): Promise<import('@playwright/test').Locator> {
  const toggle = page.getByRole('button', { name: /^(Add to map|Change type: .+)$/ })
  await expect(toggle).toBeVisible()
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click()
  const actions = page.getByRole('group', { name: 'Add to map', exact: true })
  await expect(actions).toBeVisible()
  const action = actions.getByRole('button', { name, exact: true })
  await expect(action).toBeVisible()
  return action
}

export async function clickDockAction(
  page: import('@playwright/test').Page,
  name: string,
  options: OrbitCreationOptions = {},
): Promise<string | undefined> {
  await (await dockAction(page, name)).click()
  await dismissAddChooser(page)

  if (name === 'Add orbit') return completeOrbitCreation(page, options)
  return undefined
}

/** Creates a Cluster system through the public map and returns its observed system identity. */
export async function addClusterSystem(
  page: import('@playwright/test').Page,
  options: { open?: boolean; position?: WorldPoint } = {},
): Promise<string | undefined> {
  const clusterMap = wardenMap(page)
  const systemMarks = clusterMap.locator('.continuous-warden-system-anchor[data-system-id]')
  await expect(clusterMap).toBeVisible()
  await expect(systemMarks.first()).toBeAttached()
  const existingSystemIds = new Set(await domainIdentityValues(systemMarks, 'data-system-id'))
  expect(existingSystemIds.size).toBeGreaterThan(0)

  await clickDockAction(page, 'Add Zone')

  const position = options.position ?? { x: 0.75, y: 0.75 }
  await clickNormalizedClusterPoint(page, clusterMap, position)
  await expect(systemMarks).toHaveCount(existingSystemIds.size + 1)
  const systemId = await newDomainIdentity(systemMarks, 'data-system-id', existingSystemIds)
  await quitSystemAdd(page)

  if (!options.open) return systemId

  await fitWorkspaceMap(page)
  const createdAction = clusterMap.locator(`.continuous-warden-name-target${domainIdentitySelector('data-system-id', systemId)}`)
  await expect(createdAction).toBeVisible()
  await createdAction.click()
  await expect(createdAction).toHaveClass(/is-selected/)
  await centerWorkspaceSelection(page)
  return systemId
}

async function dismissAddChooser(page: import('@playwright/test').Page): Promise<void> {
  const addToggle = page.getByRole('button', { name: /^(Add to map|Add annotation|Change type: .+)$/, includeHidden: true })
  if (await addToggle.getAttribute('aria-expanded') === 'true') {
    // Dismiss only the chooser so placement stays active.
    await page.keyboard.press('Escape')
    await expect(addToggle).toHaveAttribute('aria-expanded', 'false')
  }
}

export function jumpClusterBackupInput(page: import('@playwright/test').Page): import('@playwright/test').Locator {
  return page.getByLabel('Choose Jump Cluster backup JSON')
}

export function starSystemImportInput(page: import('@playwright/test').Page): import('@playwright/test').Locator {
  return page.getByLabel('Choose Zone JSON')
}

/** Opens the complete-cluster restore action in Map files and returns its file input. */
export async function openJumpClusterRestorePicker(
  page: import('@playwright/test').Page,
): Promise<import('@playwright/test').Locator> {
  const restore = await openMapFilesSection(page, 'Import or restore')
  await restore.getByRole('menuitem', { name: 'Restore Jump Cluster from JSON', exact: true }).click()
  await setHeaderMapActionsOpen(page, false)
  return jumpClusterBackupInput(page)
}

/** Opens the explicit standalone-system append action in Map files and returns its file input. */
export async function openStarSystemImportPicker(
  page: import('@playwright/test').Page,
): Promise<import('@playwright/test').Locator> {
  const restore = await openMapFilesSection(page, 'Import or restore')
  await restore.getByRole('menuitem', { name: 'Add a Zone from JSON', exact: true }).click()
  await setHeaderMapActionsOpen(page, false)
  return starSystemImportInput(page)
}

/** Returns the public review dialog for replacing the active Jump Cluster from a backup. */
export function jumpClusterRestoreReviewDialog(page: import('@playwright/test').Page): import('@playwright/test').Locator {
  return page.getByRole('dialog', { name: 'Replace Jump Cluster', exact: true })
}

/** Opens a complete local backup for review through the editor's public Map files action. */
export async function reviewJumpClusterBackup(
  page: import('@playwright/test').Page,
  name: string,
  content: string,
): Promise<import('@playwright/test').Locator> {
  await setJsonFile(await openJumpClusterRestorePicker(page), name, content)
  return jumpClusterRestoreReviewDialog(page)
}

/** Opens a standalone system file and reviews the proposed anchor. */
export async function reviewStarSystemImport(
  page: import('@playwright/test').Page,
  name: string,
  content: string,
): Promise<import('@playwright/test').Locator> {
  await setJsonFile(await openStarSystemImportPicker(page), name, content)
  const placement = page.getByRole('group', { name: 'Standalone Zone placement controls', exact: true })
  await placement.getByRole('button', { name: 'Review placement', exact: true }).click()
  return importReviewDialog(page)
}

/** Resolves a complete-backup replacement through the review's visible action. */
export async function resolveJumpClusterRestoreReview(
  review: import('@playwright/test').Locator,
  choice: 'confirm' | 'cancel',
  discardDrafts = false,
): Promise<void> {
  await expect(review).toBeVisible()
  const discard = review.getByRole('checkbox', {
    name: /discard current drafts if the replacement succeeds/i,
    exact: true,
  })
  if (await discard.count()) {
    if (discardDrafts) await discard.check()
  }
  await review.getByRole('button', {
    name: choice === 'confirm' ? /^(?:Replace|Open) Jump Cluster$/ : 'Return to editing',
    exact: true,
  }).click()
}

/** Returns the public review dialog for a prepared destructive change. */
export function deletionReviewDialog(page: import('@playwright/test').Page): import('@playwright/test').Locator {
  return page.getByRole('dialog', { name: 'Review deletion', exact: true })
}

/** Returns the public review dialog for a validated standalone star-system import. */
export function importReviewDialog(page: import('@playwright/test').Page): import('@playwright/test').Locator {
  return page.getByRole('dialog', { name: 'Review Zone Restore', exact: true })
}

/** Resolves a deletion review through its visible action. Read its summary before calling this helper. */
export async function resolveDeletionReview(
  review: import('@playwright/test').Locator,
  choice: 'confirm' | 'cancel',
): Promise<void> {
  await expect(review).toBeVisible()
  await review.getByRole('button', {
    name: choice === 'confirm' ? 'Confirm deletion' : 'Cancel deletion',
    exact: true,
  }).click()
}

/** Resolves an import review through its visible action. Read its summary before calling this helper. */
export async function resolveImportReview(
  review: import('@playwright/test').Locator,
  choice: 'confirm' | 'cancel',
): Promise<void> {
  await expect(review).toBeVisible()
  await review.getByRole('button', {
    name: choice === 'confirm' ? 'Restore a Zone' : 'Cancel restore',
    exact: true,
  }).click()
}

const mapJsonDownloadLabels = {
  'Export Jump Cluster JSON': 'Download private Jump Cluster JSON',
  'Export Zone JSON': 'Download private Zone JSON',
} as const

export async function downloadJson(
  page: import('@playwright/test').Page,
  buttonName: keyof typeof mapJsonDownloadLabels,
  input: 'pointer' | 'keyboard' = 'pointer',
): Promise<ExportedMap> {
  const downloads = await openMapFilesSection(page, 'Download or back up', input)
  try {
    const downloadPromise = page.waitForEvent('download')
    const action = downloads.getByRole('menuitem', { name: mapJsonDownloadLabels[buttonName], exact: true })
    if (input === 'keyboard') await action.press('Enter')
    else await action.click()
    const download = await downloadPromise
    if (input === 'keyboard') expect(download.suggestedFilename()).toMatch(/\.json$/i)
    const json = await readFile(await download.path(), 'utf8')
    await page.evaluate(() => { (window as DownloadWindow).__mapExportBlobs?.shift() })
    return JSON.parse(json) as ExportedMap
  } finally {
    if (input === 'pointer') await setHeaderMapActionsOpen(page, false)
  }
}

export async function openFieldDefinitionDialog(
  page: import('@playwright/test').Page,
): Promise<import('@playwright/test').Locator> {
  await page.getByRole('button', { name: 'Open settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true })
  await settings.getByRole('tab', { name: /^Fields/ }).click()
  return settings
}

export async function editFieldDefinition(dialog: import('@playwright/test').Locator): Promise<void> {
  await dialog.getByRole('button', { name: 'Edit field definition' }).click()
}

export async function editMapObject(page: import('@playwright/test').Page): Promise<void> {
  const addToggle = page.getByRole('button', { name: /^(Add to map|Change type: .+)$/, includeHidden: true })
  if (await addToggle.getAttribute('aria-expanded') === 'true') {
    await addToggle.click()
    await expect(addToggle).toHaveAttribute('aria-expanded', 'false')
  }
  const edit = page.getByRole('button', { name: 'Edit map object', exact: true })
  const apply = page.getByRole('button', { name: /^Apply changes/ })
  await expect(edit.or(apply)).toBeVisible()
  if (await edit.isVisible()) await edit.click()
  else await expect(apply).toBeVisible()
}

export async function saveMapObject(page: import('@playwright/test').Page): Promise<void> {
  await page.getByRole('button', { name: /^Apply changes/ }).click()
}

export type InspectorSelectionOption = string
  | { label: string | RegExp; value?: string }
  | { identity: { attribute: 'data-object-id' | 'data-orbit-id'; id: string } }

/** Selects through the Inspector's public semantic control, whether a legacy native select or Nuxt UI Select. */
export async function selectInspectorOption(
  control: import('@playwright/test').Locator,
  option: InspectorSelectionOption,
): Promise<void> {
  const tagName = await control.evaluate(element => element.tagName)
  if (tagName === 'SELECT') {
    if (typeof option === 'string') {
      await control.selectOption(option)
    } else if ('identity' in option) {
      await control.selectOption(option.identity.id)
    } else if (option.value !== undefined) {
      await control.selectOption(option.value)
    } else if (typeof option.label === 'string') {
      await control.selectOption({ label: option.label })
    } else {
      throw new Error('Native select options need a string label or value.')
    }
    return
  }

  if (typeof option !== 'string' && 'identity' in option) {
    await control.click()
    const { attribute, id } = option.identity
    const selector = `[${attribute}="${escapeAttributeSelectorValue(id)}"]`
    const optionControl = control.page().getByRole('option').filter({ has: control.page().locator(selector) })
    await expect(optionControl).toHaveCount(1)
    await expect(optionControl).toBeVisible()
    await optionControl.click()
    return
  }

  const label = typeof option === 'string' ? option : option.label
  await control.click()
  const optionControl = control.page().getByRole('option', { name: label, exact: typeof label === 'string' })
  await expect(optionControl).toBeVisible()
  await optionControl.click()
}

/** Reads the current Inspector selection from its visible value label, preserving USelect semantics. */
export async function readInspectorSelection(control: import('@playwright/test').Locator): Promise<string> {
  const tagName = await control.evaluate(element => element.tagName)
  if (tagName === 'SELECT') return control.inputValue()

  const selectedValue = control.locator('[data-slot="value"]')
  if (await selectedValue.count()) return (await selectedValue.innerText()).trim()
  return ''
}

export async function addCustomFieldThroughDialog(
  page: import('@playwright/test').Page,
  name: string,
  type: string,
  options?: string,
): Promise<void> {
  const dialog = await openFieldDefinitionDialog(page)
  await dialog.getByRole('button', { name: 'New custom field' }).click()
  await dialog.getByLabel('Custom field label').fill(name)
  const typeLabel = ({
    text: 'Text',
    number: 'Number',
    boolean: 'Boolean',
    'single-select': 'Single-select',
  } as Record<string, string>)[type] ?? type
  await selectInspectorOption(dialog.getByLabel('Value type'), typeLabel)
  if (options !== undefined) {
    await dialog.getByLabel('New field choices').fill(options)
  }
  await dialog.getByRole('button', { name: 'Add custom field', exact: true }).click()
  await dialog.getByRole('button', { name: 'Close settings' }).click()
}

export type DownloadedImage = {
  type: string
  size: number
  text?: string
  sourceSvgText?: string
  width?: number
  height?: number
  signature?: number[]
}

export async function downloadImage(
  page: import('@playwright/test').Page,
  mimeType: 'image/svg+xml' | 'image/png',
  scope?: 'Entire Cluster' | 'Selected Zone' | 'Current viewport',
): Promise<DownloadedImage> {
  const images = await openMapFilesSection(page, 'Export an image')
  if (scope) {
    const scopeMenu = page.getByRole('menuitem', { name: /^Image scope/ })
    if (await scopeMenu.count()) {
      await scopeMenu.hover()
      await page.getByRole('menuitem', { name: scope, exact: true }).click()
    }
  }
  const action = mimeType === 'image/png' ? 'Warden PNG' : 'Warden SVG'
  try {
    const downloadPromise = page.waitForEvent('download')
    await images.getByRole('menuitem', { name: action, exact: true }).click()
    const file = await readFile(await (await downloadPromise).path())
    const sourceSvgText = await page.evaluate(async (expectedType) => {
      const blobs = (window as DownloadWindow).__mapExportBlobs ?? []
      const index = blobs.findIndex(blob => blob.type.startsWith(expectedType))
      if (index >= 0) blobs.splice(index, 1)
      if (expectedType === 'image/svg+xml') return undefined
      const intermediateSvg = blobs.findIndex(item => item.type.startsWith('image/svg+xml'))
      const sourceSvg = intermediateSvg >= 0 ? blobs.splice(intermediateSvg, 1)[0] : undefined
      return sourceSvg?.text()
    }, mimeType)
    if (mimeType === 'image/svg+xml') {
      return { type: mimeType, size: file.length, text: file.toString('utf8') }
    }
    return {
      type: mimeType,
      size: file.length,
      sourceSvgText,
      signature: Array.from(file.subarray(0, 8)),
      width: file.readUInt32BE(16),
      height: file.readUInt32BE(20),
    }
  } finally {
    await setHeaderMapActionsOpen(page, false)
  }
}

export async function inspectImageSvg(
  page: import('@playwright/test').Page,
  text: string,
): Promise<{
  viewBox: [number, number, number, number]
  width: number
  height: number
  contentTransform: string | null
  texts: string[]
  systemTitle: {
    text: string
    x: number
    y: number
    width: number
    fontSize: number
    fill: string
  } | null
  titleStyle: string | null
  backgroundFill: string | null
  glyphFill: string | null
  textFills: string[]
  markColors: string[]
}> {
  return page.evaluate((content) => {
    const svg = new DOMParser().parseFromString(content, 'image/svg+xml').documentElement
    const viewBox = svg.getAttribute('viewBox')
    if (svg.localName !== 'svg' || !viewBox) throw new Error('The downloaded SVG is invalid.')
    const viewBoxValues = viewBox.trim().split(/\s+/).map(Number)
    if (viewBoxValues.length !== 4 || viewBoxValues.some(value => !Number.isFinite(value))) {
      throw new Error('The downloaded SVG has an invalid viewBox.')
    }
    const [minX, minY, width, height] = viewBoxValues
    if (minX === undefined || minY === undefined || width === undefined || height === undefined) {
      throw new Error('The downloaded SVG has an invalid viewBox.')
    }
    const parsedViewBox: [number, number, number, number] = [minX, minY, width, height]
    const fill = (selector: string) => svg.querySelector<SVGElement>(selector)?.style.getPropertyValue('fill') ?? null
    const stroke = (selector: string) => svg.querySelector<SVGElement>(selector)?.style.getPropertyValue('stroke') ?? null
    const title = svg.querySelector<SVGTextElement>('.system-map-export-title')
    const systemTitle = title
      ? (() => {
          const text = title.textContent?.trim() ?? ''
          const fontSize = Number(title.style.fontSize.replace('px', ''))
          const context = document.createElement('canvas').getContext('2d')
          if (!context) throw new Error('Could not measure the exported system title.')
          context.font = `${title.style.fontWeight} ${fontSize}px ${title.style.fontFamily}`
          return {
            text,
            x: Number(title.getAttribute('x')),
            y: Number(title.getAttribute('y')),
            width: context.measureText(text).width,
            fontSize,
            fill: title.style.getPropertyValue('fill'),
          }
        })()
      : null
    return {
      viewBox: parsedViewBox,
      width: Number(svg.getAttribute('width')?.replace('px', '')),
      height: Number(svg.getAttribute('height')?.replace('px', '')),
      contentTransform: svg.querySelector('.cluster-map-content, .system-map-content')?.getAttribute('transform') ?? null,
      texts: Array.from(svg.querySelectorAll('text')).map(element => element.textContent?.trim() ?? ''),
      systemTitle,
      titleStyle: svg.querySelector('.cluster-map-title, .map-title')?.getAttribute('style') ?? null,
      backgroundFill: fill('.cluster-map-background, .map-background'),
      glyphFill: fill('.system-object-glyph'),
      textFills: Array.from(svg.querySelectorAll<SVGElement>('text'), element => element.style.getPropertyValue('fill'))
        .filter(Boolean),
      markColors: [
        fill('.system-object-glyph'),
        fill('.cluster-exit-mark'),
        fill('.cluster-system-seal'),
        stroke('.cluster-route-line'),
        stroke('.orbit-ring'),
        stroke('.cluster-system-card'),
      ].filter((color): color is string => Boolean(color) && color !== 'none' && color !== 'transparent'),
    }
  }, text)
}

export async function setJsonFile(
  input: import('@playwright/test').Locator,
  name: string,
  content: string,
): Promise<void> {
  await setHeaderMapActionsOpen(input.page(), true)
  await input.evaluate((element, file) => {
    const input = element as HTMLInputElement
    const transfer = new DataTransfer()
    transfer.items.add(new File([file.content], file.name, { type: 'application/json' }))
    input.files = transfer.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, { name, content })
}

export const catalogueSubtypes = [
  'star',
  'planet',
  'moon',
  'asteroid',
  'belt',
  'station',
  'base',
  'colony',
  'vessel',
  'derelict',
  'jump-point',
  'anomaly',
  'nebula',
  'hazard',
  'other',
] as const

export const objectPaletteCategoryBySubtype: Record<typeof catalogueSubtypes[number], string> = {
  star: 'Celestial bodies',
  planet: 'Celestial bodies',
  moon: 'Celestial bodies',
  asteroid: 'Small bodies and fields',
  belt: 'Small bodies and fields',
  station: 'Installations',
  base: 'Installations',
  colony: 'Installations',
  vessel: 'Vessels',
  derelict: 'Vessels',
  'jump-point': 'Jump Points',
  anomaly: 'Phenomena',
  nebula: 'Phenomena',
  hazard: 'Phenomena',
  other: 'Other',
}

export type CatalogueCreationTarget =
  | { kind: 'free'; x: number; y: number }
  | { kind: 'orbit'; orbitId: string; angleDegrees?: number }
  | { kind: 'orbit'; label: string; angleDegrees?: number }

export type CatalogueCreationOptions = {
  target?: CatalogueCreationTarget
  preserveDraft?: boolean
  noSelection?: boolean
  typeLabel?: string
}

export type OrbitCreationTarget =
  | { kind: 'center'; x: number; y: number }
  | { kind: 'host'; objectId: string }
  | { kind: 'host'; name: string }

export type OrbitCreationOptions = {
  target?: OrbitCreationTarget
  preserveDraft?: boolean
  noSelection?: boolean
}

export async function selectCatalogueObjectButton(
  page: import('@playwright/test').Page,
  subtype: typeof catalogueSubtypes[number],
): Promise<import('@playwright/test').Locator> {
  // The same trigger names the active type once placement starts.
  const addMenu = page.getByRole('button', { name: /^(Add to map|Change type: .+)$/, includeHidden: true })
  const palette = page.getByRole('region', { name: 'Object palette' })
  if (await addMenu.getAttribute('aria-expanded') !== 'true') {
    await addMenu.click()
  }
  await expect(addMenu).toHaveAttribute('aria-expanded', 'true')
  await expect(palette).toBeVisible()
  const label = subtype.split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
  const category = objectPaletteCategoryBySubtype[subtype]
  const back = palette.getByRole('button', { name: 'Categories', exact: true })
  if (await back.isVisible()) await back.click()
  await palette.getByRole('group', { name: 'Object categories' })
    .getByRole('button', { name: category, exact: true })
    .click()
  return palette.getByRole('group', { name: category })
    .getByRole('button', { name: `Add ${label}` })
}

export async function addCatalogueObject(
  page: import('@playwright/test').Page,
  subtype: typeof catalogueSubtypes[number],
  options: CatalogueCreationOptions = {},
): Promise<string> {
  await (await selectCatalogueObjectButton(page, subtype)).click()
  return completeCatalogueObjectCreation(page, subtype, options)
}

/** Completes an armed catalogue type by choosing its logical destination and clicking the map. */
export async function completeCatalogueObjectCreation(
  page: import('@playwright/test').Page,
  subtype: typeof catalogueSubtypes[number],
  options: CatalogueCreationOptions = {},
): Promise<string> {
  const subtypeLabel = subtype.split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
  const controls = page.getByRole('group', { name: `${subtypeLabel} creation controls` })
  const placementToggle = controls.getByRole('button', { name: 'Placement', exact: true })
  if (await placementToggle.getAttribute('aria-expanded') !== 'true') await placementToggle.click()

  const map = page.getByRole('group', { name: /Zone map$/ }).first()
  const mapObjects = map.locator('.system-object[data-object-id]')
  const existingObjectIds = new Set(await domainIdentityValues(mapObjects, 'data-object-id'))
  const target = options.target ?? await defaultCatalogueCreationTarget(page, map, options)
  if (subtype === 'other') {
    await page.getByLabel('Type label', { exact: true }).fill(options.typeLabel ?? 'Other object')
  }

  if (target.kind === 'orbit') {
    if ('orbitId' in target) {
      await selectInspectorOption(page.getByLabel('Orbit placement', { exact: true }), {
        identity: { attribute: 'data-orbit-id', id: target.orbitId },
      })
    } else {
      await selectInspectorOption(page.getByLabel('Orbit placement', { exact: true }), target.label)
    }
    if (await placementToggle.getAttribute('aria-expanded') === 'true') await placementToggle.click()
    const orbit = 'orbitId' in target ? { id: target.orbitId } : target.label
    await clickSystemOrbitPoint(page, map, orbit, target.angleDegrees ?? 0)
  } else {
    await selectInspectorOption(page.getByLabel('Orbit placement', { exact: true }), 'Free map position')
    if (await placementToggle.getAttribute('aria-expanded') === 'true') await placementToggle.click()
    await clickNormalizedSystemPoint(page, map, target)
  }

  if (await placementToggle.getAttribute('aria-expanded') === 'true') await placementToggle.click()
  await quitSystemAdd(page)

  const createdObjectId = await newDomainIdentity(mapObjects, 'data-object-id', existingObjectIds)
  if (!options.noSelection && !options.preserveDraft) {
    const hierarchy = await openWorkspaceHierarchy(page)
    const createdObject = hierarchy.locator(domainIdentitySelector('data-object-id', createdObjectId))
    await expect(createdObject).toBeVisible()
    await createdObject.click()
  }
  return createdObjectId
}

async function defaultCatalogueCreationTarget(
  page: import('@playwright/test').Page,
  map: import('@playwright/test').Locator,
  options: CatalogueCreationOptions,
): Promise<CatalogueCreationTarget> {
  if (options.preserveDraft || options.noSelection) return { kind: 'free', ...await nextFreeSystemPoint(map) }

  const hierarchy = page.getByRole('complementary', { name: 'Zone hierarchy' })
  if (await hierarchy.count() > 0) {
    const selected = hierarchy.getByRole('treeitem', { selected: true })
    if (await selected.count() > 0) {
      const orbitId = await selected.first().getAttribute('data-orbit-id')
      if (orbitId) return { kind: 'orbit', orbitId }
    }
  }

  return { kind: 'free', ...await nextFreeSystemPoint(map) }
}

async function nextFreeSystemPoint(map: import('@playwright/test').Locator): Promise<WorldPoint> {
  const objectCount = await map.locator('.system-object').count()
  const gridIndex = Math.max(0, objectCount - 1) % 16
  return {
    x: ((gridIndex % 4) + 1) / 5,
    y: (Math.floor(gridIndex / 4) + 1) / 5,
  }
}

/** Creates an Orbit through its public Placement Add action and optionally inspects it from Hierarchy. */
export async function completeOrbitCreation(
  page: import('@playwright/test').Page,
  options: OrbitCreationOptions = {},
): Promise<string> {
  const controls = page.getByRole('group', { name: 'Orbit creation controls' })
  const placementToggle = controls.getByRole('button', { name: 'Placement', exact: true })
  if (await placementToggle.getAttribute('aria-expanded') !== 'true') await placementToggle.click()

  const map = page.getByRole('group', { name: /Zone map$/ }).first()
  const mapOrbits = map.locator('.orbit-mark[data-orbit-id]')
  const existingOrbitIds = new Set(await domainIdentityValues(mapOrbits, 'data-orbit-id'))
  const target = options.target ?? await defaultOrbitCreationTarget(page, map, options)
  const targetControl = page.getByLabel('Orbit center or host', { exact: true })
  if (target.kind === 'host') {
    if ('objectId' in target) {
      await selectInspectorOption(targetControl, {
        identity: { attribute: 'data-object-id', id: target.objectId },
      })
    } else {
      await selectInspectorOption(targetControl, `Around ${target.name}`)
    }
  } else {
    await selectInspectorOption(targetControl, 'Unoccupied center')
    if (await placementToggle.getAttribute('aria-expanded') === 'true') await placementToggle.click()
    await clickNormalizedSystemPoint(page, map, target)
  }

  if (target.kind === 'host') {
    const placementForm = page.getByRole('form', { name: 'Placement', exact: true })
    await placementForm.getByRole('button', { name: 'Add', exact: true }).click()
  }
  if (await placementToggle.getAttribute('aria-expanded') === 'true') await placementToggle.click()
  await quitSystemAdd(page)

  const createdOrbitId = await newDomainIdentity(mapOrbits, 'data-orbit-id', existingOrbitIds)
  if (!options.noSelection && !options.preserveDraft) {
    const hierarchy = await openWorkspaceHierarchy(page)
    const createdOrbit = hierarchy.locator(domainIdentitySelector('data-orbit-id', createdOrbitId))
    await expect(createdOrbit).toBeVisible()
    await createdOrbit.click()
  }
  return createdOrbitId
}

async function defaultOrbitCreationTarget(
  page: import('@playwright/test').Page,
  map: import('@playwright/test').Locator,
  options: OrbitCreationOptions,
): Promise<OrbitCreationTarget> {
  if (options.preserveDraft || options.noSelection) return { kind: 'center', x: 0.25, y: 0.25 }

  const hierarchy = page.getByRole('complementary', { name: 'Zone hierarchy' })
  if (await hierarchy.count() > 0) {
    const selected = hierarchy.getByRole('treeitem', { selected: true })
    if (await selected.count() > 0) {
      const objectId = await selected.first().getAttribute('data-object-id')
        ?? await selected.first().getAttribute('data-host-object-id')
      if (objectId) return { kind: 'host', objectId }
    }
  }

  return { kind: 'center', ...await nextFreeSystemPoint(map) }
}

export async function quitSystemAdd(page: import('@playwright/test').Page): Promise<void> {
  await dismissAddChooser(page)
  const quit = workspaceNavigation(page).getByRole('button', { name: 'Done, return to Select', exact: true })
  await expect(quit).toBeVisible()
  await quit.click()
}

function escapeAttributeSelectorValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}
