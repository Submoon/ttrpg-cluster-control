import type { PreparedDiscoveryChange, PublicationMode } from '../../domain/workspace-model'
import type { MapCopySelection, MapPasteDestination } from '../../utils/workspace-map-copy'

export type DiscoveryMenuDestination = { kind: 'existing'; id: string } | { kind: 'new' }
export type PreparedDiscoveriesEntry =
  | { kind: 'list' }
  | { kind: 'stage'; change: PreparedDiscoveryChange; destination?: DiscoveryMenuDestination }

export interface PublicationTarget {
  kind: 'system' | 'object'
  id: string
  systemId: string
}

export interface OrbitContextTarget {
  kind: 'orbit'
  id: string
  systemId: string
}

export type EntityContextTarget = PublicationTarget | OrbitContextTarget | { kind: 'route'; id: string }

export interface PublicationRequest {
  targets: readonly PublicationChangeTarget[]
  mode: PublicationMode
}

export type PublicationChangeTarget = PublicationTarget | OrbitContextTarget | { kind: 'route-object'; id: string; routeId: string }

export interface PublicationMenuRequest {
  target: EntityContextTarget
  clientPoint: { x: number; y: number }
  opener: HTMLElement | SVGElement
  source: 'map' | 'hierarchy' | 'inspector'
}

export interface ClipboardMapMenuRequest {
  target: null
  clientPoint: { x: number; y: number }
  opener: SVGElement
  source: 'map'
  clipboard: { selection: MapCopySelection | null; destination: MapPasteDestination }
}

export type MapContextMenuRequest = PublicationMenuRequest | ClipboardMapMenuRequest

export interface PublicationMenuOptions {
  /** Select the target object before opening its context menu. */
  selectObjectForContext?: boolean
}

/** Read-only menu view whose focus return is revalidated by the page-scoped owner. */
export interface PublicationMenuView extends PublicationMenuRequest {
  restoreFocus(closingContent: Element | null): Promise<void>
}

export interface ClipboardMapMenuView extends ClipboardMapMenuRequest {
  restoreFocus(closingContent: Element | null): Promise<void>
}

export interface PublicationMenuLease {
  close(): void
  isPreparingSelectionFor(objectId: string | null): boolean
}
