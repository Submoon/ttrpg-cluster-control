import { createLocalWorkspace, exportJumpCluster, restoreJumpClusterBackup } from '../domain/workspace'
import { expect, preparedCampaignTest, test, type Locator, type Page } from './fixtures'
import campaignBaseline from './fixtures/workspace-data-campaign-baseline.json' with { type: 'json' }
import {
  createSingleSystemWorkspace,
  editMapObject,
  jumpClusterRestoreReviewDialog,
  openChartDetailsEditor,
  openJumpClusterRestorePicker,
  openWorkspaceHierarchy,
  parseMapCameraTransform,
  resolveJumpClusterRestoreReview,
  saveMapObject,
  selectDraftPublication,
  setJsonFile,
  wardenMap,
  workspaceZoomControls,
} from './helpers'
import { workspaceWithRouteObjects } from './support/route-objects-fixture'
import { largestUnobstructedClientRect } from '../utils/map-usable-area'

function campaignForPresentation() {
  const workspace = restoreJumpClusterBackup(campaignBaseline)
  const [vesper, harrow] = workspace.cluster.systems
  vesper!.publication = 'revealed'
  harrow!.publication = 'revealed'
  vesper!.objects[1]!.publication = 'revealed'
  vesper!.objects[1]!.playerText = 'Iria can be seen from the shipping lanes.'
  vesper!.objects[1]!.description = 'Private Warden notes for the presentation test'
  vesper!.objects[2]!.publication = 'hidden'
  const route = workspace.cluster.routes[0]!
  route.playerShared = true
  const { root, occupant, orbit } = workspaceWithRouteObjects()
  workspace.cluster.routeContents[route.id] = {
    objects: [
      { ...root, publication: 'revealed', placement: { kind: 'route', progression: 0.9 } },
      { ...occupant, publication: 'revealed' },
    ],
    orbits: [orbit],
  }
  return exportJumpCluster(workspace)
}

const presentationTest = preparedCampaignTest.extend({
  campaignInput: [campaignForPresentation(), { scope: 'worker' }],
  campaignViewport: { width: 1440, height: 900 },
})

function presentationMenu(editor: Page) {
  return editor.getByRole('button', { name: 'Players', exact: true })
}

async function openPresentation(editor: Page): Promise<Page> {
  await presentationMenu(editor).click()
  const popup = editor.waitForEvent('popup')
  await editor.getByRole('menuitem', { name: 'Start presentation', exact: true }).click()
  return popup
}

async function clickEmptyMapSpace(page: Page, map: Locator): Promise<void> {
  const point = await map.evaluate(element => {
    const { left, top, width, height } = element.getBoundingClientRect()
    for (const row of [0.2, 0.4, 0.6, 0.8]) {
      for (const column of [0.2, 0.4, 0.6, 0.8]) {
        const x = left + width * column
        const y = top + height * row
        if (document.elementFromPoint(x, y) === element) return { x, y }
      }
    }
    return null
  })
  expect(point, 'a visible point on the unoccupied map canvas').not.toBeNull()
  await page.mouse.click(point!.x, point!.y)
}

async function measureMapSurface(map: Locator, measureObstructions = false) {
  return map.evaluate((element, measureObstructions) => {
    const svg = element as SVGSVGElement
    const matrix = svg.getScreenCTM()
    if (!matrix) throw new Error('The rendered map has no screen transform.')
    const box = (node: Element) => {
      const { left, top, right, bottom } = node.getBoundingClientRect()
      return { left, top, right, bottom }
    }
    const dashboard = measureObstructions ? svg.closest('[data-workspace-dashboard]') : null
    const obstructions = [...dashboard?.querySelectorAll('[data-map-obstruction]') ?? []]
      .filter(node => node.getClientRects().length && !node.closest('[inert], [aria-hidden=true]'))
      .filter(node => {
        const style = getComputedStyle(node)
        return style.visibility === 'visible' && Number(style.opacity) > 0
      }).map(box)
    return { rect: box(svg), obstructions, x: matrix.e, y: matrix.f, scale: matrix.a }
  }, measureObstructions)
}

test('the Warden opens a separate window with the published map', async ({ page }) => {
  test.setTimeout(60_000)
  await createSingleSystemWorkspace(page)

  const presentation = await openPresentation(page)
  await expect(presentation.getByRole('region', { name: 'Player-visible continuous map' })).toBeVisible()
  await expect(presentation.getByText('Vesper', { exact: true })).toBeVisible()
  await expect(presentation.getByRole('button', { name: 'Enter full screen' })).toBeVisible()
  await expect(presentation.getByRole('switch', { name: 'Free navigation' })).not.toBeChecked()
  await expect(presentation.getByRole('button', { name: 'Inspect Vesper', exact: true })).toHaveCount(1)
  await expect(presentation.getByRole('button', { name: 'Pan left' })).toHaveCount(0)
})

