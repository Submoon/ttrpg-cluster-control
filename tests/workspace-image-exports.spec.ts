import { readFile } from 'node:fs/promises'
import { exportJumpCluster, restoreJumpClusterBackup } from '../domain/workspace'
import { expect, test } from './fixtures'
import { hideWorkspaceInspector, openMapFilesSection, openWorkspaceHierarchy, wardenMap, workspaceNavigation } from './helpers'
import { importCampaignWorkspace } from './scenarios/campaign-workspace'
import campaignBaselineFixture from './fixtures/workspace-data-campaign-baseline.json' with { type: 'json' }
import { workspaceWithRouteObjects } from './support/route-objects-fixture'

test('a Warden downloads the Cluster overview and the named Zone interior', async ({ page }, testInfo) => {
  const campaign = restoreJumpClusterBackup(campaignBaselineFixture)
  const { branch, root } = workspaceWithRouteObjects()
  const routeId = campaign.cluster.routes[0]!.id
  campaign.cluster.routeContents[routeId] = branch
  campaign.cluster.annotations.push(
    {
      id: 'trade-limit',
      geometry: { kind: 'line', endpoints: [{ x: 130, y: 370 }, { x: 430, y: 370 }] },
      label: 'Private <trade> boundary\u0001 🌌', color: '#157c9e', playerShared: false,
    },
    {
      id: 'corridor',
      geometry: { kind: 'polygon', vertices: [{ x: 615, y: 325 }, { x: 655, y: 400 }, { x: 575, y: 395 }] },
      label: 'Shared corridor', color: '#8b54bf', playerShared: true,
    },
  )
  campaign.cluster.systems.find(system => system.name === 'Vesper Prime')!.annotations.push(
    {
      id: 'vesper-survey',
      geometry: { kind: 'rectangle', corners: [{ x: 610, y: 495 }, { x: 1080, y: 760 }] },
      label: 'Survey bounds', color: '#287c56', playerShared: false,
    },
    {
      id: 'vesper-beacon',
      geometry: { kind: 'circle', center: { x: 190, y: 540 }, radiusPoint: { x: 300, y: 540 } },
      label: 'Beacon radius', color: '#c14062', playerShared: true,
    },
    {
      id: 'vesper-checklist',
      geometry: { kind: 'text', anchor: { x: 775, y: 775 } },
      label: 'Check & report', color: '#b45309', playerShared: false,
    },
  )
  await page.emulateMedia({ colorScheme: 'dark' })
  await importCampaignWorkspace(page, exportJumpCluster(campaign), { width: 390, height: 844 })
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)

  const tools = workspaceNavigation(page)
  await tools.getByRole('button', { name: 'Annotate map' }).click()
  const annotations = await openWorkspaceHierarchy(page, 'Annotation hierarchy')
  await annotations.getByRole('button', { name: /^Private <trade> boundary/ }).press('Shift+F10')
  await page.getByRole('menuitem', { name: 'Edit', exact: true }).click()
  const inspector = page.getByRole('region', { name: 'Annotation details' })
  await inspector.getByRole('textbox', { name: 'Annotation label' }).fill('Unapplied trade draft')
  await hideWorkspaceInspector(page)
  await expect(wardenMap(page).getByText('Unapplied trade draft', { exact: true })).toBeVisible()

  const overview = await openMapFilesSection(page, 'Export an image')
  const clusterDownload = page.waitForEvent('download')
  await overview.getByRole('menuitem', { name: 'Warden SVG', exact: true }).click()
  const clusterSvg = await clusterDownload
  expect(clusterSvg.suggestedFilename()).toBe('Kestrel Reach Prime-jump-cluster.svg')
  const clusterText = await readFile(await clusterSvg.path(), 'utf8')
  expect(clusterText).not.toContain('Visibility:')
  const routePaint = await page.evaluate((source) => {
    const image = new DOMParser().parseFromString(source, 'image/svg+xml')
    const marks = [...image.querySelectorAll('[data-route-object-id]')]
    return {
      marks: marks.map(mark => ({
        owner: mark.getAttribute('data-owner-route-id'),
        name: mark.querySelector('title')?.textContent,
        visibleName: mark.querySelector('.warden-route-object-name')?.textContent,
        color: (mark.querySelector('.warden-route-object-glyph') as SVGElement | null)?.style.fill,
        radius: mark.querySelector('.warden-route-object-marker')?.getAttribute('r'),
      })),
      interactiveContent: image.querySelectorAll('foreignObject, [tabindex], [role="button"]').length,
    }
  }, clusterText)
  expect(routePaint).toEqual({
    marks: [{
      owner: routeId,
      name: 'Survey vessel (Vessel)',
      visibleName: 'Survey vessel',
      color: 'rgb(34, 153, 255)',
      radius: '14',
    }],
    interactiveContent: 0,
  })
  expect(clusterText).not.toContain(root.description)
  expect(await readAnnotationPaint(page, clusterText)).toEqual([
    { shape: 'line', text: 'Private <trade> boundary� 🌌', color: 'rgb(21, 124, 158)', halo: 'rgb(12, 23, 25)' },
    { shape: 'polygon', text: 'Shared corridor', color: 'rgb(139, 84, 191)', halo: 'rgb(12, 23, 25)' },
  ])
  await page.getByRole('button', { name: 'Inspect', exact: true }).click()
  await inspector.getByRole('button', { name: 'Discard changes', exact: true }).click()
  await hideWorkspaceInspector(page)
  await tools.getByRole('button', { name: 'Select', exact: true }).click()

  const clusterPngMenu = await openMapFilesSection(page, 'Export an image')
  const clusterPngDownload = page.waitForEvent('download')
  await clusterPngMenu.getByRole('menuitem', { name: 'Warden PNG', exact: true }).click()
  const clusterPng = await clusterPngDownload
  expect(clusterPng.suggestedFilename()).toBe('Kestrel Reach Prime-jump-cluster.png')
  const clusterBytes = await readFile(await clusterPng.path())
  expect(Math.max(clusterBytes.readUInt32BE(16), clusterBytes.readUInt32BE(20))).toBeGreaterThanOrEqual(2000)
  await testInfo.attach('cluster-overview', { body: clusterBytes, contentType: 'image/png' })

  const images = await openMapFilesSection(page, 'Export an image', 'keyboard')
  await images.getByRole('menuitem', { name: 'Export a Zone…', exact: true }).press('ArrowRight')
  const systems = page.getByRole('menu', { name: 'Export a Zone…', exact: true })
  await systems.getByLabel('Filter systems', { exact: true }).fill('vesp')
  await expect(systems.getByRole('menuitem', { name: 'Harrow', exact: true })).toHaveCount(0)
  await systems.getByRole('menuitem', { name: 'Vesper Prime', exact: true }).press('Enter')

  await images.getByRole('menuitemcheckbox', { name: 'Light for printing', exact: true }).click()
  const svgDownload = page.waitForEvent('download')
  await images.getByRole('menuitem', { name: 'Warden SVG', exact: true }).press('Enter')
  const svg = await svgDownload
  expect(svg.suggestedFilename()).toBe('Vesper Prime-star-system.svg')
  const text = await readFile(await svg.path(), 'utf8')
  const scene = await page.evaluate((source) => {
    const image = new DOMParser().parseFromString(source, 'image/svg+xml')
    return {
      names: [...image.querySelectorAll('.continuous-warden-system-name')].map(name => name.textContent),
      objects: [...image.querySelectorAll('.continuous-warden-object-name')].map(name => name.textContent),
      frames: image.querySelectorAll('.continuous-warden-system-envelope').length,
      captions: [...image.querySelectorAll('.continuous-warden-system-route-caption text')].map(label => label.textContent),
      routeObjects: image.querySelectorAll('[data-route-object-id]').length,
    }
  }, text)
  expect(scene.names).toEqual(['Vesper Prime'])
  expect(scene.objects).toContain('Iria')
  expect(scene.frames).toBe(0)
  expect(scene.captions).toEqual(expect.arrayContaining(['Jump-1', 'Harrow']))
  expect(scene.routeObjects).toBe(0)
  expect(await readAnnotationPaint(page, text)).toEqual([
    { shape: 'rect', text: 'Survey bounds', color: 'rgb(40, 124, 86)', halo: 'rgb(245, 244, 238)' },
    { shape: 'circle', text: 'Beacon radius', color: 'rgb(193, 64, 98)', halo: 'rgb(245, 244, 238)' },
    { shape: undefined, text: 'Check & report', color: 'color(srgb 0.59451 0.298039 0.0627451)', halo: 'rgb(245, 244, 238)' },
  ])

  const pngMenu = await openMapFilesSection(page, 'Export an image')
  await pngMenu.getByRole('menuitemcheckbox', { name: 'Light for printing', exact: true }).click()
  const pngDownload = page.waitForEvent('download')
  await pngMenu.getByRole('menuitem', { name: 'Warden PNG', exact: true }).click()
  const png = await pngDownload
  expect(png.suggestedFilename()).toBe('Vesper Prime-star-system.png')
  const bytes = await readFile(await png.path())
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  const width = bytes.readUInt32BE(16)
  const height = bytes.readUInt32BE(20)
  expect(Math.max(width, height)).toBeGreaterThan(1400)
  expect(Math.max(width, height)).toBeLessThanOrEqual(4096)
  expect(width * height).toBeLessThanOrEqual(4_194_304)
  const beaconStrokePixels = await page.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d')!
    context.drawImage(bitmap, 0, 0)
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    let count = 0
    for (let index = 0; index < data.length; index += 4) {
      if (data[index] === 193 && data[index + 1] === 64 && data[index + 2] === 98 && data[index + 3] === 255) count += 1
    }
    return count
  }, bytes.toString('base64'))
  expect(beaconStrokePixels).toBeGreaterThan(10)
  await testInfo.attach('annotated-warden-zone-print', { body: bytes, contentType: 'image/png' })
})

