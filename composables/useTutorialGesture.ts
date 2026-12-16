import { onScopeDispose } from 'vue'
import type { TutorialGesture } from '../utils/tutorial-guidance'

type Point = { x: number; y: number }
const svgNamespace = 'http://www.w3.org/2000/svg'

function svgNode(tag: string, attributes: Record<string, string>) {
  const node = document.createElementNS(svgNamespace, tag)
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
  return node
}

function screenPoint(element: SVGGraphicsElement, point: Point): Point | undefined {
  const matrix = element.getScreenCTM()
  if (!matrix) return undefined
  const transformed = new DOMPoint(point.x, point.y).matrixTransform(matrix)
  return { x: transformed.x, y: transformed.y }
}

function pointOnTarget(target: Element): Point {
  if (target instanceof SVGGeometryElement) {
    const point = screenPoint(target, target instanceof SVGCircleElement
      ? { x: target.cx.baseVal.value, y: target.cy.baseVal.value }
      : target.getPointAtLength(target.getTotalLength() * 0.125))
    if (point) return point
  }
  if (target instanceof SVGGraphicsElement && target.matches('.continuous-warden-object')) {
    const point = screenPoint(target, { x: 0, y: 0 })
    if (point) return point
  }
  const rect = target.getBoundingClientRect()
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
}

/** A visual illustration only: never dispatches input or changes editor data. */
export function useTutorialGesture() {
  let cueKey = ''
  let timer: ReturnType<typeof setTimeout> | undefined
  let overlay: HTMLElement | undefined
  let animation: Animation | undefined
  const inputEvents = ['pointerdown', 'keydown', 'wheel', 'resize', 'scroll'] as const

  function stop() {
    if (timer) clearTimeout(timer)
    timer = undefined
    animation?.cancel()
    animation = undefined
    overlay?.remove()
    overlay = undefined
    for (const event of inputEvents) window.removeEventListener(event, stop, true)
  }

  function clear() {
    stop()
    cueKey = ''
  }

  function show(key: string, target: Element | null, gesture?: TutorialGesture) {
    if (cueKey === key) return
    stop()
    cueKey = key
    if (!target || !gesture) return
    for (const event of inputEvents) window.addEventListener(event, stop, { capture: true, passive: true })
    timer = setTimeout(() => {
      if (!target.isConnected || target.closest('[inert], [aria-hidden="true"]')) return stop()
      const start = pointOnTarget(target)
      let end = { ...start }
      let path = ''
      if (gesture === 'drag' || gesture === 'resize') {
        const corner = target.getAttribute('data-system-resize-handle')
        const vertical = target.getAttribute('data-resize-axis') === 'vertical'
        end = { x: start.x + (vertical ? 0 : corner?.includes('left') ? -45 : 45),
          y: start.y + (corner?.includes('top') ? -35 : corner || vertical ? 35 : 0) }
        if (gesture === 'resize' && target.hasAttribute('data-orbit-id')) {
          const orbitId = target.getAttribute('data-orbit-id')!
          const orbit = target.closest('svg')?.querySelector(`.continuous-warden-orbit-target[data-orbit-id="${CSS.escape(orbitId)}"]`)
          const rect = orbit?.getBoundingClientRect()
          if (rect) {
            const dx = start.x - rect.x - rect.width / 2
            const dy = start.y - rect.y - rect.height / 2
            const distance = Math.hypot(dx, dy)
            if (distance) end = { x: start.x + dx / distance * 45, y: start.y + dy / distance * 45 }
          }
        }
        // An orbiting object demonstrates movement along the rendered path, not detachment.
        if (gesture === 'drag') {
          let closest = 24
          for (const orbit of target.closest('.continuous-warden-system')?.querySelectorAll<SVGGeometryElement>('.continuous-warden-orbit-target') ?? []) {
            const length = orbit.getTotalLength()
            for (let index = 0; index < 64; index++) {
              const from = screenPoint(orbit, orbit.getPointAtLength(length * index / 64))
              if (!from) continue
              const distance = Math.hypot(from.x - start.x, from.y - start.y)
              if (distance >= closest) continue
              closest = distance
              const points = Array.from({ length: 9 }, (_, offset) => screenPoint(orbit, orbit.getPointAtLength(length * ((index + offset) % 64) / 64)))
                .filter((point): point is Point => Boolean(point))
              if (points.length) {
                end = points.at(-1)!
                path = `M ${start.x} ${start.y} ${points.map(point => `L ${point.x} ${point.y}`).join(' ')}`
              }
            }
          }
        }
      }
      if (gesture === 'rectangle') {
        const map = document.querySelector('.continuous-warden-map-svg')?.getBoundingClientRect()
        if (!map) return stop()
        start.x = map.x + map.width * 0.46
        start.y = map.y + map.height * 0.4
        end = { x: start.x + 95, y: start.y + 65 }
      }
      if ([start, end].some(point => point.x < 0 || point.y < 0 || point.x > innerWidth || point.y > innerHeight)) return stop()
      overlay = document.createElement('div')
      overlay.className = 'editor-tutorial-gesture'
      overlay.setAttribute('aria-hidden', 'true')
      overlay.setAttribute('popover', 'manual')
      const svg = svgNode('svg', { width: '100%', height: '100%', viewBox: `0 0 ${innerWidth} ${innerHeight}` })
      if (gesture === 'rectangle') svg.append(svgNode('rect', { x: String(start.x), y: String(start.y), width: '95', height: '65', class: 'tutorial-gesture-trail' }))
      else if (gesture !== 'click') svg.append(svgNode('path', { d: path || `M ${start.x} ${start.y} L ${end.x} ${end.y}`, class: 'tutorial-gesture-trail' }))
      const cursor = svgNode('g', { class: 'tutorial-gesture-cursor', transform: `translate(${start.x} ${start.y})` })
      // Touch screens show a fingertip, so the demonstration matches the input the tool guide lists.
      if (matchMedia('(pointer: coarse)').matches) {
        cursor.append(svgNode('circle', { r: '20', class: 'tutorial-gesture-ring' }),
          svgNode('circle', { r: '11', class: 'tutorial-gesture-finger' }))
      } else {
        cursor.append(svgNode('circle', { r: '14', class: 'tutorial-gesture-ring' }),
          svgNode('path', { d: 'M 0 0 L 0 23 L 6 17 L 11 27 L 16 24 L 11 15 L 20 15 Z' }))
      }
      svg.append(cursor)
      overlay.append(svg)
      document.body.append(overlay)
      overlay.showPopover()
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        cursor.setAttribute('transform', '')
        const travel = path ? { offsetPath: `path('${path}')`, offsetRotate: '0deg' } : undefined
        if (travel) Object.assign(cursor.style, travel)
        const frames = travel
          ? [{ offsetDistance: '0%', offset: 0 }, { offsetDistance: '0%', offset: 0.2 }, { offsetDistance: '100%', offset: 0.8 }, { offsetDistance: '100%', opacity: 0, offset: 1 }]
          : [{ transform: `translate(${start.x}px, ${start.y}px)`, offset: 0 },
              { transform: `translate(${start.x}px, ${start.y}px) scale(.9)`, offset: 0.2 },
              { transform: `translate(${end.x}px, ${end.y}px)`, offset: 0.8 },
              { transform: `translate(${end.x}px, ${end.y}px)`, opacity: 0, offset: 1 }]
        animation = cursor.animate(frames, { duration: 1700, iterations: 2, easing: 'ease-in-out', fill: 'forwards' })
      }
      timer = setTimeout(stop, 3500)
    }, 350)
  }

  onScopeDispose(clear)
  return { show, clear }
}