presentationTest('only explicit public cues frame the presentation and withdrawals keep its camera', async ({ campaignWorkspacePage: page }) => {
  presentationTest.setTimeout(60_000)
  const presentation = await openPresentation(page)
  await presentation.emulateMedia({ reducedMotion: 'reduce' })
  const map = presentation.getByRole('region', { name: 'Player-visible continuous map' })
  const camera = map.locator('svg[data-camera-transform]')
  await expect(map.getByText('Vesper Prime', { exact: true })).toBeVisible()
  await expect(map.getByText('Harrow', { exact: true })).toBeVisible()
  const overview = (await camera.getAttribute('data-camera-transform'))!

  await page.bringToFront()
  const hierarchy = await openWorkspaceHierarchy(page)
  const vesperItem = hierarchy.getByRole('treeitem', { name: 'Vesper Prime', exact: true })
  await vesperItem.click()
  await hierarchy.getByRole('treeitem', { name: /Select Nix in Vesper Prime/ }).click()
  await presentationMenu(page).click()
  await expect(page.getByRole('menuitem', { name: 'Frame on element', exact: true })).toBeDisabled()
  const openForPlayers = page.getByRole('menuitem', { name: 'Frame on element and open details', exact: true })
  await expect(openForPlayers).toBeDisabled()
  await expect(page.getByRole('menuitem', { name: 'Frame on view' })).toBeEnabled()
  await page.keyboard.press('Escape')
  await expect(camera).toHaveAttribute('data-camera-transform', overview)

  await hierarchy.getByRole('treeitem', { name: /Select Iria in Vesper Prime/ }).click()
  await presentationMenu(page).click()
  await page.getByRole('menuitem', { name: 'Frame on element', exact: true }).click()
  await expect(presentationMenu(page)).toBeFocused()
  await expect(map.getByRole('button', { name: 'Inspect Iria', exact: true })).toBeVisible()
  const reticle = map.locator('.player-frame-reticle')
  await expect(reticle).toBeVisible()
  expect(await reticle.evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0)
  await expect(camera).not.toHaveAttribute('data-camera-transform', overview)
  await expect(map.getByRole('button', { name: 'Inspect Nix', exact: true })).toHaveCount(0)
  await expect(presentation.locator('body')).not.toContainText('Private Warden notes for the presentation test')
  const info = presentation.getByRole('complementary', { name: 'Player information' })
  await expect(info).toBeHidden()
  await presentation.emulateMedia({ reducedMotion: 'no-preference' })
  await presentationMenu(page).click()
  await openForPlayers.click()
  await expect(reticle).toBeVisible()
  await expect.poll(() => reticle.evaluate(node => node.getAnimations({ subtree: true }).length)).toBeGreaterThan(0)
  const firstReticle = await reticle.elementHandle()
  await presentationMenu(page).click()
  await openForPlayers.click()
  await expect.poll(() => firstReticle!.evaluate(node => node.isConnected)).toBe(false)
  await expect(reticle).toBeVisible()
  await expect(info.getByRole('heading', { name: 'Iria', exact: true })).toBeVisible()
  await expect(info.getByText('Iria can be seen from the shipping lanes.')).toBeVisible()
  await expect(info).not.toContainText('Private Warden notes for the presentation test')
  await expect(presentationMenu(page)).toBeFocused()
  await expect(reticle).toHaveCount(0)
  await presentation.emulateMedia({ reducedMotion: 'reduce' })

  await presentation.getByRole('switch', { name: 'Free navigation' }).click()
  await presentation.getByRole('button', { name: 'Pan left' }).click()
  const panned = (await camera.getAttribute('data-camera-transform'))!
  await page.bringToFront()
  await hierarchy.getByRole('treeitem', { name: /^Select Jump Level 1:/ }).click()
  await presentationMenu(page).click()
  await page.getByRole('menuitem', { name: 'Frame on element', exact: true }).click()
  await expect(presentationMenu(page)).toBeFocused()
  await expect(camera).not.toHaveAttribute('data-camera-transform', panned)
  await expect(map.locator('.cluster-route.is-selected')).toHaveCount(1)
  await expect(presentation.getByRole('switch', { name: 'Free navigation' })).toBeChecked()

  // The Warden's route stays highlighted while the player centers their own object.
  await expect(info.getByRole('heading', { name: 'Iria', exact: true })).toBeVisible()
  const beforeLocalFrame = await camera.getAttribute('data-camera-transform')
  await presentation.getByRole('button', { name: 'Center selection', exact: true }).click()
  await expect(camera).not.toHaveAttribute('data-camera-transform', beforeLocalFrame!)
  await expect(map.locator('.cluster-route.is-selected')).toHaveCount(1)
  await info.getByRole('button', { name: 'Close player information' }).click()
  await page.bringToFront()
  const framedRoute = (await camera.getAttribute('data-camera-transform'))!
  await vesperItem.click()
  const chart = await openChartDetailsEditor(page)
  await selectDraftPublication(chart, 'Hidden')
  await chart.getByRole('button', { name: 'Apply details', exact: true }).click()
  await expect(map.getByText('Vesper Prime', { exact: true })).toHaveCount(0)
  await expect(camera).toHaveAttribute('data-camera-transform', framedRoute)
  // The shared route still exists from the other published endpoint.
  await expect(map.locator('.cluster-route.is-selected')).toHaveCount(1)

  await hierarchy.getByRole('treeitem', { name: /^Select Jump Level 1:/ }).click()
  await page.getByRole('button', { name: 'Set Jump Route visibility to Private', exact: true }).click()
  await expect(map.locator('.cluster-route')).toHaveCount(0)
  await page.getByRole('button', { name: 'Set Jump Route visibility to Shared', exact: true }).click()
  await expect(map.locator('.cluster-route')).toHaveCount(1)
  await expect(map.locator('.cluster-route.is-selected')).toHaveCount(0)
  await expect(camera).toHaveAttribute('data-camera-transform', framedRoute)

  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await page.getByRole('combobox').fill('Captured echo')
  await page.getByRole('option', { name: /Captured echo.*Jump Route/ }).click()
  await expect(page.getByRole('dialog', { name: 'Search workspace', exact: true })).toBeHidden()
  await expect(page.getByRole('region', { name: 'Object inspector', exact: true })
    .getByRole('heading', { name: 'Captured echo', exact: true })).toBeVisible()
  await presentationMenu(page).click()
  await openForPlayers.click()
  await expect(info.getByRole('heading', { name: 'Captured echo', exact: true })).toBeVisible()
  await expect(map.getByRole('button', { name: 'Inspect Captured echo', exact: true })).toBeInViewport({ ratio: 0.5 })
  await expect(reticle).toBeVisible()
})

