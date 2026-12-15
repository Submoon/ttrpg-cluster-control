import type { SystemObject } from '../domain/workspace'
import { catalogueSubtypeLabel } from './catalogue-labels'
import { publicationPresentation } from './publication-presentation'

/** Warden-only hover details; visibility is the object's configured publication setting. */
export function wardenObjectTooltip(object: Pick<SystemObject, 'name' | 'family' | 'subtype' | 'publication'>): string {
  return `Name: ${object.name}\nType: ${catalogueSubtypeLabel(object)}\nVisibility: ${publicationPresentation(object.publication).label}`
}
