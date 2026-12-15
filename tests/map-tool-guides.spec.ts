import { expect, test } from '@playwright/test'
import { mapHelpSections, mapModeGuide, mapNavigationGestures, resolveMapToolGuide } from '../utils/map-tool-guides'

test('the tool guide follows the map mode and lets an armed creation intent take precedence', { tag: '@pure' }, () => {
  expect(resolveMapToolGuide({ mapMode: 'select' }).guide.id).toBe('select')
  expect(resolveMapToolGuide({ mapMode: 'move' }).guide.id).toBe('move')
  expect(resolveMapToolGuide({ mapMode: 'annotate' }).guide.id).toBe('annotate')
  expect(resolveMapToolGuide({ mapMode: 'move-annotation' }).guide.id).toBe('move-annotation')

  const armed = resolveMapToolGuide({ mapMode: 'move', add: { kind: 'object', typeLabel: 'Planet' } })
  expect(armed.guide.id).toBe('add-object')
  expect(armed.title).toBe('Add Planet')
  expect(armed.step).toBeNull()
  expect(resolveMapToolGuide({ mapMode: 'select', add: { kind: 'zone' } }).guide.id).toBe('add-zone')
})

test('multi-step tools report the step in progress', { tag: '@pure' }, () => {
  expect(resolveMapToolGuide({ mapMode: 'select', add: { kind: 'orbit', sizing: false } }).step).toBe(0)
  expect(resolveMapToolGuide({ mapMode: 'select', add: { kind: 'orbit', sizing: true } }).step).toBe(1)
  expect(resolveMapToolGuide({ mapMode: 'select', add: { kind: 'route', choosingDestination: true } }).step).toBe(1)

  const line = (points: number) => resolveMapToolGuide({ mapMode: 'annotate', drawing: { kind: 'line', points } })
  expect(line(0)).toMatchObject({ title: 'Line', step: 0 })
  expect(line(1).step).toBe(1)
  expect(line(2).step).toBe(1)
  expect(resolveMapToolGuide({ mapMode: 'annotate', drawing: { kind: 'text', points: 0 } }).step).toBe(0)
  // Polygons have no fixed number of steps, and an edited polyline uses the same vertex gestures.
  expect(resolveMapToolGuide({ mapMode: 'annotate', drawing: { kind: 'polygon', points: 4 } }).step).toBeNull()
  expect(resolveMapToolGuide({ mapMode: 'annotate', drawing: { kind: 'polyline', points: 2 } }).guide.id).toBe('draw-polygon')
})

test('every guide links to a Help section and offers both mouse and touch gestures', { tag: '@pure' }, () => {
  const states = [
    { mapMode: 'select' }, { mapMode: 'move' }, { mapMode: 'annotate' }, { mapMode: 'move-annotation' },
    { mapMode: 'select', add: { kind: 'object', typeLabel: 'Station' } },
    { mapMode: 'select', add: { kind: 'orbit', sizing: false } },
    { mapMode: 'select', add: { kind: 'zone' } },
    { mapMode: 'select', add: { kind: 'route', choosingDestination: false } },
    ...(['text', 'line', 'rectangle', 'circle', 'polygon'] as const)
      .map(kind => ({ mapMode: 'annotate' as const, drawing: { kind, points: 0 } })),
  ] as const
  for (const state of states) {
    const { guide } = resolveMapToolGuide(state)
    expect(Object.keys(mapHelpSections)).toContain(guide.help)
    expect(guide.summary).not.toBe('')
    expect(guide.gestures.mouse.length).toBeGreaterThan(0)
    expect(guide.gestures.touch.length).toBeGreaterThan(0)
  }
  expect(mapModeGuide('navigate').id).toBe('select')
})

test('navigation names right-drag panning for a mouse and empty-space dragging for touch', { tag: '@pure' }, () => {
  expect(mapNavigationGestures.mouse).toContainEqual({ input: 'Right-drag', effect: 'Pan the map' })
  expect(mapNavigationGestures.touch).toContainEqual({ input: 'Drag empty space', effect: 'Pan the map' })
})
