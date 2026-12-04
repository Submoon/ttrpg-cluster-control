import { readFile } from 'node:fs/promises'
import { exportJumpCluster } from '../domain/workspace'
import { expect, test } from './fixtures'
import { createSingleSystemWorkspace, openMapFilesSection, openPlayerPreview, openWorkspaceHierarchy, waitForWorkspaceSaved, wardenMap } from './helpers'
import { importCampaignWorkspace } from './scenarios/campaign-workspace'
import { workspaceWithRouteObjects } from './support/route-objects-fixture'

test('a Warden prepares a Zone encounter and consults a session-only journal', async ({ page }) => {
  test.setTimeout(60_000)
  await createSingleSystemWorkspace(page, { viewport: { width: 1440, height: 900 } })
  await page.getByRole('button', { name: 'Inspect', exact: true }).click()
  const encounterAction = page.getByRole('button', { name: 'Encounter table', exact: true })
  expect(await encounterAction.evaluate(button => button.nextElementSibling?.getAttribute('aria-label'))).toBe('Edit Jump Cluster details')
  await encounterAction.click()
  const table = page.getByRole('dialog', { name: 'Encounter table', exact: true })
  const tableJournal = page.getByRole('dialog', { name: 'Table journal', exact: true })
  const showTableJournal = table.getByRole('button', { name: 'Show table journal', exact: true })
  const backToTable = tableJournal.getByRole('button', { name: 'Back to table', exact: true })

  await table.getByRole('button', { name: 'Create table', exact: true }).click()
  await table.getByRole('textbox', { name: /^Table name/ }).fill('Arrival')
  await table.getByRole('button', { name: 'Add entry', exact: true }).click()
  const entryTitle = table.getByRole('textbox', { name: /^Entry 1 title\*?$/ })
  await entryTitle.fill('Quiet arrival')
  await table.getByRole('textbox', { name: 'Entry 1 notes', exact: true }).fill('The beacon is silent.')
  await table.getByRole('button', { name: 'Save table', exact: true }).click()
  await table.getByRole('button', { name: 'Draw at random', exact: true }).click()
  const latest = table.getByRole('region', { name: 'Latest result' })
  await expect(latest).toContainText('The beacon is silent.')
  await expect(tableJournal).toBeHidden()
  await table.getByRole('button', { name: 'Choose Quiet arrival', exact: true }).click()
  await showTableJournal.click()
  await expect(tableJournal.getByRole('listitem')).toHaveCount(2)
  await expect(tableJournal.getByText('Vesper · Arrival', { exact: true })).toBeVisible()
  await expect(tableJournal.getByRole('button', { name: 'Draw at random', exact: true })).toHaveCount(0)
  await expect(tableJournal.getByRole('combobox')).toHaveCount(0)
  await backToTable.click()
  await expect(showTableJournal).toBeFocused()
  await table.getByRole('button', { name: 'Edit table', exact: true }).click()
  await expect(entryTitle).toBeHidden()
  await table.getByRole('button', { name: 'Entry 1: Quiet arrival', exact: true }).click()
  await entryTitle.fill('Quiet departure')
  const firstRange = table.getByRole('group', { name: 'Entry 1', exact: true })
  await firstRange.getByRole('textbox', { name: /^To/ }).fill('49')
  await table.getByRole('button', { name: 'Add entry', exact: true }).click()
  await table.getByRole('textbox', { name: /^Entry 2 title/ }).fill('Beacon sweep')
  const secondRange = table.getByRole('group', { name: 'Entry 2', exact: true })
  await secondRange.getByRole('textbox', { name: /^From/ }).fill('49')
  await secondRange.getByRole('textbox', { name: /^To/ }).fill('98')
  await table.getByRole('button', { name: 'Save table', exact: true }).click()
  await expect(table.getByRole('alert')).toContainText('overlaps another entry at 49')
  await secondRange.getByRole('textbox', { name: /^From/ }).fill('50')
  await table.getByRole('button', { name: 'Save table', exact: true }).click()
  await showTableJournal.click()
  await expect(tableJournal).toContainText('Quiet arrival')
  await expect(tableJournal).not.toContainText('Quiet departure')
  await backToTable.click()
  await page.evaluate(() => { Math.random = () => 0.99 })
  await table.getByRole('button', { name: 'Draw at random', exact: true }).click()
  await expect(latest).toContainText('Rolled 99')
  await expect(latest).toContainText('No encounter')
  // Sample the outgoing dialog on rendered frames so a short flash fails the test.
  await table.evaluate(dialog => {
    const root = document.documentElement
    root.dataset.encounterJournalFlash = 'absent'
    function sampleFrame(): void {
      if (!dialog.isConnected) return
      const sessionResults = dialog.querySelector('[aria-label="Session results"]')
      if (sessionResults?.getClientRects().length) root.dataset.encounterJournalFlash = 'visible'
      requestAnimationFrame(sampleFrame)
    }
    requestAnimationFrame(sampleFrame)
  })
  await table.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(table).toBeHidden()
  await expect(page.locator('html')).toHaveAttribute('data-encounter-journal-flash', 'absent')
  await expect(encounterAction).toBeFocused()

  const encounterJournalAction = page.getByRole('button', { name: 'Encounter journal', exact: true })
  const historyAction = page.getByRole('button', { name: 'History', exact: true })
  const buttonFrame = (button: HTMLElement) => {
    const { width, height, borderWidth, borderRadius } = getComputedStyle(button)
    return { width, height, borderWidth, borderRadius }
  }
  expect(await encounterJournalAction.evaluate(buttonFrame)).toEqual(await historyAction.evaluate(buttonFrame))
  await encounterJournalAction.click()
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
  await expect(table).toContainText('50–98')
  await showTableJournal.click()
  await expect(tableJournal).toContainText('No encounters recorded in this session.')
})

