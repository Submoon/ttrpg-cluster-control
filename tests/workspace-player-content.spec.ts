import { readFile } from 'node:fs/promises'
import { exportJumpCluster, parsePlayerJson, restoreJumpClusterBackup } from '../domain/workspace'
import { decodePlayerShareFragment } from '../utils/player-share-link'
import { expect, test } from './fixtures'
import {
  dockAction,
  editMapObject,
  openChartDetailsEditor,
  openMapFilesSection,
  openPlayerPreview,
  openWorkspaceHierarchy,
  quitSystemAdd,
  saveMapObject,
  selectDraftPublication,
  setHeaderMapActionsOpen,
  waitForWorkspaceSaved,
  wardenMap,
  workspaceNavigation,
  workspaceZoomControls,
} from './helpers'
import campaignBaselineFixture from './fixtures/workspace-data-campaign-baseline.json' with { type: 'json' }
import { workspaceWithRouteObjects } from './support/route-objects-fixture'
import { importCampaignWorkspace } from './scenarios/campaign-workspace'

test('the Warden plays Orbits directly and can make a shared object Static', async ({ page }) => {
  test.setTimeout(60_000)
  const campaign = restoreJumpClusterBackup(campaignBaselineFixture)
  const zone = campaign.cluster.systems[0]!
  const iria = zone.objects[1]!
  zone.publication = 'revealed'
  iria.publication = 'revealed'
  zone.objects[2]!.publication = 'revealed'
  zone.objects.push({
    ...zone.objects[2]!, id: 'private-test-moon', name: 'Private Moon', publication: 'hidden',
  })
  await importCampaignWorkspace(page, exportJumpCluster(campaign), { width: 1440, height: 900 })
  const hierarchy = await openWorkspaceHierarchy(page)
  await hierarchy.getByRole('treeitem', { name: 'Vesper Prime', exact: true }).click()
  await hierarchy.getByRole('treeitem', { name: /Select Iria in Vesper Prime/ }).click()
  await editMapObject(page)
  const inspector = page.getByRole('region', { name: 'Object inspector', exact: true })
  const placement = inspector.getByRole('region', { name: 'Placement and relationships', exact: true })
  const isStatic = placement.getByRole('checkbox', { name: /^Static$/i })
  await expect(isStatic).not.toBeChecked()
  await isStatic.check()
  await saveMapObject(page)
  await waitForWorkspaceSaved(page)

  await page.getByRole('button', { name: 'Center selected target', exact: true }).click()
  const editorMap = wardenMap(page)
  const editorIria = editorMap.getByRole('button', { name: 'Select Iria', exact: true })
  const editorNix = editorMap.getByRole('button', { name: 'Select Nix', exact: true })
  const editorPrivateMoon = editorMap.getByRole('button', { name: 'Select Private Moon', exact: true })
  await expect(editorNix).toBeVisible()
  await expect(editorPrivateMoon).toBeVisible()
  const savedIria = (await editorIria.getAttribute('transform'))!
  const savedNix = (await editorNix.getAttribute('transform'))!
  const savedPrivateMoon = (await editorPrivateMoon.getAttribute('transform'))!
  const editorPlayback = page.getByRole('group', { name: 'Orbital animation', exact: true })
  const editorPlay = editorPlayback.getByRole('button', { name: 'Play orbital animation', exact: true })
  const editorPause = editorPlayback.getByRole('button', { name: 'Pause orbital animation', exact: true })
  const editorReset = editorPlayback.getByRole('button', { name: 'Restore saved positions', exact: true })
  const editorSpeed = editorPlayback.getByRole('combobox', { name: 'Orbital animation speed', exact: true })
  const editorMove = workspaceNavigation(page).getByRole('button', { name: 'Move', exact: true })
  const editorSelect = workspaceNavigation(page).getByRole('button', { name: 'Select', exact: true })
  await expect(editorPlay).toHaveText('Play orbital animation')
  await expect(inspector).toBeVisible()
  await expect(editorSpeed).toHaveText('1×')
  await editorSpeed.click()
  await page.getByRole('option', { name: '0.5×', exact: true }).click()
  await expect(editorSpeed).toHaveText('0.5×')
  await editorMove.click()
  await editorPlay.click()
  await expect(editorMove).toHaveAttribute('aria-pressed', 'true')
  await expect(editorNix).not.toHaveAttribute('transform', savedNix)
  await expect(editorPrivateMoon).not.toHaveAttribute('transform', savedPrivateMoon)
  await expect(editorIria).toHaveAttribute('transform', savedIria)
  await editorSelect.click()
  await workspaceZoomControls(page).getByRole('button', { name: 'Zoom in', exact: true }).click()
  await editorIria.click()
  await expect(editorPause).toBeVisible()

  await editorPause.click()
  await expect(editorReset).toBeEnabled()
  await editorReset.click()
  const savedZoomedIria = (await editorIria.getAttribute('transform'))!
  const savedZoomedNix = (await editorNix.getAttribute('transform'))!
  await editorPlay.click()
  await editorMove.click()
  const iriaBounds = (await editorIria.boundingBox())!
  const x = iriaBounds.x + iriaBounds.width / 2
  const y = iriaBounds.y + iriaBounds.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  try {
    await expect(editorPause).toBeVisible()
    await page.mouse.move(x + 24, y + 12)
    await expect(editorReset).toBeDisabled()
    await editorIria.press('Escape')
  } finally {
    await page.mouse.up()
  }
  await expect(editorIria).toHaveAttribute('transform', savedZoomedIria)
  await expect(editorNix).toHaveAttribute('transform', savedZoomedNix)

  await editorSelect.click()
  await editorIria.press('Enter')
  await editorPlay.click()
  await editMapObject(page)
  await expect(editorPlay).toBeDisabled()
  await expect(editorNix).toHaveAttribute('transform', savedZoomedNix)
  await inspector.getByRole('button', { name: /^Discard changes/ }).click()
  await editorPlay.click()
  const addZone = await dockAction(page, 'Add Zone')
  await expect(editorPause).toBeVisible()
  await addZone.click()
  await expect(editorReset).toBeDisabled()
  await expect(editorNix).toHaveAttribute('transform', savedZoomedNix)
  await quitSystemAdd(page)

  const orbit = editorMap.locator('.continuous-warden-orbit-target[data-orbit-id="campaign-baseline-iria-orbit"]')
  await expect(orbit).toBeVisible()
  await orbit.press('Enter')
  const resizeOrbit = editorMap.getByRole('slider', { name: /^Resize horizontal radius/ })
  await expect(resizeOrbit).toBeVisible()
  const savedRadius = (await resizeOrbit.getAttribute('aria-valuenow'))!
  await editorPlay.click()
  await resizeOrbit.press('ArrowRight')
  await expect(editorReset).toBeDisabled()
  await expect(resizeOrbit).not.toHaveAttribute('aria-valuenow', savedRadius)
  await waitForWorkspaceSaved(page)

  const preview = await openPlayerPreview(page)
  const play = preview.getByRole('button', { name: 'Play orbital animation', exact: true })
  const reset = preview.getByRole('button', { name: 'Restore published positions', exact: true })
  const mark = preview.getByRole('button', { name: 'Inspect Iria', exact: true })
  const moon = preview.getByRole('button', { name: 'Inspect Nix', exact: true })
  await preview.locator('.player-continuous-name-target')
    .and(preview.getByRole('button', { name: 'Inspect Vesper Prime', exact: true })).press('Enter')
  await preview.getByRole('button', { name: 'Center selection', exact: true }).click()
  await expect(mark).toBeVisible()
  await expect(moon).toBeVisible()
  await expect(preview.getByRole('button', { name: 'Inspect Private Moon', exact: true })).toHaveCount(0)
  await expect(play).toHaveText('Play orbital animation')
  const previewSpeed = preview.getByRole('combobox', { name: 'Orbital animation speed', exact: true })
  await expect(previewSpeed).toHaveText('1×')
  await previewSpeed.click()
  await page.getByRole('option', { name: '2×', exact: true }).click()
  await expect(previewSpeed).toHaveText('2×')
  const published = (await mark.getAttribute('transform'))!
  const moonPublished = (await moon.getAttribute('transform'))!
  await play.click()
  await expect(moon).not.toHaveAttribute('transform', moonPublished)
  await expect(mark).toHaveAttribute('transform', published)
  await preview.getByRole('button', { name: 'Close player preview', exact: true }).click()
  await expect(preview).toBeHidden()
  await openPlayerPreview(page)
  await expect(play).toBeEnabled()
  await expect(reset).toBeDisabled()
})

