import { readFile } from 'node:fs/promises'
import { exportJumpCluster } from '../domain/workspace'
import { expect, test } from './fixtures'
import { createSingleSystemWorkspace, openMapFilesSection, openPlayerPreview, openWorkspaceHierarchy, waitForWorkspaceSaved, wardenMap } from './helpers'
import { importCampaignWorkspace } from './scenarios/campaign-workspace'
import { workspaceWithRouteObjects } from './support/route-objects-fixture'

test('a Warden prepares a Zone encounter and consults a session-only journal', async ({ page }) => {
  await createSingleSystemWorkspace(page, { viewport: { width: 1440, height: 900 } })
  await page.getByRole('button', { name: 'Inspect', exact: true }).click()
  await page.getByRole('button', { name: 'Encounter table', exact: true }).click()
  const table = page.getByRole('dialog', { name: 'Encounter table', exact: true })

  await table.getByRole('button', { name: 'Create table', exact: true }).click()
  await table.getByRole('button', { name: 'Add entry', exact: true }).click()
  await table.getByRole('textbox', { name: 'Entry 1 title', exact: true }).fill('Quiet arrival')
  await table.getByRole('textbox', { name: 'Entry 1 notes', exact: true }).fill('The beacon is silent.')
  await table.getByRole('button', { name: 'Save table', exact: true }).click()
  await table.getByRole('button', { name: 'Draw at random', exact: true }).click()
  const tableJournal = table.getByRole('region', { name: 'Table journal' })
  await expect(tableJournal).toContainText('The beacon is silent.')
  await table.getByRole('button', { name: 'Choose Quiet arrival', exact: true }).click()
  await expect(tableJournal.getByRole('listitem')).toHaveCount(2)
  await table.getByRole('button', { name: 'Edit table', exact: true }).click()
  await table.getByRole('textbox', { name: 'Entry 1 title', exact: true }).fill('Quiet departure')
  await table.getByRole('button', { name: 'Save table', exact: true }).click()
  await expect(tableJournal).toContainText('Quiet arrival')
  await expect(tableJournal).not.toContainText('Quiet departure')
  await table.getByRole('button', { name: 'Close', exact: true }).click()

  await page.getByRole('button', { name: 'Encounter journal', exact: true }).click()
  const journal = page.getByRole('dialog', { name: 'Encounter journal', exact: true })
  await expect(journal).toContainText('Quiet arrival')
  await expect(journal).toContainText('Random draw')
  await expect(journal).toContainText('Manual choice')
  await journal.getByRole('button', { name: 'Close', exact: true }).click()
  await waitForWorkspaceSaved(page)
  await page.reload()
  await expect(wardenMap(page)).toBeVisible()
  await page.getByRole('button', { name: 'Encounter journal', exact: true }).click()
  await expect(journal).toContainText('No encounters recorded in this session.')
  await journal.getByRole('button', { name: 'Close', exact: true }).click()
  const map = wardenMap(page)
  await map.locator('.continuous-warden-name-target').and(map.getByRole('button', { name: 'Select Vesper', exact: true })).click()
  const openTable = page.getByRole('button', { name: 'Encounter table', exact: true })
  if (!(await openTable.isVisible())) await page.getByRole('button', { name: 'Inspect', exact: true }).click()
  await openTable.click()
  await expect(table.getByRole('button', { name: 'Choose Quiet departure', exact: true })).toBeVisible()
  await expect(table.getByRole('region', { name: 'Table journal' })).toContainText('No encounters recorded in this session.')
})

test('a restored Jump Route and its object have distinct encounter tables', async ({ page }) => {
  const { workspace, route, branch, root } = workspaceWithRouteObjects()
  workspace.cluster.systems[0]!.publication = 'revealed'
  workspace.cluster.routes = [{ ...route, playerShared: true, encounterTable: [{ title: 'Patrol at the far end', notes: '' }] }]
  branch.objects = [{ ...root, publication: 'revealed', encounterTable: [{ title: 'Inspect the hold', notes: 'Private boarding instructions.' }] }, ...branch.objects.slice(1)]
  await importCampaignWorkspace(page, exportJumpCluster(workspace), { width: 1440, height: 900 })

  const hierarchy = await openWorkspaceHierarchy(page)
  const routeItem = hierarchy.getByRole('treeitem', { name: /^Select Jump Level 3:/ })
  await routeItem.click()
  const openTable = page.getByRole('button', { name: 'Encounter table', exact: true })
  await openTable.click()
  const table = page.getByRole('dialog', { name: 'Encounter table', exact: true })
  await table.getByRole('button', { name: 'Choose Patrol at the far end', exact: true }).click()
  await table.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(openTable).toBeFocused()

  await routeItem.getByRole('button', { name: 'Expand Jump Level 3', exact: true }).click()
  await hierarchy.getByRole('treeitem', { name: /Select .*Survey vessel/ }).click()
  await openTable.click()
  await expect(table.getByRole('region', { name: 'Table journal' })).toContainText('No encounters recorded in this session.')
  await table.getByRole('button', { name: 'Choose Inspect the hold', exact: true }).click()
  await expect(table.getByRole('region', { name: 'Table journal' })).toContainText('Inspect the hold')
  await table.getByRole('button', { name: 'Close', exact: true }).click()

  const preview = await openPlayerPreview(page)
  await expect(preview).not.toContainText(/Patrol at the far end|Inspect the hold|Private boarding instructions/)
  await preview.getByRole('button', { name: 'Close player preview', exact: true }).click()
  const sharing = await openMapFilesSection(page, 'Share with players')
  const download = page.waitForEvent('download')
  await sharing.getByRole('menuitem', { name: 'Export player JSON', exact: true }).click()
  const json = await readFile(await (await download).path(), 'utf8')
  expect(json).toContain('Survey vessel')
  expect(json).not.toMatch(/encounterTable|Patrol at the far end|Inspect the hold|Private boarding instructions/)
})
