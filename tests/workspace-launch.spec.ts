import { expect, test } from './fixtures'
import { clickWardenSystemPoint, createSingleSystemWorkspace, quitSystemAdd, selectCatalogueObjectButton, zoomOutMapToMinimum, waitForWorkspaceSaved, waitForWorkspaceStartup, wardenMap, workspaceNavigation } from './helpers'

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
  const banner = page.getByRole('banner')
  await expect(banner.getByRole('link', { name: 'Privacy policy' })).toBeVisible()
  const initialViewport = page.viewportSize()!
  for (const viewport of [initialViewport, { width: 390, height: 740 }]) {
    await page.setViewportSize(viewport)
    await expect.poll(() => banner.evaluate(element => {
      const { left, right } = element.getBoundingClientRect()
      return Math.abs(left) < 1 && Math.abs(right - document.documentElement.clientWidth) < 1
    })).toBe(true)
    for (const source of ['JSON', 'Dropbox', 'Google Drive']) {
      await expect(page.getByRole('button', { name: `Restore Jump Cluster from ${source}`, exact: true })).toBeVisible()
    }
  }
  await page.setViewportSize(initialViewport)
  await page.getByLabel('Jump Cluster').fill('Halcyon Spur')
  await page.getByLabel('First Zone').fill('Lark')
  await page.getByRole('button', { name: 'Create local workspace' }).click()

  await expectOpenedWorkspace(page, 'Halcyon Spur', 'Lark')
  await waitForWorkspaceSaved(page)

  const dock = workspaceNavigation(page)
  const map = wardenMap(page)
  await dock.getByRole('button', { name: 'Annotate map' }).click()
  await dock.getByRole('button', { name: 'Add annotation', exact: true }).click()
  await page.getByRole('group', { name: 'Add annotation' }).getByRole('button', { name: 'Draw rectangle', exact: true }).click()
  const bounds = await map.boundingBox()
  if (!bounds) throw new Error('The Warden map has no visible bounds.')
  await map.click({ position: { x: bounds.width * 0.35, y: bounds.height * 0.3 } })
  await map.click({ position: { x: bounds.width * 0.65, y: bounds.height * 0.6 } })
  const inspector = page.getByRole('region', { name: 'Annotation details' })
  await inspector.getByRole('textbox', { name: 'Annotation label' }).fill('Quarantine <Sector 4>')
  await inspector.getByRole('button', { name: 'Save annotation' }).click()
  const label = map.getByText('Quarantine <Sector 4>', { exact: true })
  await expect(label).toBeVisible()
  await waitForWorkspaceSaved(page)

  await page.reload()
  await waitForWorkspaceStartup(page)
  await expectOpenedWorkspace(page, 'Halcyon Spur', 'Lark')
  await expect(label).toBeVisible()
})

test('placement zoom approaches new marks progressively and honors reduced motion', async ({ page }) => {
  const { systemId } = await createSingleSystemWorkspace(page)
  await zoomOutMapToMinimum(page)
  await (await selectCatalogueObjectButton(page, 'star')).click()
  const chrome = page.getByRole('navigation', { name: 'Map context and commands' })
  await expect(chrome.getByRole('button', { name: 'Quit Add and return to Select' })).toHaveCount(0)
  await expect(workspaceNavigation(page).getByRole('button', { name: 'Add to map', exact: true })).toContainText('Star')
  await expect(workspaceNavigation(page).getByRole('button', { name: 'Quit Add and return to Select' })).toBeVisible()
  await expect(page.getByRole('status', { name: 'Placement instructions' })).toHaveText('Click in a Zone or on a Route to place it.')
  const camera = wardenMap(page).locator('.cluster-map-content')
  const recordCamera = () => camera.evaluate(element => new Promise<string[]>(resolve => {
    const transforms = new Set([element.getAttribute('transform') ?? ''])
    const observer = new MutationObserver(() => transforms.add(element.getAttribute('transform') ?? ''))
    observer.observe(element, { attributes: true, attributeFilter: ['transform'] })
    // Observe the complete short animation, including an immediate reduced-motion alternative.
    window.setTimeout(() => { observer.disconnect(); resolve([...transforms]) }, 1400)
  }))
  const [approach] = await Promise.all([recordCamera(), clickWardenSystemPoint(page, systemId, { x: 0.5, y: 0.5 })])
  expect(approach.length).toBeGreaterThan(2)
  const objects = wardenMap(page).locator('.continuous-warden-object[data-object-id]')
  await expect(objects).toHaveCount(1)
  await expect(objects.first()).toBeInViewport()
  await quitSystemAdd(page)
  await expect(workspaceNavigation(page).getByRole('button', { name: 'Add to map', exact: true })).toBeFocused()
  await zoomOutMapToMinimum(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: 'Add to map', exact: true }).click()
  await page.getByRole('button', { name: 'Add orbit', exact: true }).click()
  await clickWardenSystemPoint(page, systemId, { x: 0.3, y: 0.5 })
  const [reducedApproach] = await Promise.all([recordCamera(), clickWardenSystemPoint(page, systemId, { x: 0.4, y: 0.5 })])
  expect(reducedApproach.length).toBe(2)
  const orbit = wardenMap(page).locator('.continuous-warden-orbit-target[data-orbit-id]')
  await expect(orbit).toHaveCount(1)
  await expect(orbit).toBeInViewport()
})
