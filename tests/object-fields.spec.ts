import { expect, test } from './fixtures'
import { createLocalWorkspace, createSystemObject, exportJumpCluster } from '../domain/workspace'
import {
  addCustomFieldThroughDialog,
  downloadJson,
  editFieldDefinition,
  editMapObject,
  openFieldDefinitionDialog,
  openWorkspaceHierarchy,
  saveMapObject,
  selectInspectorOption,
  waitForWorkspaceSaved,
} from './helpers'
import { importCampaignWorkspace } from './scenarios/campaign-workspace'

test('removing an assigned Field choice clears the reviewed value', async ({ page }) => {
  await importCampaignWorkspace(page)
  const hierarchy = await openWorkspaceHierarchy(page)
  await hierarchy.getByRole('treeitem', { name: 'Vesper Prime', exact: true }).click()
  const planet = hierarchy.getByRole('treeitem', { name: /Select Iria in Vesper Prime/ })
  await planet.click()
  await addCustomFieldThroughDialog(page, 'Survey status', 'single-select', 'Pending\nDone')

  await editMapObject(page)
  await page.getByRole('button', { name: 'Properties', exact: true }).click()
  const status = page.getByLabel('Survey status', { exact: true })
  await selectInspectorOption(status, 'Done')
  await saveMapObject(page)
  await waitForWorkspaceSaved(page)
  const fact = page.getByRole('region', { name: 'Object properties' }).locator('div').filter({ has: page.getByText('Survey status', { exact: true }) }).locator('dd')
  await expect(fact).toContainText('Done')

  const definitions = await openFieldDefinitionDialog(page)
  await definitions.getByRole('button', { name: /Survey status/ }).click()
  await expect(definitions.getByRole('button', { name: 'Back to definitions' })).toHaveCount(0)
  await editFieldDefinition(definitions)
  const applicability = definitions.getByRole('group', { name: 'Field applicability', exact: true })
  await applicability.getByRole('checkbox', { name: /all catalogue objects/i }).uncheck()
  await applicability.getByRole('checkbox', { name: /subtype planet/i }).check()
  await definitions.getByLabel('Survey status choices', { exact: true }).fill('Pending')
  await definitions.getByRole('tab', { name: 'Display', exact: true }).click()
  await expect(definitions.getByRole('slider', { name: 'Minimum zoom for map details' })).toBeVisible()
  await definitions.getByRole('tab', { name: /^Fields/ }).click()
  await expect(definitions.getByLabel('Survey status choices', { exact: true })).toHaveValue('Pending')
  const apply = definitions.getByRole('button', { name: 'Apply field changes', exact: true })
  await apply.click()
  const review = definitions.getByRole('region', { name: 'Field change review', exact: true })
  await expect(review).toContainText('Iria / Vesper Prime')
  await expect(review).toContainText('Done')
  await expect(review).toContainText('Clear this value')
  await apply.click()
  await definitions.getByRole('button', { name: 'Close settings' }).click()
  await waitForWorkspaceSaved(page)
  await expect(fact).toContainText('Not recorded')
})

test('a Jump Point can target the intended Station when two Stations share a name', async ({ page }) => {
  const workspace = createLocalWorkspace('Reach', 'Vesper')
  const zone = workspace.cluster.systems[0]!
  const first = {
    ...createSystemObject(zone, 'station'), name: 'Relay', placement: { kind: 'system' as const, x: 0.25, y: 0.5 },
  }
  const second = {
    ...createSystemObject(zone, 'station'), name: 'Relay', placement: { kind: 'system' as const, x: 0.75, y: 0.5 },
  }
  const point = { ...createSystemObject(zone, 'jump-point'), name: 'Gate' }
  zone.objects = [first, second, point]
  await importCampaignWorkspace(page, exportJumpCluster(workspace))

  const hierarchy = await openWorkspaceHierarchy(page)
  await hierarchy.getByRole('button', { name: 'Expand Vesper', exact: true }).click()
  await hierarchy.getByRole('treeitem', { name: 'Select Gate in Vesper', exact: true }).click()
  await editMapObject(page)
  await page.getByRole('button', { name: 'Location', exact: true }).click()
  const association = page.getByLabel('Physical Station association', { exact: true })
  await selectInspectorOption(association, { label: /Relay.*X 75\s*%/ })
  await saveMapObject(page)
  await waitForWorkspaceSaved(page)

  await expect(page.getByRole('button', { name: 'Edit map object', exact: true })).toBeFocused()
  await expect(page.getByText(/Relay.*X 75\s*%/)).toBeVisible()
  const saved = await downloadJson(page, 'Export Jump Cluster JSON')
  const savedPoint = saved.cluster?.systems[0]?.objects.find(object => object.id === point.id)
  expect(savedPoint).toMatchObject({ jumpStationId: second.id })
})
