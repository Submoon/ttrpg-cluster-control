import { expect, test } from './fixtures'
import { waitForWorkspaceSaved, waitForWorkspaceStartup, wardenMap, workspaceNavigation } from './helpers'

async function expectOpenedWorkspace(
  page: import('@playwright/test').Page,
  clusterName: string,
  systemName: string,
): Promise<void> {
  const map = wardenMap(page)
  await expect(map).toHaveCount(1)
  await expect(map).toBeVisible()
  await expect(map).toHaveAccessibleName(`${clusterName} continuous map`)
  const system = map.getByRole('button', { name: `Select ${systemName}`, exact: true })
  await expect(system).toHaveAccessibleName(`Select ${systemName}`)
  await expect(system).toBeVisible()
  const hierarchy = page.getByRole('complementary', { name: 'Jump Cluster contents', exact: true })
  await expect(hierarchy.getByText('0 records', { exact: true })).toBeVisible()
}
test('the product root creates and resumes a saved local workspace @preview-smoke', async ({ page }) => {
  await page.goto('/')
  await waitForWorkspaceStartup(page)
  await expect(page.getByRole('heading', { name: 'Give the unknown a name.' })).toBeVisible()
  await expect(page.getByRole('banner').getByRole('link', { name: 'Privacy policy' })).toBeVisible()
  await page.getByLabel('Jump Cluster').fill('Halcyon Spur')
  await page.getByLabel('First Zone').fill('Lark')
  await page.getByRole('button', { name: 'Create local workspace' }).click()

  await expectOpenedWorkspace(page, 'Halcyon Spur', 'Lark')
  await waitForWorkspaceSaved(page)

  const dock = workspaceNavigation(page)
  await dock.getByRole('button', { name: 'Annotate map' }).click()
  await dock.getByRole('button', { name: 'Draw rectangle', exact: true }).click()
  const map = wardenMap(page)
  const bounds = await map.boundingBox()
  if (!bounds) throw new Error('The Warden map has no visible bounds.')
  const first = { id: 1, x: bounds.x + bounds.width * 0.35, y: bounds.y + bounds.height * 0.3 }
  const second = { id: 2, x: bounds.x + bounds.width * 0.65, y: bounds.y + bounds.height * 0.6 }
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 })
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Array<typeof first>) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const instructions = dock.getByRole('status')

  await touch('touchStart', [{ ...first, x: first.x - 45 }])
  await touch('touchMove', [first])
  await touch('touchEnd', [])
  await expect(instructions).toHaveText('Place the first corner.')
  await touch('touchStart', [first])
  await touch('touchEnd', [])
  await expect(instructions).toHaveText(/Jump Cluster.*Halcyon Spur/)

  const scene = map.locator('.cluster-map-content')
  const beforePinch = await scene.getAttribute('transform')
  if (!beforePinch) throw new Error('The Warden camera has no transform.')
  await touch('touchStart', [first, second])
  await touch('touchMove', [{ ...first, x: first.x - 35 }, { ...second, x: second.x + 35 }])
  await touch('touchEnd', [])
  await expect(scene).not.toHaveAttribute('transform', beforePinch)
  await expect(instructions).toHaveText(/Place the opposite corner/)

  await touch('touchStart', [second])
  await touch('touchEnd', [])
  await cdp.detach()
  await dock.getByRole('textbox', { name: 'Annotation label' }).fill('Quarantine <Sector 4>')
  await dock.getByRole('button', { name: 'Save annotation' }).click()
  const label = map.getByText('Quarantine <Sector 4>', { exact: true })
  await expect(label).toBeVisible()
  await waitForWorkspaceSaved(page)

  await page.reload()

  await waitForWorkspaceStartup(page)
  await expectOpenedWorkspace(page, 'Halcyon Spur', 'Lark')
  await expect(label).toBeVisible()
  await waitForWorkspaceSaved(page)
})