test('direct Player downloads use the chosen image scope and the public scene', async ({ page }) => {
  const campaign = restoreJumpClusterBackup(campaignBaselineFixture)
  const zone = campaign.cluster.systems.find(system => system.name === 'Vesper Prime')!
  zone.publication = 'revealed'
  zone.annotations.push({
    id: 'public-zone-note', label: 'Public survey note', color: '#287c56', playerShared: true,
    geometry: { kind: 'text', anchor: { x: 400, y: 380 } },
  })
  campaign.cluster.annotations.push(
    {
      id: 'public-cluster-note', label: 'Public chart note', color: '#8b54bf', playerShared: true,
      geometry: { kind: 'text', anchor: { x: 500, y: 330 } },
    },
    {
      id: 'private-cluster-note', label: 'Private chart note', color: '#157c9e', playerShared: false,
      geometry: { kind: 'text', anchor: { x: -20000, y: 20000 } },
    },
  )
  await importCampaignWorkspace(page, exportJumpCluster(campaign))

  async function downloadPlayerSvg(scope: 'Entire Cluster' | 'Current viewport' | 'Vesper Prime') {
    const menu = await openMapFilesSection(page, 'Export an image')
    await menu.getByRole('menuitem', { name: scope === 'Vesper Prime' ? 'Export a Zone…' : /^Image scope/ }).hover()
    await page.getByRole('menuitem', { name: scope, exact: true }).click()
    const download = page.waitForEvent('download')
    await menu.getByRole('menuitem', { name: 'Player SVG', exact: true }).click()
    const file = await download
    const text = await readFile(await file.path(), 'utf8')
    expect(text).not.toContain('Private chart note')
    return { text, filename: file.suggestedFilename() }
  }

  const cluster = await downloadPlayerSvg('Entire Cluster')
  expect(cluster.text).toContain('Public chart note')
  expect(cluster.text).not.toContain('Public survey note')

  const selectedZone = await downloadPlayerSvg('Vesper Prime')
  expect(selectedZone.filename).toBe('Vesper Prime-player-star-system.svg')
  expect(selectedZone.text).toContain('Public survey note')
  expect(selectedZone.text).not.toContain('Public chart note')

  const viewport = await downloadPlayerSvg('Current viewport')
  expect(viewport.filename).toMatch(/-player-viewport-jump-cluster\.svg$/)
  expect(viewport.text).toContain('Current viewport')
})

async function readAnnotationPaint(page: import('@playwright/test').Page, source: string) {
  return page.evaluate((source) => {
    const image = new DOMParser().parseFromString(source, 'image/svg+xml')
    return [...image.querySelectorAll('[data-annotation-id]')].map(mark => {
      const geometry = mark.querySelector<SVGElement>('.annotation-stroke')
      const label = mark.querySelector<SVGElement>('text')
      return {
        shape: geometry?.localName,
        text: label?.textContent,
        color: geometry?.style.stroke ?? label?.style.fill,
        halo: label?.style.stroke,
      }
    })
  }, source)
}
