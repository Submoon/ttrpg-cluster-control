import { createLocalWorkspace, exportJumpCluster, restoreJumpClusterBackup } from '../domain/workspace'
import { expect, preparedCampaignTest, test, type Page } from './fixtures'
import campaignBaseline from './fixtures/workspace-data-campaign-baseline.json' with { type: 'json' }
import {
  createSingleSystemWorkspace,
  jumpClusterRestoreReviewDialog,
  openChartDetailsEditor,
  openJumpClusterRestorePicker,
  openWorkspaceHierarchy,
  resolveJumpClusterRestoreReview,
  selectDraftPublication,
  setJsonFile,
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

test('the Warden opens a separate window with the published map', async ({ page }) => {
  test.setTimeout(60_000)
  await createSingleSystemWorkspace(page)

  const presentation = await openPresentation(page)
  await expect(presentation.getByRole('region', { name: 'Player-visible continuous map' })).toBeVisible()
  await expect(presentation.getByText('Vesper', { exact: true })).toBeVisible()
  await expect(presentation.getByRole('button', { name: 'Enter full screen' })).toBeVisible()
  await expect(presentation.getByRole('button', { name: 'Pan left' })).toHaveCount(0)
})

presentationTest('only explicit public cues frame the presentation and withdrawals keep its camera', async ({ campaignWorkspacePage: page }) => {
  const presentation = await openPresentation(page)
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
  await expect(page.getByRole('menuitem', { name: 'Frame for players' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(camera).toHaveAttribute('data-camera-transform', overview)

  await hierarchy.getByRole('treeitem', { name: /Select PL-01, Iria in Vesper Prime/ }).click()
  await presentationMenu(page).click()
  await page.getByRole('menuitem', { name: 'Frame for players' }).click()
  await expect(presentationMenu(page)).toBeFocused()
  await expect(map.getByRole('img', { name: 'Iria', exact: true })).toBeVisible()
  await expect(camera).not.toHaveAttribute('data-camera-transform', overview)
  await expect(map.getByRole('img', { name: 'Nix', exact: true })).toHaveCount(0)
  await expect(presentation.locator('body')).not.toContainText('Private Warden notes for the presentation test')

  await presentation.getByRole('button', { name: 'Free navigation' }).click()
  await presentation.getByRole('button', { name: 'Pan left' }).click()
  const panned = (await camera.getAttribute('data-camera-transform'))!
  await page.bringToFront()
  await hierarchy.getByRole('treeitem', { name: /^Select Jump Level 1:/ }).click()
  await presentationMenu(page).click()
  await page.getByRole('menuitem', { name: 'Highlight route for players' }).click()
  await expect(presentationMenu(page)).toBeFocused()
  await expect(camera).not.toHaveAttribute('data-camera-transform', panned)
  await expect(map.locator('.cluster-route.is-selected')).toHaveCount(1)
  await expect(presentation.getByRole('button', { name: 'Free navigation' })).toHaveAttribute('aria-pressed', 'true')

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
  await page.getByRole('menuitem', { name: 'Frame for players' }).click()
  await expect(map.getByRole('img', { name: 'Captured echo', exact: true })).toBeInViewport({ ratio: 0.5 })
})

test('a relaunched presentation starts with fresh controls and clears when the editor closes', async ({ page }) => {
  test.setTimeout(100_000)
  await createSingleSystemWorkspace(page)
  const first = await openPresentation(page)
  const navigation = first.getByRole('button', { name: 'Free navigation' })
  await navigation.click()
  await expect(navigation).toHaveAttribute('aria-pressed', 'true')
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
  await expect(reopened.getByRole('button', { name: 'Free navigation' })).toHaveAttribute('aria-pressed', 'false')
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
