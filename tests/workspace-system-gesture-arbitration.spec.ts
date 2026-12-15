import { expect, test, type Locator, type Page } from './fixtures'
import {
  waitForWorkspaceSaved,
  captureMapExportBlobs,
  centerWorkspaceSelection,
  createSingleSystemWorkspaceWithPrimaryStar,
  clickWardenSystemPoint,
  dockAction,
  hideWorkspaceInspector,
  quitSystemAdd,
  selectInspectorOption,
  selectCatalogueObjectButton,
  wardenMap,
  wardenObjectMark,
  wardenOrbitLocalGeometry,
  wardenLocalCoordinates,
  workspaceZoomControls,
} from './helpers'

type ScreenPoint = { x: number; y: number }

test.describe('with the tool guide shown', () => {
  test.use({ toolGuide: 'shown' })

test('Add menu previews Orbit placement across clicks and cancels without publishing @ui-smoke', async ({ page }) => {
  const { systemId, primaryObjectId } = await createWorkspace(page)
  await closeVisiblePanels(page)
  const map = wardenMap(page)
  const host = wardenObjectMark(page, systemId, primaryObjectId)
  const rings = map.locator(`.continuous-warden-orbit-target[data-system-id="${systemId}"]`)
  const preview = map.locator('.orbit-creation-preview-ring')
  const add = page.getByRole('button', { name: /^(Add to map|Change type: .+)$/ })
  const guide = page.getByTestId('workspace-tool-guide')
  const currentStep = guide.locator('[aria-current="step"]')

  await (await selectCatalogueObjectButton(page, 'station')).click()
  await expect(add).toHaveAttribute('aria-expanded', 'false')
  // The guide follows the armed tool, hosts its live instruction and always explains how to pan.
  await expect(guide.getByRole('heading', { name: 'Add Station' })).toBeVisible()
  await expect(guide.getByRole('status', { name: 'Placement instructions' })).toBeVisible()
  await expect(guide).toContainText('Right-drag')
  await host.hover()
  await expect(page.locator('.map-placement-cursor')).toContainText('Station')
  expect(await host.evaluate(element => getComputedStyle(element).cursor)).toBe('crosshair')

  await add.press('Enter')
  const station = page.getByRole('button', { name: 'Add Station', exact: true })
  await expect(station).toBeFocused()
  await station.press('Escape')
  await expect(add).toBeFocused()
  await add.press('Enter')
  await station.press('Enter')
  await expect(map).toBeFocused()
  await map.press('?')
  await expect(guide).toHaveCount(0)
  await expect(page.getByRole('status', { name: 'Placement instructions' })).toBeVisible()
  await map.press('?')
  await expect(guide).toBeVisible()
  await map.press('a')
  await expect(station).toBeFocused()
  const move = page.getByRole('toolbar', { name: 'Workspace navigation' }).getByRole('button', { name: 'Move', exact: true })
  await move.click()
  await expect(move).toHaveAttribute('aria-pressed', 'true')
  await expect(add).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.map-placement-cursor')).toHaveCount(0)
  await expect(guide.getByRole('heading', { name: 'Move' })).toBeVisible()

  await (await dockAction(page, 'Add orbit')).click()
  await expect(add).toHaveAttribute('aria-expanded', 'false')
  await expect(currentStep).toContainText('Center on an object or empty point')
  await host.click()
  await expect(preview).toBeVisible()
  await expect(rings).toHaveCount(0)
  const coordinates = await wardenLocalCoordinates(page, systemId)
  const center = (await wardenOrbitLocalGeometry(preview, systemId)).center
  const edge = coordinates.toClient({ x: center.x + 145, y: center.y + 20 })
  await page.mouse.move(edge.x, edge.y)
  await expect(page.locator('.map-placement-cursor')).toContainText('Orbit size')
  await expect(currentStep).toContainText('Confirm the previewed size')
  const shown = await wardenOrbitLocalGeometry(preview, systemId)
  await page.mouse.click(edge.x, edge.y)
  await expect(preview).toHaveCount(0)
  await expect(rings).toHaveCount(1)
  // An open tool guide obstructs part of the map, so the creation reveal may pan; compare geometry at rest.
  await waitForCameraAtRest(page)
  const committed = await wardenOrbitLocalGeometry(rings.first(), systemId)
  expect(committed.center.x).toBeCloseTo(shown.center.x, 2)
  expect(committed.center.y).toBeCloseTo(shown.center.y, 2)
  expect(committed.radii.horizontal).toBeCloseTo(shown.radii.horizontal, 2)
  await waitForWorkspaceSaved(page)

  await clickWardenSystemPoint(page, systemId, { x: .75, y: .65 })
  await expect(preview).toBeVisible()
  await expect(rings).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)
  await expect(rings).toHaveCount(1)

  await clickWardenSystemPoint(page, systemId, { x: .75, y: .65 })
  await expect(preview).toBeVisible()
  const freeCenter = (await wardenOrbitLocalGeometry(preview, systemId)).center
  const freeEdge = (await wardenLocalCoordinates(page, systemId)).toClient({ x: freeCenter.x + 65, y: freeCenter.y })
  await page.mouse.move(freeEdge.x, freeEdge.y)
  await map.focus()
  await page.keyboard.press('Enter')
  await expect(rings).toHaveCount(2)
  await quitSystemAdd(page)
  await waitForWorkspaceSaved(page)
  await page.getByRole('button', { name: /^Undo: Add Orbit/ }).click()
  await expect(rings).toHaveCount(1)
  await expect(page.locator('.map-placement-cursor')).toHaveCount(0)

  const helpLink = guide.getByRole('button', { name: 'More about Select in Help' })
  await helpLink.click()
  await expect(page.getByRole('dialog', { name: 'Map editor help' }).getByRole('heading', { name: 'Objects and Orbits' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(helpLink).toBeFocused()
})
})

/** Resolves once the Warden camera transform has stayed unchanged for ten consecutive animation frames. */
async function waitForCameraAtRest(page: Page): Promise<void> {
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

async function createWorkspace(page: Page) {
  await captureMapExportBlobs(page)
  const identity = await createSingleSystemWorkspaceWithPrimaryStar(page, { viewport: { width: 1440, height: 960 } })
  await waitForWorkspaceSaved(page)
  return identity
}

async function createHostedOrbit(page: Page): Promise<{
  map: Locator
  ring: Locator
  systemId: string
  primaryObjectId: string
}> {
  const { systemId, primaryObjectId } = await createWorkspace(page)
  await (await dockAction(page, 'Add orbit')).click()
  const controls = page.getByRole('group', { name: 'Orbit creation controls', exact: true })
  const placement = controls.getByRole('button', { name: 'Placement', exact: true })
  if (await placement.getAttribute('aria-expanded') !== 'true') await placement.click()
  await selectInspectorOption(page.getByLabel('Orbit center or host', { exact: true }), {
    identity: { attribute: 'data-object-id', id: primaryObjectId },
  })
  await page.getByRole('form', { name: 'Placement', exact: true })
    .getByRole('button', { name: 'Add', exact: true }).click()
  await quitSystemAdd(page)
  const map = wardenMap(page)
  const ring = map.locator(`.continuous-warden-orbit-target[data-system-id="${systemId}"]`)
  await expect(ring).toHaveCount(1)
  const { start } = await orbitDragPoints(ring, 1, .5)
  await page.mouse.click(start.x, start.y)
  await closeVisiblePanels(page)
  await centerWorkspaceSelection(page)
  await waitForWorkspaceSaved(page)
  return { map, ring, systemId, primaryObjectId }
}

async function closeVisiblePanels(page: Page): Promise<void> {
  const closeHierarchy = page.getByRole('button', { name: 'Close hierarchy panel', exact: true })
  if (await closeHierarchy.isVisible()) await closeHierarchy.click()
  await hideWorkspaceInspector(page)
}

async function orbitDragPoints(
  orbitTarget: Locator,
  scale: number,
  angle: number,
): Promise<{ start: ScreenPoint; end: ScreenPoint }> {
  return orbitTarget.evaluate((element, target) => {
    if (!(element instanceof SVGEllipseElement)) throw new Error('The Orbit input target is not an ellipse.')
    const ellipse = element
    const systemId = ellipse.getAttribute('data-system-id')
    const orbitId = ellipse.getAttribute('data-orbit-id')
    if (!systemId || !orbitId) throw new Error('The Orbit input target has no owner-qualified identity.')
    const transform = ellipse.getScreenCTM()
    if (!transform) throw new Error('The Orbit hit target is not attached to the map.')
    const cx = Number(ellipse.getAttribute('cx'))
    const cy = Number(ellipse.getAttribute('cy'))
    const rx = Number(ellipse.getAttribute('rx'))
    const ry = Number(ellipse.getAttribute('ry'))
    const map = element.closest('svg')
    const screenRadius = Math.max(
      Math.hypot(transform.a * rx, transform.b * rx),
      Math.hypot(transform.c * ry, transform.d * ry),
    )
    // Sample at most half a CSS pixel apart, preferring the requested angle over distant paint.
    // Native hits must land on the dashed ring itself; axis handles would change the drag's meaning.
    const sampleCount = Math.max(64, Math.ceil(4 * Math.PI * screenRadius))
    const inverse = transform.inverse()
    for (let sample = 0; sample < sampleCount; sample += 1) {
      const offset = Math.ceil(sample / 2) * (sample % 2 ? 1 : -1) * Math.PI * 2 / sampleCount
      const point = new DOMPoint(cx + rx * Math.cos(target.angle + offset), cy + ry * Math.sin(target.angle + offset))
        .matrixTransform(transform)
      for (const dx of [0, -1, 1]) {
        for (const dy of [0, -1, 1]) {
          const start = { x: Math.round(point.x) + dx, y: Math.round(point.y) + dy }
          const hit = document.elementFromPoint(start.x, start.y)
          const visibleArc = hit?.matches('.continuous-warden-orbit-visible-arc')
            && hit.getAttribute('data-system-id') === systemId && hit.getAttribute('data-orbit-id') === orbitId
          if (hit !== ellipse && !visibleArc) continue
          const localStart = new DOMPoint(start.x, start.y).matrixTransform(inverse)
          const destination = new DOMPoint(
            cx + (localStart.x - cx) * target.scale,
            cy + (localStart.y - cy) * target.scale,
          ).matrixTransform(transform)
          const end = { x: Math.round(destination.x), y: Math.round(destination.y) }
          const reachable = Array.from({ length: 7 }, (_, step) => {
            const x = start.x + (end.x - start.x) * step / 6
            const y = start.y + (end.y - start.y) * step / 6
            return map?.contains(document.elementFromPoint(x, y))
          }).every(Boolean)
          if (reachable) return { start, end }
        }
      }
    }
    throw new Error(`Orbit ${orbitId} in system ${systemId} has no frontmost painted ring hit with an unobstructed native drag path.`)
  }, { scale, angle })
}

async function orbitOffStrokeDragPoints(
  orbitTarget: Locator,
  angle: number,
  offsetPixels: number,
  dragPixels: number,
): Promise<{ start: ScreenPoint; end: ScreenPoint; hitClass: string; hitOrbitId: string | null }> {
  const painted = await orbitDragPoints(orbitTarget, 1, angle)
  return orbitTarget.evaluate((element, input) => {
    if (!(element instanceof SVGEllipseElement)) throw new Error('The Orbit input target is not an ellipse.')
    const matrix = element.getScreenCTM()
    if (!matrix) throw new Error('The Orbit hit target is not attached to the map.')
    const cx = element.cx.baseVal.value
    const cy = element.cy.baseVal.value
    const rx = element.rx.baseVal.value
    const ry = element.ry.baseVal.value
    const localStart = new DOMPoint(input.start.x, input.start.y).matrixTransform(matrix.inverse())
    const angleOnEllipse = Math.atan2((localStart.y - cy) / ry, (localStart.x - cx) / rx)
    const tangentLocal = {
      x: -rx * Math.sin(angleOnEllipse),
      y: ry * Math.cos(angleOnEllipse),
    }
    const tangent = {
      x: matrix.a * tangentLocal.x + matrix.c * tangentLocal.y,
      y: matrix.b * tangentLocal.x + matrix.d * tangentLocal.y,
    }
    const tangentLength = Math.hypot(tangent.x, tangent.y)
    if (!Number.isFinite(tangentLength) || tangentLength === 0) {
      throw new Error('The Orbit ring has no measurable screen-space tangent.')
    }
    let normal = { x: tangent.y / tangentLength, y: -tangent.x / tangentLength }
    const center = new DOMPoint(cx, cy).matrixTransform(matrix)
    const radial = { x: input.start.x - center.x, y: input.start.y - center.y }
    if (normal.x * radial.x + normal.y * radial.y < 0) normal = { x: -normal.x, y: -normal.y }
    const start = {
      x: Math.round(input.start.x + normal.x * input.offsetPixels),
      y: Math.round(input.start.y + normal.y * input.offsetPixels),
    }
    const end = {
      x: Math.round(start.x + normal.x * input.dragPixels),
      y: Math.round(start.y + normal.y * input.dragPixels),
    }
    const hit = document.elementFromPoint(start.x, start.y)
    return {
      start,
      end,
      hitClass: hit?.getAttribute('class') ?? '',
      hitOrbitId: hit?.closest('[data-orbit-id]')?.getAttribute('data-orbit-id') ?? null,
    }
  }, { start: painted.start, offsetPixels, dragPixels })
}

test('Select supports resizing a selected Orbit from its near-ring target at maximum zoom', async ({ page }) => {
  const { map, ring, systemId, primaryObjectId } = await createHostedOrbit(page)
  const controls = workspaceZoomControls(page)
  const zoomIn = controls.getByRole('button', { name: 'Zoom in', exact: true })
  await expect(ring).not.toHaveClass(/is-clipped/)
  const keyboardTarget = await ring.elementHandle()
  try {
    for (let step = 0; step < 18 && await zoomIn.isEnabled(); step++) await zoomIn.click()
    await expect(controls.locator('output').first()).toHaveText('320%')
    await expect(map.locator('.continuous-warden-orbit-visible-arc').first()).toBeVisible()
    // Arc paint replaces the visible stroke while the same native ellipse keeps keyboard ownership.
    expect(await ring.evaluate((element, original) => element === original, keyboardTarget)).toBe(true)
  } finally {
    await keyboardTarget.dispose()
  }
  await expect(map.getByRole('button', { name: 'Select Orbit 1', exact: true })).toHaveCount(1)

  await wardenObjectMark(page, systemId, primaryObjectId).press('Enter')
  await ring.press('Enter')
  await expect(page.getByRole('button', { name: 'Edit Orbit', exact: true })).toBeVisible()
  await wardenObjectMark(page, systemId, primaryObjectId).press('Enter')
  await closeVisiblePanels(page)
  const unselectedRadii = (await wardenOrbitLocalGeometry(ring, systemId)).radii
  const unselectedDrag = await orbitOffStrokeDragPoints(ring, .65, 8, 24)
  await page.mouse.move(unselectedDrag.start.x, unselectedDrag.start.y)
  await page.mouse.down()
  await page.mouse.move(unselectedDrag.end.x, unselectedDrag.end.y, { steps: 5 })
  await page.mouse.up()
  const afterUnselectedDrag = (await wardenOrbitLocalGeometry(ring, systemId)).radii
  expect(afterUnselectedDrag.horizontal).toBeCloseTo(unselectedRadii.horizontal, 2)
  expect(afterUnselectedDrag.vertical).toBeCloseTo(unselectedRadii.vertical, 2)
  const painted = await orbitDragPoints(ring, 1, .65)
  await page.mouse.click(painted.start.x, painted.start.y)
  await expect(page.getByRole('button', { name: 'Edit Orbit', exact: true })).toBeVisible()
  await expect(ring).toBeFocused()
  await closeVisiblePanels(page)
  const rotateHandle = map.getByRole('slider', { name: /Rotate .*Orbit 1$/ })
  const beforeRotation = await rotateHandle.getAttribute('aria-valuenow')
  expect(beforeRotation).not.toBeNull()
  await rotateHandle.press('ArrowRight')
  await expect(rotateHandle).not.toHaveAttribute('aria-valuenow', beforeRotation!)
  await waitForWorkspaceSaved(page)
  const before = await wardenOrbitLocalGeometry(ring, systemId)
  const drag = await orbitOffStrokeDragPoints(ring, .65, 8, 24)
  expect(drag.hitClass.split(/\s+/)).toContain('continuous-warden-orbit-hit-target')
  expect(drag.hitOrbitId).toBe(await ring.getAttribute('data-orbit-id'))
  await page.mouse.move(drag.start.x, drag.start.y)
  await page.mouse.down()
  try {
    await page.mouse.move(drag.end.x, drag.end.y, { steps: 5 })
    await expect.poll(async () => (await wardenOrbitLocalGeometry(ring, systemId)).radii.horizontal)
      .toBeGreaterThan(before.radii.horizontal + .5)
  } finally {
    await page.mouse.up()
  }
  await waitForWorkspaceSaved(page)
  expect((await wardenOrbitLocalGeometry(ring, systemId)).radii.horizontal)
    .toBeGreaterThan(before.radii.horizontal + .5)

  const wheelPoint = (await orbitDragPoints(ring, 1, .65)).start
  const rotationBeforeWheel = await rotateHandle.getAttribute('aria-valuenow')
  await page.mouse.move(wheelPoint.x, wheelPoint.y)
  await page.keyboard.down('Control')
  try {
    await page.mouse.wheel(0, 100)
  } finally {
    await page.keyboard.up('Control')
  }
  await expect(rotateHandle).not.toHaveAttribute('aria-valuenow', rotationBeforeWheel!)
  await expect(page.getByRole('button', { name: /^Undo: Rotate Orbit 1/ })).toBeEnabled()
})