test('reviewing a discovery lets the Warden click a new object beside an existing marker @preview-smoke', async ({ page }) => {
  const campaign = restoreJumpClusterBackup(campaignBaselineFixture)
  const zone = campaign.cluster.systems[0]!
  const harrow = campaign.cluster.systems[1]!
  const primaryStar = zone.objects[0]!
  const iria = zone.objects[1]!
  const nix = zone.objects[2]!
  zone.publication = 'revealed'
  primaryStar.publication = 'revealed'
  primaryStar.placement = { kind: 'system', x: .5, y: .45 }
  iria.publication = 'hidden'
  iria.placement = { kind: 'system', x: .5, y: .5 }
  iria.markerColor = '#A13B7C'
  nix.publication = 'known-type'
  harrow.publication = 'hidden'
  // The earlier-painted new object is close enough for the other object's old, zoom-scaled hit circle to cover it.
  zone.objects = [iria, primaryStar, ...zone.objects.slice(2)]
  campaign.cluster.preparedDiscoveries = [{
    id: 'check-nearby-objects',
    name: 'Survey update',
    changes: [
      { kind: 'object', id: iria.id, publication: 'revealed' },
      { kind: 'object', id: nix.id, publication: 'revealed' },
      { kind: 'zone', id: harrow.id, publication: 'revealed' },
    ],
  }]
  await importCampaignWorkspace(page, exportJumpCluster(campaign), { width: 1440, height: 900 })
  const sharing = await openMapFilesSection(page, 'Share with players')
  await sharing.getByRole('menuitem', { name: 'Prepared discoveries', exact: true }).click()
  await page.getByRole('button', { name: 'Survey update', exact: true }).click()
  await page.getByRole('button', { name: 'Review player result', exact: true }).click()
  const review = page.getByRole('dialog', { name: 'Review Survey update', exact: true })
  await expect(review.getByText('Newly visible or revealed', { exact: true })).toBeVisible()
  await expect(review.getByRole('button', { name: 'Inspect Harrow', exact: true }))
    .toHaveAccessibleDescription('Newly visible or revealed in this comparison.')
  const scene = review.getByRole('group', { name: /continuous player map/ })
  const redraws = await scene.evaluate(async (svg) => {
    const rect = svg.getBoundingClientRect()
    let redraws = 0
    const observer = new MutationObserver(records => { redraws += records.length })
    observer.observe(svg, { attributeFilter: ['data-camera-transform'] })
    // Deliver several wheel events before the next paint, with a Vue flush between each event.
    for (let step = 0; step < 12; step += 1) {
      svg.dispatchEvent(new WheelEvent('wheel', {
        bubbles: true, cancelable: true, deltaY: -35,
        clientX: rect.x + rect.width / 2, clientY: rect.y + rect.height / 2,
      }))
      await Promise.resolve()
    }
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    observer.disconnect()
    return redraws
  })
  expect(redraws).toBe(1)
  await review.getByRole('button', { name: 'Fit player map', exact: true }).click()
  await review.getByRole('button', { name: 'Show Iria on map', exact: true }).click()
  const iriaMark = review.getByRole('button', { name: 'Inspect Iria', exact: true })
  const starMark = review.getByRole('button', { name: 'Inspect Primary Star', exact: true })
  await expect(iriaMark).toBeVisible()
  const clearInspection = review.getByRole('button', { name: 'Clear inspection', exact: true })
  await clearInspection.click()
  const iriaGlyph = iriaMark.locator('.player-continuous-object-glyph')
  const symbol = await iriaGlyph.boundingBox()
  if (!symbol) throw new Error('Iria has no rendered glyph.')
  await page.mouse.click(symbol.x + symbol.width / 2, symbol.y + symbol.height * .45)
  await expect(iriaMark).toHaveAttribute('aria-pressed', 'true')
  await expect(starMark).toHaveAttribute('aria-pressed', 'false')
  await expect(iriaMark).toHaveAccessibleDescription('Newly visible or revealed in this comparison.')
  await expect(review.getByRole('button', { name: 'Inspect Nix', exact: true }))
    .toHaveAccessibleDescription('Newly visible or revealed in this comparison.')
  await expect(starMark).not.toHaveAttribute('aria-description')
  await expect(iriaGlyph).toHaveCSS('fill', 'rgb(161, 59, 124)')
  await clearInspection.click()
  const badge = iriaMark.locator('.player-discovery-addition circle')
  await expect(badge).toBeVisible()
  const badgeBounds = await badge.boundingBox()
  if (!badgeBounds) throw new Error('Iria has no rendered discovery badge.')
  await page.mouse.click(badgeBounds.x + badgeBounds.width / 2, badgeBounds.y + badgeBounds.height / 2)
  await expect(iriaMark).toHaveAttribute('aria-pressed', 'true')
  await page.setViewportSize({ width: 2400, height: 1280 })
  const orbit = scene.locator('.player-continuous-system-orbits ellipse').first()
  await expect(orbit).toBeVisible()
  const measureOrbit = () => orbit.evaluate((element) => {
    const ellipse = element as SVGEllipseElement
    const viewport = ellipse.ownerSVGElement!.getScreenCTM()!
    const matrix = ellipse.getScreenCTM()!
    return {
      radius: ellipse.rx.baseVal.value,
      relativeScale: Math.hypot(matrix.a, matrix.b) / Math.hypot(viewport.a, viewport.b),
    }
  })
  const initialOrbit = await measureOrbit()
  await scene.hover()
  await page.mouse.wheel(0, -1800)
  await expect.poll(async () => (await measureOrbit()).radius).toBeGreaterThan(initialOrbit.radius)
  expect((await measureOrbit()).relativeScale).toBeCloseTo(1, 5)
  await review.getByRole('button', { name: 'Visible now', exact: true }).click()
  await expect(iriaMark).toHaveCount(0)
  await expect(review.locator('.player-discovery-addition')).toHaveCount(0)
})

