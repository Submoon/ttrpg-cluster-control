import { expect, test } from '@playwright/test'
import type { JumpCluster, Point, StarSystem } from '../domain/workspace'
import { projectWardenSystem } from '../utils/continuous-map-projection'
import {
  prepareContinuousWardenImageScene,
  type ContinuousWardenImageSceneRequest,
} from '../utils/continuous-warden-image-scene'
import { workspaceWithRouteObjects } from './support/route-objects-fixture'

const measurements = {
  systemNameWidthPixels: (name: string) => name.length * 8,
  textWidth: (text: string, size: number) => text.length * size * .6,
}

test('entire-Cluster export frames a private annotation on an otherwise empty map @pure', () => {
  const scene = prepareContinuousWardenImageScene({
    cluster: {
      id: 'empty', name: 'Empty Cluster', playerTitle: '', systems: [], routes: [], routeContents: {}, preparedDiscoveries: [],
      annotations: [{
        id: 'boundary',
        geometry: { kind: 'line', endpoints: [{ x: -2200, y: 50 }, { x: -300, y: 50 }] },
        label: '',
        color: '#157c9e',
        playerShared: false,
      }],
    },
    layout: { objectAngles: {}, orbitRadii: {}, orbitRotations: {} },
    projections: [],
    scope: 'cluster',
    format: 'svg',
    viewport: { x: 0, y: 0, k: 1 },
    viewportRect: { x: 0, y: 0, width: 800, height: 600 },
    svgPixelScale: 1,
    detailSystemIds: new Set(),
  }, measurements)

  expect(scene.frame.x).toBeLessThan(-2200)
  expect(scene.frame.x + scene.frame.width).toBeGreaterThan(-300)
  expect(scene.frame.y).toBeLessThan(50)
  expect(scene.frame.y + scene.frame.height).toBeGreaterThan(50)
  expect(scene.frame.height).toBeLessThan(200)
  expect(scene.frame.outputWidth).toBeGreaterThanOrEqual(1200)
})

test('entire-Cluster export fits readable route object names independently of camera and raster density @pure', () => {
  const { workspace, root } = workspaceWithRouteObjects()
  const request: ContinuousWardenImageSceneRequest = {
    cluster: workspace.cluster,
    layout: workspace.layout,
    projections: [
      projectWardenSystem(workspace.cluster.systems[0]!, { x: .2, y: .5 }, workspace.layout),
      projectWardenSystem(workspace.cluster.systems[1]!, { x: .8, y: .5 }, workspace.layout),
    ],
    scope: 'cluster',
    format: 'svg',
    viewport: { x: -500, y: 10, k: 30 },
    viewportRect: { x: 0, y: 0, width: 800, height: 600 },
    svgPixelScale: 1,
    detailSystemIds: new Set(workspace.cluster.systems.map(system => system.id)),
    dimmedObjectIds: [root.id],
  }
  const scene = prepareContinuousWardenImageScene(request, measurements)
  const branch = scene.routes[0]?.branch
  expect(branch?.detailed).toBe(false)
  expect(branch?.objects.map(({ object }) => object.id)).toEqual([root.id])
  expect(branch?.orbits).toEqual([])
  expect(scene.dimmedObjectIds.has(root.id)).toBe(false)
  const mark = branch!.objects[0]!.point
  expect(Math.abs(mark.y - 280)).toBeCloseTo(18)
  expect(mark.x).toBeGreaterThan(259)
  expect(mark.x).toBeLessThan(480)
  expect(mark.y - 14).toBeGreaterThan(scene.frame.y)
  expect(mark.x - 14).toBeGreaterThan(scene.frame.x)
  const name = branch!.objects[0]!.nameBounds!
  const longestEdge = Math.max(scene.frame.outputWidth, scene.frame.outputHeight)
  expect(longestEdge).toBeGreaterThanOrEqual(1200)
  expect(name.height * scene.routeSvgPixelScale).toBeCloseTo(20)
  expect(name.x).toBeGreaterThan(scene.frame.x)
  expect(name.x + name.width).toBeLessThan(scene.frame.x + scene.frame.width)
  expect(name.y).toBeGreaterThan(scene.frame.y)
  expect(name.y + name.height).toBeLessThan(scene.frame.y + scene.frame.height)
  for (const label of scene.labels) {
    const overlaps = name.x < label.centerX + label.width / 2 && name.x + name.width > label.centerX - label.width / 2
      && name.y < label.top + label.height && name.y + name.height > label.top
    expect(overlaps).toBe(false)
  }
  const png = prepareContinuousWardenImageScene({
    ...request, format: 'png', viewport: { x: 0, y: 0, k: .2 }, svgPixelScale: .35,
  }, measurements)
  expect(png.routes).toEqual(scene.routes)
  expect(png.labels).toEqual(scene.labels)
  expect(png.frame.outputWidth).toBeGreaterThanOrEqual(scene.frame.outputWidth * 2 - 1)
  expect(png.frame.outputHeight).toBeGreaterThanOrEqual(scene.frame.outputHeight * 2 - 1)

  const route = workspace.cluster.routes[0]!
  const obstruction = { ...root, placement: { kind: 'route', progression: .5 } as const }
  const nearby = prepareContinuousWardenImageScene({
    ...request,
    cluster: {
      ...workspace.cluster,
      routeContents: {
        [route.id]: {
          objects: [obstruction, { ...obstruction, id: 'other-obstacle', name: 'Debris field' }],
          orbits: [],
        },
      },
    },
    projections: workspace.cluster.systems.map((system, index) =>
      projectWardenSystem(system, { x: .43 + .14 * index, y: .5 }, workspace.layout)),
  }, measurements)
  const crowdedRoute = nearby.routes[0]!
  expect(crowdedRoute.routeLabelWidthPixels).toBeNull()
  const [first, second] = crowdedRoute.branch!.objects.map(object => object.nameBounds!)
  expect(Math.abs(first!.y - second!.y)).toBeGreaterThan(first!.height)
})