presentationTest('the second screen can consult published details and browse the public hierarchy', async ({ campaignWorkspacePage: page }, testInfo) => {
  presentationTest.setTimeout(90_000)
  const presentation = await openPresentation(page)
  await presentation.emulateMedia({ reducedMotion: 'reduce' })
  const map = presentation.getByRole('region', { name: 'Player-visible continuous map' })
  const camera = map.locator('svg[data-camera-transform]')
  const hierarchyButton = presentation.getByRole('button', { name: 'Hierarchy', exact: true })
  const panel = presentation.getByRole('complementary', { name: 'Player information' })
  const vesper = panel.getByRole('button', { name: /^Vesper Prime\b/ })
  await expect(map.getByRole('button', { name: 'Inspect Vesper Prime', exact: true })).toBeVisible({ timeout: 15_000 })
  const overview = await camera.getAttribute('data-camera-transform')
  await hierarchyButton.click()
  await expect(vesper).toBeVisible()
  await vesper.click()
  await expect(panel.getByRole('treeitem', { name: /Nix/ })).toHaveCount(0)
  await panel.getByRole('treeitem', { name: /^Iria,/ }).click()
  await expect(panel.getByRole('heading', { name: 'Iria', exact: true })).toBeVisible()
  await expect(panel.getByText('Iria can be seen from the shipping lanes.')).toBeVisible()
  await expect(panel).not.toContainText('Private Warden notes for the presentation test')
  await expect(camera).toHaveAttribute('data-camera-transform', overview!)
  await expect(presentation.getByRole('switch', { name: 'Free navigation' })).not.toBeChecked()
  await presentation.screenshot({ path: testInfo.outputPath('desktop-details.png') })
  await presentation.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(hierarchyButton).toBeFocused()

  await page.bringToFront()
  const wardenHierarchy = await openWorkspaceHierarchy(page)
  const zone = wardenHierarchy.getByRole('treeitem', { name: 'Vesper Prime', exact: true })
  await zone.click()
  await wardenHierarchy.getByRole('treeitem', { name: /Select Iria in Vesper Prime/ }).click()
  await presentationMenu(page).click()
  await page.getByRole('menuitem', { name: 'Frame on element', exact: true }).click()
  const marker = map.getByRole('button', { name: 'Inspect Iria', exact: true })
  // The SVG group also bounds the offset caption. Click the marker's painted hit area.
  const markerTarget = marker.locator('.player-continuous-object-hit-target')
  await expect(markerTarget).toBeInViewport()
  await markerTarget.click({ timeout: 5_000 })
  await expect(panel.getByRole('heading', { name: 'Iria', exact: true })).toBeVisible()
  await panel.getByRole('button', { name: 'Show hierarchy' }).click()
  const iria = panel.getByRole('treeitem', { name: /^Iria,/ })
  await expect(iria).toHaveAttribute('aria-selected', 'true')
  await iria.press('Enter')
  await expect(panel.getByRole('heading', { name: 'Iria', exact: true })).toBeVisible()
  await presentation.setViewportSize({ width: 390, height: 740 })
  await expect(panel.getByRole('button', { name: 'Close player information' })).toBeInViewport({ ratio: 1 })
  await expect(presentation.getByRole('button', { name: 'Play orbital animation' })).toBeVisible()
  await presentation.screenshot({ path: testInfo.outputPath('compact-details.png') })

  await page.bringToFront()
  const updatedText = 'Iria is now visible from the southern shipping lane.'
  await editMapObject(page)
  const objectInspector = page.getByRole('region', { name: 'Object inspector', exact: true })
  await objectInspector.getByLabel('Player text', { exact: true }).fill(updatedText)
  await saveMapObject(page)
  await expect(panel.getByText(updatedText, { exact: true })).toBeVisible()
  await objectInspector.getByRole('group', { name: 'Player visibility', exact: true })
    .getByRole('button', { name: 'Set visibility to Known type', exact: true }).click()
  await expect(panel.getByText('Known type', { exact: true })).toBeVisible()
  await expect(panel.getByText(updatedText, { exact: true })).toHaveCount(0)

  await zone.click()
  const chart = await openChartDetailsEditor(page)
  await selectDraftPublication(chart, 'Hidden')
  await chart.getByRole('button', { name: 'Apply details', exact: true }).click()
  await expect(panel).toBeHidden()
  await expect(presentation.getByText('Iria can be seen from the shipping lanes.')).toHaveCount(0)
  await hierarchyButton.click()
  await expect(vesper).toHaveCount(0)
  await expect(panel.getByRole('button', { name: /^Harrow\b/ })).toBeVisible()
  await expect(panel.getByRole('treeitem', { name: /^Survey vessel,/ })).toBeVisible()
  await panel.getByRole('treeitem', { name: /^Survey vessel,/ }).click()
  await expect(panel.getByText('Survey in progress')).toBeVisible()
  await expect(panel).not.toContainText('Private expedition log')
})