test('a mixed discovery changes newly generated player links while original links stay readable @preview-smoke', async ({
  page, browser, previewCookies,
}) => {
  test.setTimeout(180_000)
  const publicText = 'A sheltered landing basin.'
  const privateNotes = 'GM ONLY: smuggler entrance'
  const publicTitle = 'Survey chart'
  const regionalLabel = 'Survey corridor'
  const localLabel = 'Landing zone boundary'
  const falseLead = 'Survey cache'
  const { root } = workspaceWithRouteObjects()
  const campaign = restoreJumpClusterBackup(campaignBaselineFixture)
  const [vesper, harrow] = campaign.cluster.systems
  campaign.cluster.annotations = [{
    id: 'private-source-corridor',
    geometry: { kind: 'line', endpoints: [{ x: 350, y: 270 }, { x: 510, y: 280 }] },
    label: regionalLabel,
    color: '#157c9e',
    playerShared: false,
  }, {
    id: 'private-source-canary',
    geometry: { kind: 'text', anchor: { x: 520000, y: 300 } },
    label: 'GM route annotation',
    color: '#8b54bf',
    playerShared: false,
  }]
  vesper!.annotations = [{
    id: 'private-source-boundary',
    geometry: { kind: 'rectangle', corners: [{ x: 200, y: 180 }, { x: 360, y: 320 }] },
    label: localLabel,
    color: '#287c56',
    playerShared: true,
  }]
  campaign.cluster.preparedDiscoveries = Array.from({ length: 30 }, (_, index) => ({
    id: `expedition-${index + 1}`,
    name: `Expedition ${index + 1} discovery`,
    changes: [],
  }))
  vesper!.publication = 'known-type'
  vesper!.objects[0]!.publication = 'hidden'
  const iria = vesper!.objects[1]!
  iria.publication = 'hidden'
  iria.atmosphere = 'Breathable'
  campaign.objectFieldSettings.nativePlayerSharing.atmosphere = true
  harrow!.publication = 'revealed'
  harrow!.objects[0] = { ...harrow!.objects[0]!, name: falseLead, publication: 'revealed' }
  campaign.cluster.routes[0]!.playerShared = false
  campaign.cluster.routeContents[campaign.cluster.routes[0]!.id] = {
    objects: [{ ...root, publication: 'hidden' }],
    orbits: [],
  }
  await importCampaignWorkspace(page, exportJumpCluster(campaign), { width: 1440, height: 900 })
  const hierarchy = await openWorkspaceHierarchy(page)
  await hierarchy.getByRole('treeitem', { name: 'Vesper Prime', exact: true }).click()

  const dock = workspaceNavigation(page)
  await dock.getByRole('button', { name: 'Annotate map', exact: true }).click()
  const annotationHierarchy = await openWorkspaceHierarchy(page, 'Annotation hierarchy')
  const localAnnotationRow = annotationHierarchy.getByRole('button', { name: localLabel, exact: true })
  await expect(localAnnotationRow).toHaveAccessibleDescription('Shared. Players cannot see this annotation until its Zone is Revealed.')
  await dock.getByRole('button', { name: 'Objects', exact: true }).click()

  const chart = await openChartDetailsEditor(page)
  await chart.getByLabel('Player-facing title', { exact: true }).fill(publicTitle)
  await selectDraftPublication(chart, 'Hidden')
  await chart.getByRole('button', { name: 'Apply details', exact: true }).click()

  await hierarchy.getByRole('treeitem', { name: /Select Iria in Vesper Prime/ }).click()
  await page.getByRole('button', { name: 'Center selected target', exact: true }).click()
  const map = wardenMap(page)
  const objectMark = map.getByRole('button', { name: 'Select Iria', exact: true })
  await expect(objectMark).toBeVisible()
  const badgeIdentity = `object-${await objectMark.getAttribute('data-system-id')}-${await objectMark.getAttribute('data-object-id')}`
  const badge = map.locator(`[data-publication-identity="${badgeIdentity}"]`)
  await expect(badge).toBeInViewport()
  await expect(badge).toHaveCSS('pointer-events', 'none')
  await expect(objectMark.locator(':scope > title')).toContainText('Visibility: Hidden')
  const previousGlyph = await badge.locator('.gm-publication-badge-icon').innerHTML()
  await editMapObject(page)
  const inspector = page.getByRole('region', { name: 'Object inspector', exact: true })
  await inspector.getByLabel('Player text', { exact: true }).fill(publicText)
  await inspector.getByLabel('GM notes', { exact: true }).fill(privateNotes)
  const visibility = inspector.getByRole('group', { name: 'Player visibility', exact: true })
  const knownType = visibility.getByRole('button', { name: 'Set visibility to Known type', exact: true })
  await expect(visibility.locator('button[title]')).toHaveCount(0)
  await knownType.hover()
  const tooltip = page.getByRole('tooltip')
  await expect(tooltip).toHaveText('Known type')
  const reveal = visibility.getByRole('button', { name: 'Set visibility to Revealed', exact: true })
  await reveal.click()
  const draftDecision = page.getByRole('dialog', { name: 'Edit Jump Cluster details', exact: true })
  await draftDecision.getByRole('button', { name: 'Stay here', exact: true }).click()
  await expect(inspector.getByLabel('Player text', { exact: true })).toHaveValue(publicText)
  await expect(reveal).toHaveAttribute('aria-pressed', 'false')
  await reveal.click()
  await draftDecision.getByRole('button', { name: 'Apply and continue', exact: true }).click()
  await expect(reveal).toHaveAttribute('aria-pressed', 'true')
  await expect(visibility).toHaveAccessibleDescription(/open this map until the system is Revealed/)
  await expect(inspector.getByText(/open this map until the system is Revealed/)).toBeVisible()
  await knownType.click()
  await expect(knownType).toHaveAttribute('aria-pressed', 'true')
  await expect(badge).toBeVisible()
  await expect(badge.locator('.gm-publication-badge-icon')).not.toHaveJSProperty('innerHTML', previousGlyph)
  await expect(objectMark.locator(':scope > title')).toContainText('Visibility: Known type')

  await waitForWorkspaceSaved(page)
  const oldUrl = await generateLink()

  const zone = hierarchy.getByRole('treeitem', { name: 'Vesper Prime', exact: true })
  const actions = page.getByRole('menu', { name: 'Map item actions', exact: true })
  await stageFromMenu(zone, 'New discovery…')
  const preparation = page.getByRole('dialog', { name: 'Add to discovery', exact: true })
  await preparation.getByLabel('Discovery name', { exact: true }).fill('Arrival at Vesper')
  await savePlannedChange('Revealed')

  await stageFromMenu(objectMark)
  await expect(preparation.getByRole('button', { name: 'Discovery', exact: true })).toContainText('Arrival at Vesper')
  await savePlannedChange('Revealed')
  await expect(objectMark).toBeFocused()
  const route = hierarchy.getByRole('treeitem', { name: /^Select Jump Level 1:/ })
  await openDiscoverySubmenu(route)
  const filter = page.getByPlaceholder('Filter discoveries…')
  await expect(filter).toBeFocused()
  const discoveryOptions = page.getByRole('menu').filter({ has: filter }).locator('[data-slot="viewport"]')
  await discoveryOptions.hover()
  await page.mouse.wheel(0, 200)
  await expect.poll(() => discoveryOptions.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
  await filter.fill('expedition 1 discovery')
  await expect(page.getByRole('menuitem', { name: 'Expedition 1 discovery', exact: true })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Arrival at Vesper', exact: true })).toHaveCount(0)
  await filter.fill('No matching discovery')
  await expect(page.getByText('No matching discoveries.', { exact: true })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'New discovery…', exact: true })).toBeVisible()
  await filter.press('Escape')
  await expect(filter).toHaveValue('')
  await expect(page.getByRole('menuitem', { name: 'Arrival at Vesper', exact: true })).toBeVisible()
  await expect(page.getByText('No matching discoveries.', { exact: true })).toHaveCount(0)
  await filter.fill('expedition 1 discovery')
  await filter.press('Escape')
  await expect(filter).toHaveValue('')
  await expect(page.getByRole('menuitem', { name: 'Arrival at Vesper', exact: true })).toBeVisible()
  await filter.fill('No matching discovery')
  await filter.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(preparation).toBeVisible()
  await expect(preparation).toHaveCount(1)
  await preparation.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(preparation).toBeHidden()
  await openDiscoverySubmenu(route)
  await expect(filter).toBeFocused()
  await expect(filter).toHaveValue('')
  await filter.fill('vesper')
  await filter.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(preparation.getByRole('button', { name: 'Discovery', exact: true })).toContainText('Arrival at Vesper')
  await savePlannedChange('Shared with players')
  await route.getByRole('button', { name: 'Expand Jump Level 1', exact: true }).click()
  const routeObject = hierarchy.getByRole('treeitem', { name: /Select Survey vessel/ })
  await routeObject.click()
  await inspector.getByRole('button', { name: 'Add to discovery', exact: true }).click()
  await savePlannedChange('Revealed', true)

  await hierarchy.getByRole('treeitem', { name: 'Harrow', exact: true }).click()
  await stageFromMenu(hierarchy.getByRole('treeitem', { name: /Select Survey cache in Harrow/ }))
  await savePlannedChange('Hidden')

  const currentPreview = await openPlayerPreview(page)
  await expect(currentPreview.getByRole('button', { name: 'Inspect Vesper Prime', exact: true })).toHaveCount(0)
  await currentPreview.getByRole('button', { name: 'Close player preview', exact: true }).click()

  const pendingExport = await openMapFilesSection(page, 'Share with players')
  const downloadApplied = page.waitForEvent('download')
  await pendingExport.getByRole('menuitem', { name: 'Export player JSON', exact: true }).click()
  const appliedJson = await readFile(await (await downloadApplied).path(), 'utf8')
  expect(appliedJson).not.toContain('Arrival at Vesper')
  expect(appliedJson).not.toContain(publicText)
  expect(appliedJson).not.toContain('Vesper Prime')
  expect(appliedJson).toContain(falseLead)
  const appliedBeforeDiscovery = parsePlayerJson(appliedJson)
  expect(appliedBeforeDiscovery.routes).toEqual([])
  expect(await decodePlayerShareFragment(new URL(oldUrl).hash)).toEqual(appliedBeforeDiscovery)

  const sharing = await openMapFilesSection(page, 'Share with players')
  await sharing.getByRole('menuitem', { name: 'Prepared discoveries', exact: true }).click()
  const discoveries = page.getByRole('dialog', { name: 'Prepared discoveries', exact: true })
  await discoveries.getByRole('button', { name: 'Arrival at Vesper', exact: true }).click()
  await discoveries.getByRole('button', { name: 'Review player result', exact: true }).click()
  const review = page.getByRole('dialog', { name: 'Review Arrival at Vesper', exact: true })
  const proposed = review.getByRole('region', { name: 'Proposed player view', exact: true })
  await expect(proposed).toBeVisible()
  await expect(proposed.getByRole('button', { name: 'Fit player map', exact: true })).toBeInViewport({ ratio: 1 })
  await expect(proposed.getByRole('button', { name: 'Map files', exact: true })).toHaveCount(0)
  await expect(proposed.getByRole('button', { name: `Inspect ${root.name}`, exact: true }))
    .toHaveAccessibleDescription('Newly visible or revealed in this comparison.')
  await expect(proposed.getByRole('button', { name: /Jump Level 1 from/ }))
    .toHaveAccessibleDescription('Newly visible or revealed in this comparison.')
  const differences = review.getByRole('region', { name: 'Changes to the current player view', exact: true })
  for (const fact of ['Iria', publicText, 'Atmosphere', 'Breathable', 'Jump Level 1', root.name, 'Orbit around Unknown presence']) {
    await expect(differences).toContainText(fact)
  }
  const removed = differences.getByRole('region', { name: 'Disappears', exact: true })
  await differences.getByRole('button', { name: /^Disappears/ }).click()
  await expect(removed.getByRole('listitem').filter({ hasText: falseLead })).toContainText('Not visible')
  await expect(differences.getByRole('region', { name: 'Appears', exact: true })).toHaveCount(0)
  await differences.getByRole('button', { name: /^All / }).click()
  await review.getByRole('button', { name: 'Visible now', exact: true }).click()
  const before = review.getByRole('region', { name: 'Before player view', exact: true })
  await expect(before.getByRole('button', { name: 'Inspect Vesper Prime', exact: true })).toHaveCount(0)
  await differences.getByRole('button', { name: 'Show Iria on map', exact: true }).click()
  const iriaMark = proposed.getByRole('button', { name: 'Inspect Iria', exact: true })
  await expect(iriaMark).toHaveAttribute('aria-pressed', 'true')
  const reviewMap = proposed.getByRole('region', { name: 'Player-visible continuous map', exact: true })
  const reviewNavigation = reviewMap.getByRole('group', { name: 'Player map navigation', exact: true })
  const marker = iriaMark.locator('.player-continuous-object-hit-target')
  // The bottom toolbar covers part of the drawing surface. Center in the area above it.
  await expect.poll(async () => {
    const [bounds, scene, navigation] = await Promise.all([
      marker.boundingBox(),
      reviewMap.locator('svg.player-continuous-map-scene').boundingBox(),
      reviewNavigation.boundingBox(),
    ])
    if (!bounds || !scene || !navigation) return Infinity
    return Math.hypot(
      bounds.x + bounds.width / 2 - (scene.x + scene.width / 2),
      bounds.y + bounds.height / 2 - (scene.y + navigation.y) / 2,
    )
  }).toBeLessThan(3)
  await expect(proposed.getByText(/^zone inspection$/i)).toHaveCount(0)
  await expect(reviewMap.locator('.player-continuous-system-anchor--revealed')).toHaveCount(0)
  const openInspector = proposed.getByRole('button', { name: 'Inspect', exact: true })
  await expect(openInspector).toHaveAttribute('aria-expanded', 'false')
  const clearInspection = proposed.getByRole('button', { name: 'Clear inspection', exact: true })
  await clearInspection.click()
  await iriaMark.locator('.player-continuous-object-label').click()
  await expect(iriaMark).toHaveAttribute('aria-pressed', 'true')
  await clearInspection.click()
  await iriaMark.locator('.player-continuous-object-glyph').click()
  await expect(iriaMark).toHaveAttribute('aria-pressed', 'true')
  await openInspector.click()
  await expect(proposed.getByRole('region', { name: 'Player object details', exact: true })).toContainText(publicText)
  await openInspector.click()
  await page.setViewportSize({ width: 700, height: 850 })
  await review.getByRole('button', { name: 'Changes', exact: true }).click()
  await differences.getByRole('button', { name: 'Show Iria on map', exact: true }).click()
  await expect(iriaMark).toHaveAttribute('aria-pressed', 'true')
  await expect(marker).toBeInViewport({ ratio: 1 })
  await expect(reviewNavigation).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1440, height: 900 })
  await review.getByRole('button', { name: 'Apply discovery', exact: true }).click()
  await discoveries.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Players', exact: true })).toBeFocused()
  await waitForWorkspaceSaved(page)

  await dock.getByRole('button', { name: 'Annotate map', exact: true }).click()
  await expect(localAnnotationRow).toHaveAccessibleDescription('Shared. Players can see this annotation.')
  await annotationHierarchy.getByRole('button', { name: regionalLabel, exact: true }).click()
  const annotationControls = page.getByRole('region', { name: 'Annotation details' })
  const publish = annotationControls.getByRole('button', { name: 'Set annotation visibility to Shared', exact: true })
  const unpublish = annotationControls.getByRole('button', { name: 'Set annotation visibility to Private', exact: true })
  await publish.click()
  await waitForWorkspaceSaved(page)
  await expect(publish).toHaveAttribute('aria-pressed', 'true')
  await unpublish.click()
  await waitForWorkspaceSaved(page)
  await expect(unpublish).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /^Undo: Unpublish annotation/ }).click()
  await waitForWorkspaceSaved(page)
  await expect(publish).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /^Redo: Unpublish annotation/ }).click()
  await waitForWorkspaceSaved(page)
  await expect(unpublish).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /^Undo: Unpublish annotation/ }).click()
  await waitForWorkspaceSaved(page)

  const preview = await openPlayerPreview(page)
  const closePreview = preview.getByRole('button', { name: 'Close player preview', exact: true })
  await expect(closePreview).toBeFocused()
  const previewMap = preview.getByRole('region', { name: 'Player-visible continuous map', exact: true })
  await expect(previewMap.locator('[data-gm-publication-admin]')).toHaveCount(0)
  await expect(previewMap.getByText(regionalLabel, { exact: true })).toBeVisible()
  await expect(previewMap.getByText(localLabel, { exact: true })).toHaveCount(0)
  await expect(previewMap.getByText('GM route annotation', { exact: true })).toHaveCount(0)
  await expect(previewMap.locator('.player-discovery-addition')).toHaveCount(0)
  await expect(previewMap.getByRole('button', { name: /Jump Level 1 from/ })).toBeVisible()
  await previewMap.locator('.player-continuous-name-target')
    .and(previewMap.getByRole('button', { name: 'Inspect Vesper Prime', exact: true })).press('Enter')
  await previewMap.getByRole('button', { name: 'Center selection', exact: true }).click()
  await expect(previewMap.getByText(localLabel, { exact: true })).toBeVisible()
  await expect(previewMap.getByText(regionalLabel, { exact: true })).toHaveCSS('pointer-events', 'none')
  await previewMap.getByRole('button', { name: 'Inspect Iria', exact: true }).press('Enter')
  const publicInspector = preview.getByRole('region', { name: 'Player object details', exact: true })
  await expect(publicInspector).toContainText(publicText)
  await expect(publicInspector).toContainText('Breathable')
  await expect(publicInspector).not.toContainText(privateNotes)
  await previewMap.getByRole('button', { name: `Inspect ${root.name}`, exact: true }).press('Enter')
  await expect(publicInspector).toContainText(root.playerText)
  await expect(preview.getByRole('region', { name: 'Public Jump Route association', exact: true }))
    .toContainText('25% from the public origin')
  await closePreview.click()

  const share = await openMapFilesSection(page, 'Share with players')
  const pending = page.waitForEvent('download')
  await share.getByRole('menuitem', { name: 'Export player JSON', exact: true }).click()
  const json = await readFile(await (await pending).path(), 'utf8')
  const document = parsePlayerJson(json)
  expect(document.routes).toHaveLength(1)
  expect(document.routeBranches[0]?.anchor).toEqual({ kind: 'route', routeId: document.routes[0]!.id, progression: 0.25 })
  expect(json).not.toContain(root.description)
  expect(json).not.toContain(falseLead)
  expect(json).toContain(publicText)
  expect(json).not.toContain(privateNotes)
  expect(json).not.toMatch(/private-source|GM route annotation|520000/)
  expect(document.annotations.map(annotation => annotation.label)).toEqual([regionalLabel])

  const url = await generateLink()
  expect(await decodePlayerShareFragment(new URL(url).hash)).toEqual(document)

  const context = await browser.newContext()
  try {
    if (previewCookies.length) await context.addCookies(previewCookies)
    const player = await context.newPage()
    await player.goto(oldUrl)
    await expect(player.getByRole('heading', { name: publicTitle, exact: true })).toBeVisible({ timeout: 30_000 })
    const map = player.getByRole('region', { name: 'Player-visible continuous map', exact: true })
    await expect(map.locator('.player-continuous-name-target')
      .and(map.getByRole('button', { name: 'Inspect Harrow', exact: true }))).toBeVisible()
    await expect(map.getByRole('button', { name: 'Inspect Vesper Prime', exact: true })).toHaveCount(0)
    await expect(map.getByRole('button', { name: /Jump Level 1 from/ })).toHaveCount(0)

    await player.goto(url)
    await expect(player.getByRole('heading', { name: publicTitle, exact: true })).toBeVisible({ timeout: 30_000 })
    await player.reload()
    await expect(player.getByRole('heading', { name: publicTitle, exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(map.locator('.player-continuous-name-target')
      .and(map.getByRole('button', { name: 'Inspect Vesper Prime', exact: true }))).toBeVisible()
    await expect(map.getByRole('button', { name: /Jump Level 1 from/ })).toBeVisible()
    await expect(map.getByRole('button', { name: `Inspect ${root.name}`, exact: true })).toBeVisible()
    await expect(map.getByText(regionalLabel, { exact: true })).toBeVisible()
    await expect(map.getByText(localLabel, { exact: true })).toHaveCount(0)
    await map.locator('.player-continuous-name-target')
      .and(map.getByRole('button', { name: 'Inspect Vesper Prime', exact: true })).press('Enter')
    await map.getByRole('button', { name: 'Center selection', exact: true }).click()
    await expect(map.getByText(localLabel, { exact: true })).toBeVisible()
    await map.getByRole('button', { name: 'Inspect Iria', exact: true }).press('Enter')
    const sharedDetails = player.getByRole('region', { name: 'Player object details', exact: true })
    await expect(sharedDetails).toContainText(publicText)
    await expect(sharedDetails).toContainText('Breathable')
  } finally {
    await context.close()
  }

  async function openDiscoverySubmenu(item: typeof zone): Promise<void> {
    await item.click({ button: 'right' })
    await actions.getByRole('menuitem', { name: 'Add to discovery', exact: true }).press('ArrowRight')
  }

  async function stageFromMenu(item: typeof zone, destination = 'Arrival at Vesper'): Promise<void> {
    await openDiscoverySubmenu(item)
    await page.getByRole('menuitem', { name: destination, exact: true }).click()
  }

  async function savePlannedChange(label: string, existing = false): Promise<void> {
    if (existing) {
      await preparation.getByRole('button', { name: 'Discovery', exact: true }).click()
      await page.getByPlaceholder('Filter discoveries…').fill('Arrival')
      await page.getByRole('option', { name: 'Arrival at Vesper', exact: true }).click()
    }
    await preparation.getByRole('combobox', { name: 'Planned visibility', exact: true }).click()
    await page.getByRole('option', { name: label, exact: true }).click()
    await preparation.getByRole('button', { name: 'Save change', exact: true }).click()
    await expect(preparation).toBeHidden()
  }

  async function generateLink(): Promise<string> {
    const links = await openMapFilesSection(page, 'Share with players', 'keyboard')
    const generate = links.getByRole('menuitem', { name: 'Generate player link', exact: true })
    await generate.press('Enter')
    const linkDialog = page.getByRole('dialog', { name: 'Player snapshot link', exact: true })
    const link = linkDialog.getByRole('textbox')
    await expect(link).toHaveValue(/\/player#player=/)
    const url = await link.inputValue()
    await linkDialog.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(generate).toBeFocused()
    await setHeaderMapActionsOpen(page, false)
    return url
  }
})