test('viewport export follows route detail, selected-object reveal and applied filtering @pure', () => {
  const { workspace, root, orbit, occupant } = workspaceWithRouteObjects()
  const request: ContinuousWardenImageSceneRequest = {
    cluster: workspace.cluster,
    layout: workspace.layout,
    projections: workspace.cluster.systems.map((system, index) =>
      projectWardenSystem(system, { x: .2 + .6 * index, y: .5 }, workspace.layout)),
    scope: 'viewport',
    format: 'svg',
    viewport: { x: -480, y: -520, k: 4 },
    viewportRect: { x: 20, y: 35, width: 780, height: 550 },
    svgPixelScale: 1,
    detailSystemIds: new Set(),
    dimmedObjectIds: [occupant.id],
  }
  const detail = prepareContinuousWardenImageScene(request, measurements)
  expect(detail.frame).toMatchObject({ ...request.viewportRect })
  expect(detail.sceneViewport).toEqual(request.viewport)
  expect(detail.dimmedObjectIds).toEqual(new Set([occupant.id]))
  const branch = detail.routes[0]?.branch
  expect(branch?.detailed).toBe(true)
  expect(branch?.objects.map(({ object }) => object.id)).toEqual([root.id, occupant.id])
  expect(branch?.orbits[0]).toMatchObject({ id: orbit.id, rotation: 90, vertical: 9 })
  expect(branch?.orbits[0]?.horizontal).toBeCloseTo(18.4)
  expect(branch?.objects[1]?.point.y).toBeCloseTo(branch!.objects[0]!.point.y + 18.4)

  const beforeReveal = prepareContinuousWardenImageScene({
    ...request, viewport: { ...request.viewport, k: 2.4 }, svgPixelScale: 1.5,
  }, measurements)
  expect(beforeReveal.routes[0]?.branch?.detailed).toBe(false)
  expect(beforeReveal.routes[0]?.branch?.objects.map(({ object }) => object.id)).toEqual([root.id])
  const loweredThreshold = prepareContinuousWardenImageScene({
    ...request, viewport: { ...request.viewport, k: 2.4 }, svgPixelScale: 1.5, detailZoomPercent: 45,
  }, measurements)
  expect(loweredThreshold.routes[0]?.branch?.detailed).toBe(true)

  const overview = { ...request, svgPixelScale: .5 }
  const overviewScene = prepareContinuousWardenImageScene(overview, measurements)
  expect(overviewScene.routes[0]?.branch?.detailed).toBe(false)
  expect(overviewScene.routes[0]?.branch?.objects.map(({ object }) => object.id)).toEqual([root.id])
  const selectedScene = prepareContinuousWardenImageScene({ ...overview, selectedRouteObjectId: occupant.id }, measurements)
  expect(selectedScene.routes[0]?.branch?.objects.map(({ object }) => object.id)).toEqual([root.id, occupant.id])
  expect(selectedScene.routes[0]?.branch?.orbits).toEqual([])

  const annotated = {
    ...request,
    cluster: {
      ...workspace.cluster,
      annotations: [{
        id: 'cluster-note', geometry: { kind: 'text' as const, anchor: { x: 160, y: 200 } },
        label: 'Cluster note', color: '#8b54bf', playerShared: false,
      }],
      systems: workspace.cluster.systems.map((system, index) => ({
        ...system,
        annotations: [{
          id: `zone-line-${index}`,
          geometry: { kind: 'line' as const, endpoints: [{ x: 440, y: 280 }, { x: 3600, y: 280 }] as [Point, Point] },
          label: 'Zone boundary', color: '#157c9e', playerShared: true,
        }],
      })),
    },
  }
  const hiddenDetail = prepareContinuousWardenImageScene(annotated, measurements)
  expect(hiddenDetail.annotations.map(annotation => annotation.id)).toEqual(['cluster-note'])
  const capturedDetail = prepareContinuousWardenImageScene({
    ...annotated,
    detailSystemIds: new Set([workspace.cluster.systems[0]!.id]),
  }, measurements)
  expect(capturedDetail.frame).toEqual(hiddenDetail.frame)
  expect(capturedDetail.annotations.map(annotation => annotation.id)).toEqual(['cluster-note', 'zone-line-0'])
  expect(capturedDetail.annotations[1]?.shape).toMatchObject({
    tag: 'line',
    attributes: { x1: expect.closeTo(251.2), x2: expect.closeTo(883.2), y1: 280, y2: 280 },
  })
})