presentationTest('empty space clears consultation and the Warden can animate the view while playback runs', async ({ campaignWorkspacePage: page }) => {
  const presentation = await openPresentation(page)
  await presentation.emulateMedia({ reducedMotion: 'no-preference' })
  await presentation.setViewportSize({ width: 920, height: 760 })
  const camera = presentation.locator('svg[data-camera-transform]')
  await expect(camera).toBeVisible()
  const map = wardenMap(page)
  const hierarchy = await openWorkspaceHierarchy(page)
  await hierarchy.getByRole('treeitem', { name: 'Vesper Prime', exact: true }).click()
  const object = hierarchy.getByRole('treeitem', { name: /Select Iria in Vesper Prime/ })
  await object.click()
  await editMapObject(page)
  await clickEmptyMapSpace(page, map)
  const editor = page.getByRole('region', { name: 'Object inspector', exact: true })
  await expect(editor.getByLabel('Player text', { exact: true })).toBeVisible()
  await editor.getByRole('button', { name: /^Discard changes/ }).click()

  await clickEmptyMapSpace(page, map)
  await expect(object).not.toHaveAttribute('aria-selected', 'true')
  await workspaceZoomControls(page).getByRole('button', { name: 'Zoom in', exact: true }).click()

  await presentation.getByRole('button', { name: 'Play orbital animation', exact: true }).click()
  const playback = presentation.getByRole('button', { name: 'Pause orbital animation', exact: true })
  await expect(playback).toBeVisible()
  await page.bringToFront()
  const warden = await measureMapSurface(map, true)
  const player = await measureMapSurface(camera)
  const playbackControls = await presentation.getByRole('group', { name: 'Orbital animation' }).boundingBox()
  expect(playbackControls?.y).toBeGreaterThanOrEqual(player.rect.bottom - 1)
  const visible = largestUnobstructedClientRect(warden.rect, warden.obstructions)!
  expect(visible).toBeDefined()
  const wardenCamera = parseMapCameraTransform(await map.locator('.continuous-warden-system-overview').first().getAttribute('transform'))
  const width = (visible.right - visible.left) / warden.scale / wardenCamera.k
  const height = (visible.bottom - visible.top) / warden.scale / wardenCamera.k
  const centerX = (((visible.left + visible.right) / 2 - warden.x) / warden.scale - wardenCamera.x) / wardenCamera.k
  const centerY = (((visible.top + visible.bottom) / 2 - warden.y) / warden.scale - wardenCamera.y) / wardenCamera.k
  const expectedScale = Math.min(
    (player.rect.right - player.rect.left) / player.scale / width,
    (player.rect.bottom - player.rect.top) / player.scale / height,
  )
  // Observe the visible SVG transform through the entire cue, rather than assuming a duration.
  const frames = await camera.evaluateHandle(element => {
    const values = new Set([element.getAttribute('data-camera-transform')])
    const observer = new MutationObserver(() => values.add(element.getAttribute('data-camera-transform')))
    observer.observe(element, { attributeFilter: ['data-camera-transform'] })
    return { values, observer }
  })
  try {
    await presentationMenu(page).click()
    await expect(page.getByRole('menuitem', { name: 'Frame on element', exact: true })).toBeDisabled()
    await page.getByRole('menuitem', { name: 'Frame on view' }).click()
    await expect.poll(() => frames.evaluate(({ values }) => values.size)).toBeGreaterThan(2)
    await expect.poll(async () => {
      const current = parseMapCameraTransform(await camera.getAttribute('data-camera-transform'))
      const x = (((player.rect.left + player.rect.right) / 2 - player.x) / player.scale - current.x) / current.k
      const y = (((player.rect.top + player.rect.bottom) / 2 - player.y) / player.scale - current.y) / current.k
      const error = Math.max(Math.abs(x - centerX), Math.abs(y - centerY), Math.abs(current.k - expectedScale) * width)
      return error < 1 ? 'aligned' : { actual: { x, y, scale: current.k }, expected: { x: centerX, y: centerY, scale: expectedScale } }
    }).toBe('aligned')
    await expect(presentationMenu(page)).toBeFocused()
    await expect(playback).toBeVisible()
  } finally {
    await frames.evaluate(({ observer }) => observer.disconnect())
    await frames.dispose()
  }
})

