/**
 * Stable public domain facade; implementation modules import focused peers directly to avoid facade cycles.
 */
export {
  catalogueTypes,
  customFieldApplicabilityTargetKey,
  defaultObjectFieldSettings,
  nativePlayerFieldIds,
} from './workspace-model'
export type {
  Point,
  SystemFrameInsets,
  CatalogueSubtype,
  CatalogueObject,
  CataloguePlacement,
  RouteContents,
  RouteObject,
  RouteObjectPlacement,
  ObjectFamily,
  CustomFieldType,
  CustomFieldValue,
  NativePlayerFieldId,
  CustomFieldApplicabilityTarget,
  CustomFieldDefinition,
  ObjectFieldSettings,
  ObjectPlacement,
  SystemObject,
  OrbitRadii,
  Orbit,
  JumpRouteEndpoint,
  JumpRoute,
  JumpRouteInput,
  StarSystem,
  PublicationMode,
  ChartDetailsChanges,
  JumpCluster,
  JumpPointReference,
  LocalWorkspace,
  ExportedLayout,
  JumpClusterExport,
  StarSystemExport,
  JsonImportSummary,
  PreparedJsonImport,
  SystemObjectChanges,
  MapDeletionTarget,
  MapDeletionPlan,
} from './workspace-model'

export {
  updateNativeFieldOptions,
  addCustomFieldDefinition,
  isCustomFieldApplicableToObject,
  updateCustomFieldApplicability,
  renameCustomFieldDefinition,
  updateCustomFieldOptions,
  isCustomFieldValueCompatible,
  updateCustomFieldType,
  removeCustomFieldDefinition,
  updateFieldPlayerSharing,
} from './workspace-fields'
export {
  initialSystemPlacement,
  createSystemObject,
  updateSystemObject,
} from './workspace-system-objects'
export {
  createLocalWorkspace,
  addStarSystem,
  defaultZonePublication,
  defaultJumpRoutePlayerShared,
  replaceWorkspaceSystem,
  jumpPointsInCluster,
  createJumpRoute,
  updateJumpRoute,
  renameLocalWorkspace,
  updateChartDetails,
} from './workspace-cluster'
export { planMapEntityDeletion } from './workspace-deletion'
export { resolveSystemObjectBranch } from './workspace-object-branch'
export type { SystemObjectBranch } from './workspace-object-branch'
export { fromNormalizedMapPoint, toNormalizedMapPoint } from './workspace-map-coordinates'
export {
  applySystemObjectTransfer,
  prepareSystemObjectTransfer,
  prepareCatalogueObjectTransfer,
  resolveCatalogueObjectHistoryTarget,
  type CatalogueObjectTransferRequest,
  type CatalogueObjectTransferReview,
  type CatalogueTransferLanding,
  type CatalogueTransferSource,
  resolveSystemObjectHistoryTarget,
} from './workspace-transfer'
export type {
  SystemObjectTransferPlacement,
  SystemObjectTransferRequest,
  SystemObjectTransferReview,
  SystemObjectTransferRouteAttachment,
  SystemObjectTransferStationLink,
} from './workspace-transfer'
export { moveUnresolvedExitTarget } from './workspace-exit-placement'
export { setWorkspaceSystemFrame, workspaceSystemFrame } from './workspace-system-frames'
export {
  createOrbit,
  defaultOrbitRadius,
  minimumOrbitRadius,
  canPlaceObjectInOrbit,
  moveOrbit,
  moveOrbitCenter,
  detachOrbit,
  normalizeOrbitRotation,
} from './workspace-orbits'
export { captureEffectiveObjectAngles, defaultObjectOrbitAngle, updateWorkspaceObject } from './workspace-placement'
export { isLocalWorkspace, restoreLocalWorkspace } from './workspace-schema'
export { isPublicationMode } from './workspace-validation'
export { isMarkerColor } from './marker-color'
export { exportJumpCluster, exportStarSystem } from './workspace-codec'
export { prepareJsonImport } from './workspace-json-import'
export { restoreJumpClusterBackup } from './workspace-json-import'
export { projectPlayerCluster } from './player-projection'
export {
  PlayerDocumentError,
  parsePlayerJson,
  restorePlayerDocument,
  serializePlayerJson,
} from './player-codec'
export type { PlayerDocumentErrorCode } from './player-codec'
export type {
  PlayerSystemMarker,
  PlayerClusterDocument,
  PlayerSystemDocument,
  PlayerObjectMarker,
  PlayerFieldValue,
  PlayerOrbit,
  PlayerRoute,
} from './player-projection'
export {
  routeContentsFor,
  createWorkspaceRouteObject,
  updateWorkspaceRouteObject,
  type RouteLanding,
  catalogueBranches,
} from './workspace-route-objects'