test('a restored route object can keep named tables and journals for different contexts', async ({ page }) => {
  test.setTimeout(60_000)
  const { workspace, route, branch, root } = workspaceWithRouteObjects()
  workspace.cluster.systems[0]!.publication = 'revealed'
  const routeEntries = Array.from({ length: 40 }, (_, index) => ({
    title: index === 0 ? 'Patrol at the far end' : `Signal ${index}`,
    notes: 'Private route preparation.',
    rangeStart: index,
    rangeEnd: index,
  }))
  workspace.cluster.routes = [{
    ...route,
    playerShared: true,
    encounterTables: [{ id: 'patrol', name: 'Patrol route', entries: routeEntries }],
  }]
  branch.objects = [{ ...root, publication: 'revealed', encounterTable: [{ title: 'Inspect the hold', notes: 'Private boarding instructions.' }] }, ...branch.objects.slice(1)]
  await importCampaignWorkspace(page, exportJumpCluster(workspace), { width: 1440, height: 900 })

  const hierarchy = await openWorkspaceHierarchy(page)
  const routeItem = hierarchy.getByRole('treeitem', { name: /^Select Jump Level 3:/ })
  await routeItem.click()
  const openTable = page.getByRole('button', { name: 'Encounter table', exact: true })
  await openTable.click()
  const table = page.getByRole('dialog', { name: 'Encounter table', exact: true })
  await table.getByRole('button', { name: 'Edit table', exact: true }).click()
  await expect(table.getByRole('button', { name: /^Entry \d+: / })).toHaveCount(40)
  await expect(table.getByRole('textbox', { name: /Entry .* notes/ })).toHaveCount(0)
  await table.getByRole('button', { name: 'Cancel', exact: true }).click()
  const choosePatrol = table.getByRole('button', { name: 'Choose Patrol at the far end', exact: true })
  for (let result = 0; result < 14; result++) await choosePatrol.click()
  const lastEntry = table.getByRole('button', { name: 'Choose Signal 39', exact: true })
  await lastEntry.scrollIntoViewIfNeeded()
  await table.getByRole('button', { name: 'Show table journal', exact: true }).click()
  const routeJournal = page.getByRole('dialog', { name: 'Table journal', exact: true })
  const journalRows = routeJournal.getByRole('listitem')
  await expect(journalRows).toHaveCount(14)
  await expect(journalRows.first()).toBeInViewport()
  await journalRows.last().scrollIntoViewIfNeeded()
  await expect(journalRows.last()).toBeInViewport()
  await routeJournal.getByRole('button', { name: 'Back to table', exact: true }).click()
  await expect(lastEntry).toBeInViewport()
  await table.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(openTable).toBeFocused()

  await routeItem.getByRole('button', { name: 'Expand Jump Level 3', exact: true }).click()
  await hierarchy.getByRole('treeitem', { name: /Select .*Survey vessel/ }).click()
  await openTable.click()
  const latest = table.getByRole('region', { name: 'Latest result' })
  await expect(latest).not.toContainText('Patrol at the far end')
  await expect(table.getByText('Private boarding instructions.', { exact: true })).toBeHidden()
  await table.getByText('Inspect the hold', { exact: true }).click()
  await expect(table.getByText('Private boarding instructions.', { exact: true })).toBeVisible()
  await table.getByRole('button', { name: 'Choose Inspect the hold', exact: true }).click()
  await expect(latest).toContainText('Inspect the hold')
  await table.getByRole('button', { name: 'New table', exact: true }).click()
  await table.getByRole('textbox', { name: /^Table name/ }).fill('Emergency')
  await table.getByRole('button', { name: 'Add entry', exact: true }).click()
  await table.getByRole('textbox', { name: /^Entry 1 title/ }).fill('Seal the airlock')
  await table.getByRole('button', { name: 'Save table', exact: true }).click()
  await expect(latest).not.toContainText('Inspect the hold')
  await table.getByRole('button', { name: 'Choose Seal the airlock', exact: true }).click()
  await expect(latest).toContainText('Seal the airlock')
  await table.getByRole('combobox').click()
  await page.getByRole('option', { name: 'Encounters', exact: true }).click()
  await expect(latest).toContainText('Inspect the hold')
  await expect(latest).not.toContainText('Seal the airlock')
  await table.getByRole('button', { name: 'Close', exact: true }).click()

  const preview = await openPlayerPreview(page)
  await expect(preview).not.toContainText(/Patrol at the far end|Inspect the hold|Private boarding instructions/)
  await preview.getByRole('button', { name: 'Close player preview', exact: true }).click()
  const sharing = await openMapFilesSection(page, 'Share with players')
  const download = page.waitForEvent('download')
  await sharing.getByRole('menuitem', { name: 'Export player JSON', exact: true }).click()
  const json = await readFile(await (await download).path(), 'utf8')
  expect(json).toContain('Survey vessel')
  expect(json).not.toMatch(/encounterTable|Patrol at the far end|Inspect the hold|Private boarding instructions|Seal the airlock/)
})
