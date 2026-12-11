import { expect, test } from './fixtures'
import {
  centerWorkspaceSelection,
  createSingleSystemWorkspaceWithPrimaryStar,
  hideWorkspaceInspector,
  selectCatalogueObjectButton,
  waitForWorkspaceSaved,
  wardenMap,
  wardenObjectMark,
  workspaceZoomOutput,
} from './helpers'

test('zoom keeps the visibility badge close and Add accepts clear space beside an object @preview-smoke', async ({ page }) => {
  const { systemId, primaryObjectId } = await createSingleSystemWorkspaceWithPrimaryStar(page, {
    viewport: { width: 1440, height: 900 },
  })
  const map = wardenMap(page)
  const star = wardenObjectMark(page, systemId, primaryObjectId)
  const hitArea = star.locator('.continuous-warden-object-hit-target')
  const badge = map.locator(`[data-publication-identity="object-${systemId}-${primaryObjectId}"] .gm-publication-badge-backing`)
  await centerWorkspaceSelection(page)
  await expect(badge).toBeInViewport()

  // SVG titles on the hit object's own group prevent the ancestor map title
  // from becoming its native hover tooltip.
  await hitArea.hover()
  const objectName = (await star.getAttribute('aria-label'))!.replace(/^Select /, '')
  await expect(star.locator(':scope > title')).toHaveText(`Name: ${objectName}\nType: Star\nVisibility: Known type`)

  async function badgeOffset() {
    const [hit, disk] = await Promise.all([hitArea.boundingBox(), badge.boundingBox()])
    if (!hit || !disk) throw new Error('The object hit area and visibility badge must be painted.')
    return {
      x: disk.x + disk.width / 2 - hit.x - hit.width / 2,
      y: disk.y + disk.height / 2 - hit.y - hit.height / 2,
    }
  }

  const initialOffset = await badgeOffset()
  const initialHit = await hitArea.boundingBox()
  if (!initialHit) throw new Error('The Primary Star must be painted before zooming.')
  await page.mouse.move(initialHit.x + initialHit.width / 2, initialHit.y + initialHit.height / 2)
  await page.mouse.wheel(0, -1800)
  await expect(workspaceZoomOutput(page)).toHaveText('320%')
  await expect(badge).toBeInViewport()
  const zoomedOffset = await badgeOffset()
  expect(Math.abs(zoomedOffset.x - initialOffset.x)).toBeLessThan(1)
  expect(Math.abs(zoomedOffset.y - initialOffset.y)).toBeLessThan(1)

  await (await selectCatalogueObjectButton(page, 'planet')).click()
  await expect(page.getByRole('button', { name: 'Quit Add and return to Select', exact: true })).toBeVisible()
  const hit = await hitArea.boundingBox()
  if (!hit) throw new Error('The Primary Star must be visible when Add is armed.')
  const x = hit.x + hit.width / 2
  const y = hit.y + hit.height / 2
  await expect.poll(() => star.evaluate((mark, point) => mark.contains(document.elementFromPoint(point.x, point.y)), { x, y })).toBe(true)
  await page.mouse.click(x, y)
  await expect(page.getByRole('status', { name: 'Placement instructions' })).toHaveText('Click an Orbit or an empty point in Vesper.')
  await expect(map.locator('.continuous-warden-object')).toHaveCount(1)

  const updatedHit = await hitArea.boundingBox()
  if (!updatedHit) throw new Error('The Primary Star must remain visible after the occupied click.')
  await page.mouse.click(updatedHit.x + updatedHit.width / 2 + 34, updatedHit.y + updatedHit.height / 2)
  await expect(map.locator('.continuous-warden-object')).toHaveCount(2)
  await waitForWorkspaceSaved(page)
})

test('the Warden selection rings stay proportional to the star glyph at high zoom', async ({ page }) => {
  const { systemId, primaryObjectId } = await createSingleSystemWorkspaceWithPrimaryStar(page, {
    viewport: { width: 1440, height: 900 },
  })
  const star = wardenObjectMark(page, systemId, primaryObjectId)
  await star.press('Enter')
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  await hideWorkspaceInspector(page)
  await centerWorkspaceSelection(page)

  const rings = ['.system-object-selection-outline', '.system-object-selection-dashes', '.continuous-warden-object-marker-outline']
  const hitArea = star.locator('.continuous-warden-object-hit-target')
  await expect(hitArea).toBeInViewport()

  const measureRatios = () => star.evaluate((mark, selectors) => {
    const glyphHeight = mark.querySelector('.continuous-warden-object-glyph')!.getBoundingClientRect().height
    return selectors.map(selector => mark.querySelector(selector)!.getBoundingClientRect().width / glyphHeight)
  }, rings)
  const initialRatios = await measureRatios()
  const initialHit = await hitArea.boundingBox()
  if (!initialHit) throw new Error('The star must be painted before zooming.')
  await page.mouse.move(initialHit.x + initialHit.width / 2, initialHit.y + initialHit.height / 2)
  await page.mouse.wheel(0, -1800)
  await expect(workspaceZoomOutput(page)).toHaveText('320%')
  await expect(star.locator('.continuous-warden-object-glyph')).toBeInViewport()
  const zoomedRatios = await measureRatios()
  for (const [index, initial] of initialRatios.entries()) {
    expect(Math.abs(zoomedRatios[index]! - initial)).toBeLessThan(.08)
  }
})
