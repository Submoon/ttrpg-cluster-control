import { expect, test } from './fixtures'
import { createSystemObject, exportJumpCluster } from '../domain/workspace'
import { fromNormalizedMapPoint } from '../domain/workspace-map-coordinates'
import { importCampaignWorkspace } from './scenarios/campaign-workspace'
import { workspaceWithRouteObjects } from './support/route-objects-fixture'
import {
  centerWorkspaceSelection, clickWardenSystemPoint, createSingleSystemWorkspaceWithPrimaryStar,
  openWorkspaceHierarchy, waitForWorkspaceSaved, waitForWorkspaceStartup, wardenMap, wardenObjectLocalPosition, wardenObjectMark,
} from './helpers'

test('clipboard copies survive reload, preserve native text editing, and undo in one action', async ({ context, page }, testInfo) => {
  test.setTimeout(60_000)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const { systemId, systemName, primaryObjectId } = await createSingleSystemWorkspaceWithPrimaryStar(page, { viewport: { width: 1440, height: 900 } })
  await waitForWorkspaceSaved(page)

  const map = wardenMap(page)
  const original = wardenObjectMark(page, systemId, primaryObjectId)
  const objects = map.locator(`.continuous-warden-object[data-system-id="${systemId}"]`)
  const menu = page.getByRole('menu', { name: 'Map item actions', exact: true })
  const review = page.getByRole('dialog', { name: 'Review paste' })
  const undo = page.getByRole('button', { name: /^Undo: Paste / })

  await original.click({ button: 'right' })
  await menu.getByRole('menuitem', { name: 'Copy', exact: true }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('TTRPG Cluster Control map copy')

  await page.reload()
  await waitForWorkspaceStartup(page)
  await map.getByRole('button', { name: `Select ${systemName}`, exact: true }).click()
  await centerWorkspaceSelection(page)
  const clicked = await clickWardenSystemPoint(page, systemId, { x: 0.6, y: 0.6 })
  await map.focus()
  await page.keyboard.press('ControlOrMeta+v')
  await expect(review.getByRole('region', { name: 'Location key replacements' })).toBeVisible()
  await expect(objects).toHaveCount(1)
  await review.screenshot({ path: testInfo.outputPath('paste-review.png') })
  await page.setViewportSize({ width: 720, height: 900 })
  await expect(review.getByRole('button', { name: 'Paste copy' })).toBeVisible()
  await review.screenshot({ path: testInfo.outputPath('paste-review-compact.png') })
  await page.setViewportSize({ width: 1440, height: 900 })
  await review.getByRole('button', { name: 'Paste copy' }).click()
  await expect(undo).toBeEnabled()
  // The compact layout can collapse Zone detail at the current zoom.
  await map.getByRole('button', { name: `Select ${systemName}`, exact: true }).click()
  await centerWorkspaceSelection(page)
  await expect(objects).toHaveCount(2)
  const pasted = objects.and(map.locator(`.continuous-warden-object:not([data-object-id="${primaryObjectId}"])`))
  const target = fromNormalizedMapPoint(clicked)
  await expect.poll(async () => {
    const position = await wardenObjectLocalPosition(pasted)
    return Math.hypot(position.x - target.x, position.y - target.y)
  }).toBeLessThan(0.1)
  await map.screenshot({ path: testInfo.outputPath('pasted-objects.png') })
  await waitForWorkspaceSaved(page)
  await undo.click()
  await expect(objects).toHaveCount(1)

  await page.evaluate(() => navigator.clipboard.writeText('ordinary text'))
  await original.focus()
  await page.keyboard.press('ControlOrMeta+c')
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('TTRPG Cluster Control map copy')
  await original.click({ button: 'right' })
  await menu.getByRole('menuitem', { name: 'Paste', exact: true }).click()
  await expect(review).toBeVisible()
  await review.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(objects).toHaveCount(1)

  await original.click({ button: 'right' })
  await menu.getByRole('menuitem', { name: 'Edit', exact: true }).click()
  const name = page.locator('#workspace-inspector-panel').getByRole('textbox', { name: 'Name', exact: true })
  await expect(name).toBeEditable()
  await name.fill('Native clipboard')
  await name.selectText()
  await page.keyboard.press('ControlOrMeta+c')
  await name.fill('')
  await page.keyboard.press('ControlOrMeta+v')
  await expect(name).toHaveValue('Native clipboard')
  await expect(review).toHaveCount(0)
})

test('a clipboard selection can span a Zone and a Jump Route', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const { workspace, root } = workspaceWithRouteObjects()
  const zone = workspace.cluster.systems[0]!
  const station = { ...createSystemObject(zone, 'station'), name: 'Departure platform' }
  zone.objects = [station]
  await importCampaignWorkspace(page, exportJumpCluster(workspace), { width: 1440, height: 900 })

  const map = wardenMap(page)
  const routeObject = map.locator(`[data-route-object-id="${root.id}"]`)
  await routeObject.click()
  const hierarchy = await openWorkspaceHierarchy(page)
  await hierarchy.getByRole('button', { name: `Expand ${zone.name}`, exact: true }).click()
  const row = hierarchy.getByRole('treeitem', { name: /Departure platform/ })
  await row.click({ modifiers: ['Shift'] })
  await expect(row).toHaveAttribute('aria-selected', 'true')
  await expect(routeObject).toHaveAttribute('aria-pressed', 'true')

  await map.focus()
  await page.keyboard.press('ControlOrMeta+c')
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain(station.name)
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain(root.name)
})
