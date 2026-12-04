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
  resolveJumpClusterRestoreReview,
  selectDraftPublication,
  setJsonFile,
  wardenMap,
  workspaceZoomControls,
} from './helpers'
import { workspaceWithRouteObjects } from './support/route-objects-fixture'

function campaignForPresentation() {
  const workspace = restoreJumpClusterBackup(campaignBaseline)
  const [vesper, harrow] = workspace.cluster.systems
  vesper!.publication = 'revealed'
  harrow!.publication = 'revealed'
  vesper!.objects[1]!.publication = 'revealed'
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
  return editor.getByRole('button', { name: 'Player presentation', exact: true })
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

test('the Warden opens a separate window with the published map', async ({ page }) => {
  test.setTimeout(60_000)
  await createSingleSystemWorkspace(page)

  const presentation = await openPresentation(page)
  await expect(presentation.getByRole('region', { name: 'Player-visible continuous map' })).toBeVisible()
  await expect(presentation.getByText('Vesper', { exact: true })).toBeVisible()
  await expect(presentation.getByRole('button', { name: 'Enter full screen' })).toBeVisible()
  await expect(presentation.getByRole('switch', { name: 'Free navigation' })).not.toBeChecked()
  await expect(presentation.getByRole('img', { name: 'Vesper', exact: true })).toHaveCount(1)
  await expect(presentation.getByRole('button', { name: 'Pan left' })).toHaveCount(0)
})

presentationTest('only explicit public cues frame the presentation and withdrawals keep its camera', async ({ campaignWorkspacePage: page }) => {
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
  await hierarchy.getByRole('treeitem', { name: /Select MO-01, Nix in Vesper Prime/ }).click()
  await presentationMenu(page).click()
  await expect(page.getByRole('menuitem', { name: 'Frame on element' })).toBeDisabled()
  await expect(page.getByRole('menuitem', { name: 'Frame on view' })).toBeEnabled()
  await page.keyboard.press('Escape')
  await expect(camera).toHaveAttribute('data-camera-transform', overview)

  await hierarchy.getByRole('treeitem', { name: /Select PL-01, Iria in Vesper Prime/ }).click()
  await presentationMenu(page).click()
  await page.getByRole('menuitem', { name: 'Frame on element' }).click()
  await expect(presentationMenu(page)).toBeFocused()
  await expect(map.getByRole('img', { name: 'Iria', exact: true })).toBeVisible()
  await expect(camera).not.toHaveAttribute('data-camera-transform', overview)
  await expect(map.getByRole('img', { name: 'Nix', exact: true })).toHaveCount(0)
  await expect(presentation.locator('body')).not.toContainText('Private Warden notes for the presentation test')

  await presentation.getByRole('switch', { name: 'Free navigation' }).click()
  await presentation.getByRole('button', { name: 'Pan left' }).click()
  const panned = (await camera.getAttribute('data-camera-transform'))!
  await page.bringToFront()
  await hierarchy.getByRole('treeitem', { name: /^Select Jump Level 1:/ }).click()
  await presentationMenu(page).click()
  await page.getByRole('menuitem', { name: 'Frame on element' }).click()
  await expect(presentationMenu(page)).toBeFocused()
  await expect(camera).not.toHaveAttribute('data-camera-transform', panned)
  await expect(map.locator('.cluster-route.is-selected')).toHaveCount(1)
  await expect(presentation.getByRole('switch', { name: 'Free navigation' })).toBeChecked()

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
  await presentationMenu(page).click()
  await page.getByRole('menuitem', { name: 'Frame on element' }).click()
  await expect(map.getByRole('img', { name: 'Captured echo', exact: true })).toBeInViewport({ ratio: 0.5 })
})

presentationTest('empty space clears consultation and the Warden can animate the view while playback runs', async ({ campaignWorkspacePage: page }) => {
  const presentation = await openPresentation(page)
  await presentation.emulateMedia({ reducedMotion: 'no-preference' })
  const camera = presentation.locator('svg[data-camera-transform]')
  await expect(camera).toBeVisible()
  const map = wardenMap(page)
  const hierarchy = await openWorkspaceHierarchy(page)
  await hierarchy.getByRole('treeitem', { name: 'Vesper Prime', exact: true }).click()
  const object = hierarchy.getByRole('treeitem', { name: /Select PL-01, Iria in Vesper Prime/ })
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
  // Observe the visible SVG transform through the entire cue, rather than assuming a duration.
  const frames = await camera.evaluateHandle(element => {
    const values = new Set([element.getAttribute('data-camera-transform')])
    const observer = new MutationObserver(() => values.add(element.getAttribute('data-camera-transform')))
    observer.observe(element, { attributeFilter: ['data-camera-transform'] })
    return { values, observer }
  })
  try {
    await page.bringToFront()
    await presentationMenu(page).click()
    await expect(page.getByRole('menuitem', { name: 'Frame on element' })).toBeDisabled()
    await page.getByRole('menuitem', { name: 'Frame on view' }).click()
    await expect.poll(() => frames.evaluate(({ values }) => values.size)).toBeGreaterThan(2)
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
  await expect(reopened.getByRole('img', { name: 'Other Zone', exact: true }).first()).toBeVisible()
  await page.close()
  await expect(reopened.getByRole('status')).toContainText('Waiting for the Warden')
  await expect(reopened.getByRole('region', { name: 'Player-visible continuous map' })).toHaveCount(0)
})
