import { expect, test } from './fixtures'
import {
  addClusterSystem,
  centerWorkspaceSelection,
  createSingleSystemWorkspaceWithPrimaryStar,
  editMapObject,
  exposedContinuousObjectHitPoint,
  fitWorkspaceMap,
  openWorkspaceHierarchy,
  setWorkspaceMapMode,
  wardenMap,
  wardenObjectMark,
  wardenSystemAnchor,
  workspaceNavigation,
} from './helpers'

test('one Warden camera retains selection and focus through semantic zoom, Fit, and right-button map navigation @preview-smoke', async ({ page }) => {
  const { systemId, primaryObjectId, systemName } = await createSingleSystemWorkspaceWithPrimaryStar(page, {
    viewport: { width: 1440, height: 900 },
  })
  await addClusterSystem(page, { position: { x: 0.86, y: 0.72 } })
  await fitWorkspaceMap(page)
  const map = wardenMap(page)
  await expect(map).toHaveCount(1)
  await expect(page.locator('svg.system-map-svg')).toHaveCount(0)
  const scene = map.locator('.cluster-map-content')
  const systemNameMark = map.locator('.continuous-warden-name-target')
    .and(map.getByRole('button', { name: `Select ${systemName}`, exact: true }))
  const initialCamera = await scene.getAttribute('transform')
  if (!initialCamera) throw new Error('The Warden camera must be initialized.')

  const modeGroup = workspaceNavigation(page).getByRole('group', { name: 'Map interaction mode' })
  const selectMode = modeGroup.getByRole('button', { name: 'Select', exact: true })
  const moveMode = modeGroup.getByRole('button', { name: 'Move', exact: true })
  await expect(selectMode).toHaveAttribute('aria-pressed', 'true')
  await expect(modeGroup.getByRole('button', { name: 'Navigate', exact: true })).toHaveCount(0)
  await systemNameMark.click()
  await expect(systemNameMark).toHaveClass(/is-selected/)
  await expect(scene).toHaveAttribute('transform', initialCamera)
  await centerWorkspaceSelection(page)
  const star = wardenObjectMark(page, systemId, primaryObjectId)
  await expect(star).toBeVisible()
  await expect(scene).not.toHaveAttribute('transform', initialCamera)

  const dock = workspaceNavigation(page)
  const frame = map.locator(`.continuous-warden-system[data-system-id="${systemId}"] .continuous-warden-system-envelope`)
  await expect(frame).toHaveClass(/is-detailed/)
  // Measure the click against the settled detail frame after the Center animation.
  await expect.poll(() => frame.evaluate(async (element) => {
    if (!(element instanceof SVGRectElement)) return false
    const before = element.getScreenCTM()?.toString()
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    return before !== undefined && before === element.getScreenCTM()?.toString()
  })).toBe(true)
  await expect.poll(() => exposedContinuousObjectHitPoint(star)).not.toBeNull()
  const coveredPoint = await exposedContinuousObjectHitPoint(star)
  if (!coveredPoint) throw new Error('The primary Star must expose a pointer target before it is covered.')
  await dock.getByRole('button', { name: 'Annotate map' }).click()
  await dock.getByRole('button', { name: 'Add annotation', exact: true }).click()
  await page.getByRole('group', { name: 'Add annotation' }).getByRole('button', { name: 'Draw rectangle', exact: true }).click()
  const frameBefore = await frame.boundingBox()
  if (!frameBefore) throw new Error('The Zone frame must be visible for cross-frame drawing.')
  const firstPoint = { x: coveredPoint.x - 30, y: coveredPoint.y - 24 }
  expect(await frame.evaluate((element, point) => {
    if (!(element instanceof SVGRectElement)) return false
    const matrix = element.getScreenCTM()
    return !!matrix && element.isPointInFill(new DOMPoint(point.x, point.y).matrixTransform(matrix.inverse()))
  }, firstPoint)).toBe(true)
  await page.mouse.click(firstPoint.x, firstPoint.y)
  const annotationPlacement = page.getByRole('group', { name: 'Annotation placement' })
  await expect(annotationPlacement.getByRole('status')).toHaveText(new RegExp(`Zone.*${systemName}.*Place the opposite corner`))
  const outsideX = frameBefore.x + frameBefore.width + 24
  await page.mouse.click(outsideX, coveredPoint.y + 24)
  const annotationInspector = page.getByRole('region', { name: 'Annotation details' })
  await expect(annotationInspector).toContainText(new RegExp(`Zone.*${systemName}`))
  await annotationInspector.getByRole('textbox', { name: 'Annotation label' }).fill('Relay belt')
  await annotationInspector.getByRole('button', { name: 'Save annotation' }).click()
  const annotation = map.locator('.annotation-rectangle')
  await expect(annotation).toBeVisible()
  const markBounds = await annotation.boundingBox()
  expect(markBounds && markBounds.x + markBounds.width).toBeGreaterThan(frameBefore.x + frameBefore.width)
  expect(await frame.boundingBox()).toEqual(frameBefore)
  await dock.getByRole('button', { name: 'Objects', exact: true }).click()
  await expect(star).toHaveAttribute('aria-pressed', 'false')
  await page.mouse.click(coveredPoint.x, coveredPoint.y)
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  await systemNameMark.click()

  await moveMode.click()
  const system = wardenSystemAnchor(page, systemId)
  const anchorBeforeDrag = await system.getAttribute('transform')
  const viewportBeforeDrag = await scene.getAttribute('transform')
  if (!anchorBeforeDrag || !viewportBeforeDrag) throw new Error('The map target and camera must be ready for right-drag.')
  const contextMenu = page.getByRole('menu', { name: 'Map item actions', exact: true })
  const systemNameBackground = systemNameMark.locator('.continuous-warden-name-background')
  const pressRightButtonOnSystem = async () => {
    // Wait for the current label placement to receive pointer input after the camera or mode changes.
    await systemNameBackground.hover()
    const bounds = await systemNameBackground.boundingBox()
    if (!bounds) throw new Error('The right-button target has no visible bounds.')
    const point = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
    await page.mouse.move(point.x, point.y)
    await page.mouse.down({ button: 'right' })
    await page.evaluate(({ x, y, expectedSystemId }) => {
      const target = document.elementFromPoint(x, y)
      const systemTarget = target?.closest<SVGGElement>('.continuous-warden-name-target')
      if (systemTarget?.getAttribute('data-system-id') !== expectedSystemId) {
        throw new Error('The right press did not hit the expected system mark.')
      }
      systemTarget.dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, cancelable: true, button: 2, buttons: 2, clientX: x, clientY: y,
      }))
    }, { ...point, expectedSystemId: systemId })
    return point
  }

  const start = await pressRightButtonOnSystem()
  await page.mouse.move(start.x + 75, start.y + 32, { steps: 5 })
  await page.mouse.up({ button: 'right' })
  await expect(contextMenu).toHaveCount(0)
  await expect(scene).not.toHaveAttribute('transform', viewportBeforeDrag)
  await expect(system).toHaveAttribute('transform', anchorBeforeDrag)

  await pressRightButtonOnSystem()
  await expect(contextMenu).toHaveCount(0)
  await page.mouse.up({ button: 'right' })
  await expect(contextMenu.getByRole('menuitem', { name: 'Change Visibility', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(contextMenu).toBeHidden()

  const viewportBeforeFit = await scene.getAttribute('transform')
  if (!viewportBeforeFit) throw new Error('The Warden camera must remain initialized after the gesture.')
  await fitWorkspaceMap(page)
  await expect(scene).not.toHaveAttribute('transform', viewportBeforeFit)
  await map.focus()
  const addToggle = workspaceNavigation(page).getByRole('button', { name: 'Add to map', exact: true })
  await page.keyboard.press('a')
  await expect(addToggle).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(addToggle).toHaveAttribute('aria-expanded', 'false')
  await map.focus()
  await page.keyboard.press('m')
  await expect(moveMode).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('s')
  await expect(selectMode).toHaveAttribute('aria-pressed', 'true')

  await setWorkspaceMapMode(page, 'Select')
  await centerWorkspaceSelection(page)
  await star.press('Enter')
  await editMapObject(page)
  const inspector = page.locator('#workspace-inspector-panel')
  const draftName = inspector.getByLabel('Name', { exact: true })
  await draftName.fill('Unapplied Primary')
  await expect(star).toHaveAccessibleName(/Unapplied Primary/)
  const hierarchy = await openWorkspaceHierarchy(page, 'Jump Cluster contents')
  const starRow = hierarchy.getByRole('treeitem', { name: /Select .*Unapplied Primary/ })
  await expect(starRow).toHaveAttribute('aria-selected', 'true')

  await star.focus()
  const bounds = await map.boundingBox()
  if (!bounds) throw new Error('The Warden canvas must be visible for wheel zoom.')
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await page.mouse.wheel(0, 1800)
  await expect(star).toHaveCount(0)
  await expect(annotation).toHaveCount(0)
  await expect(systemNameMark.or(map).and(page.locator(':focus'))).toHaveCount(1)
  await expect(draftName).toHaveValue('Unapplied Primary')
  await expect(starRow).toHaveAttribute('aria-selected', 'true')

  await centerWorkspaceSelection(page)
  await expect(annotation).toBeVisible()
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  await expect(star).toHaveAccessibleName(/Unapplied Primary/)
  await expect(draftName).toHaveValue('Unapplied Primary')
  await expect(map).toHaveCount(1)
})