test('a relaunched presentation starts with fresh controls and clears when the editor closes', async ({ page }) => {
  test.setTimeout(100_000)
  await createSingleSystemWorkspace(page)
  const first = await openPresentation(page)
  const navigation = first.getByRole('switch', { name: 'Free navigation' })
  await navigation.click()
  await expect(navigation).toBeChecked()
  await first.close()

  await expect(async () => {
    await presentationMenu(page).click()
    try {
      await expect(page.getByRole('menuitem', { name: 'Start presentation', exact: true })).toBeVisible({ timeout: 500 })
    } finally {
      await page.keyboard.press('Escape')
    }
  }).toPass({ timeout: 5_000 })

  const reopened = await openPresentation(page)
  await expect(reopened.getByRole('switch', { name: 'Free navigation' })).not.toBeChecked()
  const replacement = exportJumpCluster(createLocalWorkspace('New Jump Cluster', 'Other Zone'))
  await setJsonFile(await openJumpClusterRestorePicker(page), 'replacement.json', JSON.stringify(replacement))
  await resolveJumpClusterRestoreReview(jumpClusterRestoreReviewDialog(page), 'confirm')
  await expect(reopened.getByRole('status')).toContainText('Waiting for the Warden')
  await expect(reopened.getByRole('region', { name: 'Player-visible continuous map' })).toHaveCount(0)

  await presentationMenu(page).click()
  await page.getByRole('menuitem', { name: 'Start presentation', exact: true }).click()
  await expect(reopened.getByRole('button', { name: 'Inspect Other Zone', exact: true }).first()).toBeVisible()
  await page.close()
  await expect(reopened.getByRole('status')).toContainText('Waiting for the Warden')
  await expect(reopened.getByRole('region', { name: 'Player-visible continuous map' })).toHaveCount(0)
})
