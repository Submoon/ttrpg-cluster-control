import { createSystemObject, exportJumpCluster } from '../domain/workspace'
import { expect, test } from './fixtures'
import { centerWorkspaceSelection, deletionReviewDialog, openWorkspaceHierarchy, resolveDeletionReview, waitForWorkspaceSaved, wardenMap, wardenObjectMark, workspaceNavigation } from './helpers'
import { importCampaignWorkspace } from './scenarios/campaign-workspace'
import { workspaceWithRouteObjects } from './support/route-objects-fixture'

test('Delete and the map context menu review the whole object selection', async ({ page }) => {
  test.setTimeout(60_000)
  const { workspace, root } = workspaceWithRouteObjects()
  const zone = workspace.cluster.systems[0]!
  const station = { ...createSystemObject(zone, 'station'), name: 'Departure platform' }
  zone.objects = [station]
  await importCampaignWorkspace(page, exportJumpCluster(workspace), { width: 1440, height: 900 })

  const map = wardenMap(page)
  const vessel = map.locator(`[data-route-object-id="${root.id}"]`)
  await vessel.click()
  const hierarchy = await openWorkspaceHierarchy(page)
  await hierarchy.getByRole('button', { name: `Expand ${zone.name}`, exact: true }).click()
  const row = hierarchy.getByRole('treeitem', { name: /Departure platform/ })
  await row.click({ modifiers: ['Shift'] })
  await expect(row).toHaveAttribute('aria-selected', 'true')
  await expect(vessel).toHaveAttribute('aria-pressed', 'true')

  const review = deletionReviewDialog(page)
  await map.focus()
  await page.keyboard.press('Delete')
  await expect(review).toContainText('Departure platform')
  await expect(review).toContainText('Survey vessel')
  await expect(review).toContainText('Captured echo')
  await resolveDeletionReview(review, 'cancel')

  await vessel.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Delete selection', exact: true }).click()
  await expect(review).toContainText('Departure platform')
  await resolveDeletionReview(review, 'confirm')
  await expect(vessel).toHaveCount(0)
  await expect(row).toHaveCount(0)
  await waitForWorkspaceSaved(page)
  await page.getByRole('button', { name: /^Undo: Delete 2 selected objects/ }).click()
  await expect(vessel).toBeVisible()
  await map.getByRole('button', { name: `Select ${zone.name}`, exact: true }).click()
  await centerWorkspaceSelection(page)
  await expect(wardenObjectMark(page, zone.id, station.id)).toBeVisible()
})

test('annotation selections support Delete and Delete selection as one undoable change', async ({ page }) => {
  test.setTimeout(60_000)
  const { workspace } = workspaceWithRouteObjects()
  workspace.cluster.annotations = [
    { id: 'group-mark-1', label: 'Outer boundary', playerShared: false, color: '#b45309',
      geometry: { kind: 'rectangle', corners: [{ x: 195, y: 145 }, { x: 235, y: 180 }] } },
    { id: 'group-mark-2', label: 'Inner boundary', playerShared: false, color: '#b45309',
      geometry: { kind: 'rectangle', corners: [{ x: 320, y: 145 }, { x: 360, y: 180 }] } },
  ]
  await importCampaignWorkspace(page, exportJumpCluster(workspace), { width: 1440, height: 900 })
  await workspaceNavigation(page).getByRole('button', { name: 'Annotate map' }).click()

  const map = wardenMap(page)
  const marks = map.locator('.annotation-interactive-mark')
  const first = map.locator('[data-annotation-id="group-mark-1"] rect.annotation-hit')
  const second = map.locator('[data-annotation-id="group-mark-2"] rect.annotation-hit')
  async function selectGroup(): Promise<void> {
    await first.click()
    await second.click({ modifiers: ['Shift'] })
  }

  await selectGroup()
  await map.focus()
  await page.keyboard.press('Delete')
  await expect(marks).toHaveCount(0)
  await waitForWorkspaceSaved(page)
  await page.getByRole('button', { name: /^Undo: Delete 2 annotations/ }).click()
  await expect(marks).toHaveCount(2)

  await selectGroup()
  await second.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Delete selection', exact: true }).click()
  await expect(marks).toHaveCount(0)
})