test('selected-system export fits the supplied label metrics independently of the editor camera @pure', () => {
  const selected: StarSystem = {
    id: 'selected',
    name: 'Selected Zone',
    publication: 'hidden',
    annotations: [],
    objects: [],
    orbits: [],
  }
  const neighbor: StarSystem = { ...selected, id: 'neighbor', name: 'Neighbor' }
  const cluster: JumpCluster = {
    id: 'cluster',
    name: 'Cluster',
    playerTitle: '',
    preparedDiscoveries: [],
    systems: [selected, neighbor],
    annotations: [],
    routeContents: {},
    routes: [{
      id: 'incoming',
      jumpLevel: 2,
      fromSystemId: neighbor.id,
      toSystemId: selected.id,
      fromPointId: null,
      toPointId: null,
      playerShared: false,
    }],
  }
  const geometry = { objectAngles: {}, orbitRadii: {}, orbitRotations: {} }
  const request: ContinuousWardenImageSceneRequest = {
    cluster,
    layout: geometry,
    projections: [
      projectWardenSystem(selected, { x: .3, y: .3 }, geometry),
      projectWardenSystem(neighbor, { x: .7, y: .7 }, geometry),
    ],
    scope: 'system',
    selectedSystemId: selected.id,
    format: 'svg',
    viewport: { x: 0, y: 0, k: 1 },
    viewportRect: { x: 0, y: 0, width: 800, height: 600 },
    svgPixelScale: 1,
    detailSystemIds: new Set(),
  }
  const measurements = {
    systemNameWidthPixels: (name: string) => name.length * 50,
    textWidth: (text: string, size: number) => text.length * size * .6,
  }
  const scene = prepareContinuousWardenImageScene(request, measurements)
  const alternateCamera = prepareContinuousWardenImageScene({
    ...request,
    viewport: { x: -368, y: 120, k: 4 },
    viewportRect: { x: 5, y: 10, width: 240, height: 320 },
    svgPixelScale: .4,
    detailSystemIds: new Set([neighbor.id]),
  }, measurements)
  const narrowerTitle = prepareContinuousWardenImageScene(request, {
    ...measurements,
    systemNameWidthPixels: name => name.length * 8,
  })

  expect(alternateCamera.frame).toEqual(scene.frame)
  const { branch, workspace } = workspaceWithRouteObjects()
  const sceneWithDistantBranch = prepareContinuousWardenImageScene({
    ...request,
    cluster: { ...cluster, routeContents: { incoming: branch } },
    layout: workspace.layout,
  }, measurements)
  expect(sceneWithDistantBranch.frame).toEqual(scene.frame)
  expect(sceneWithDistantBranch.routes[0]?.branch).toBeUndefined()
  const title = scene.labels[0]
  expect(title?.width).toBeGreaterThan(narrowerTitle.labels[0]?.width ?? 0)
  if (!title) throw new Error('Expected a fitted title for the selected system.')
  const caption = scene.routes[0]?.systemCaption
  expect(caption?.destinationLabel).toBe(neighbor.name)
  if (!caption) throw new Error('Expected a fitted caption for the incoming route.')
  const titleBounds = { x: title.centerX - title.width / 2, y: title.top, width: title.width, height: title.height }
  for (const bounds of [titleBounds, caption.bounds]) {
    expect(bounds.x).toBeGreaterThan(scene.frame.x)
    expect(bounds.y).toBeGreaterThan(scene.frame.y)
    expect(bounds.x + bounds.width).toBeLessThan(scene.frame.x + scene.frame.width)
    expect(bounds.y + bounds.height).toBeLessThan(scene.frame.y + scene.frame.height)
  }

  const annotated: JumpCluster = {
    ...cluster,
    annotations: [{
      id: 'cluster-note', geometry: { kind: 'text', anchor: { x: -8000, y: -8000 } },
      label: 'Cluster note', color: '#b45309', playerShared: true,
    }],
    systems: [{
      ...selected,
      annotations: [
        {
          id: 'private-zone-region',
          geometry: { kind: 'rectangle', corners: [{ x: 380, y: 300 }, { x: 3100, y: 1500 }] },
          label: 'Private boundary', color: '#287c56', playerShared: false,
        },
        {
          id: 'shared-zone-note', geometry: { kind: 'text', anchor: { x: 3100, y: 1500 } },
          label: 'W'.repeat(160), color: '#8b54bf', playerShared: true,
        },
      ],
    }, {
      ...neighbor,
      annotations: [{
        id: 'neighbor-note', geometry: { kind: 'text', anchor: { x: 8000, y: 8000 } },
        label: 'Neighbor note', color: '#b45309', playerShared: false,
      }],
    }],
  }
  const withoutNote = prepareContinuousWardenImageScene({
    ...request,
    cluster: { ...annotated, systems: [{ ...annotated.systems[0]!, annotations: annotated.systems[0]!.annotations.slice(0, 1) }, annotated.systems[1]!] },
  }, measurements)
  const withNote = prepareContinuousWardenImageScene({ ...request, cluster: annotated }, measurements)
  expect(withNote.annotations.map(annotation => annotation.id)).toEqual(['private-zone-region', 'shared-zone-note'])
  expect(withNote.annotations[1]?.shape.label).toEqual({ x: expect.closeTo(856.8), y: expect.closeTo(450.4) })
  expect(withoutNote.frame.x + withoutNote.frame.width).toBeGreaterThan(856.8)
  expect(withoutNote.frame.y + withoutNote.frame.height).toBeGreaterThan(450.4)
  expect(withNote.frame.width).toBeGreaterThan(withoutNote.frame.width * 1.4)
  expect(withNote.frame.outputWidth).toBeLessThanOrEqual(1401)
})
