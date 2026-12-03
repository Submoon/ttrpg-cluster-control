import { getCurrentScope, onScopeDispose, ref } from 'vue'
import type { PlayerClusterDocument } from '../domain/player-projection'
import { PlayerDocumentError, serializePlayerJson } from '../domain/player-codec'
import { playerClusterHasPublicFeatures, type CurrentPlayerMapScene } from '../domain/player-scene'
import { rasterizeMapSvg, type MapImageFormat, type MapImagePalette } from '../utils/map-image-export'
import type { MapImageScope } from '../utils/map-image-scope'
import { downloadBlob, exportFileName } from '../utils/browser-download'
import { serializeContinuousPlayerMapImage, type ContinuousPlayerImageScope } from '../utils/continuous-player-image-export'
import { exportPlayerMapImage } from '../utils/player-map-image-export'
import { createPlayerShareArtifact, PlayerShareLinkError } from '../utils/player-share-link'

interface PlayerExportContext {
  document: PlayerClusterDocument
  /** Rechecks the caller's captured document and map context after asynchronous work. */
  isCurrent: () => boolean
}

interface PreparedPlayerExport extends PlayerExportContext {
  scene: CurrentPlayerMapScene | null
  /** Receives the exact public document when this request successfully generates a link. */
  recordPlayerLink?: (document: PlayerClusterDocument) => void
}

interface PreparedScopedPlayerImage extends PlayerExportContext {
  image: ContinuousPlayerImageScope | null
}

interface PlayerFileExportsOptions {
  /** Prepares one public document and the current scene after any caller-owned preflight. */
  prepare: (kind: 'file' | 'link') => Promise<PreparedPlayerExport | null>
  /** Captures the requested scope from the mounted public map. */
  prepareImage?: (scope: MapImageScope) => PreparedScopedPlayerImage | null | Promise<PreparedScopedPlayerImage | null>
  /** Announces that a current player link is ready for use. */
  onPlayerLinkReady?: () => void
  /** Announces that the current player link was copied successfully. */
  onPlayerLinkCopied?: () => void
}

export type PlayerLinkGenerationResult =
  | { status: 'ready'; url: string }
  | { status: 'error'; message: string; fallback: boolean }
  | { status: 'cancelled' }

const GENERIC_EXPORT_ERROR = 'The player export could not be completed.'
const COPY_PLAYER_LINK_ERROR = 'Copy failed. The link remains available to select and copy manually, or retry.'
const PLAYER_LINK_JSON_FALLBACK = 'Export player JSON to share this snapshot.'
const SYSTEM_NOT_REVEALED_ERROR = 'The current Zone is not revealed for player image export.'
const EMPTY_IMAGE_ERROR = 'This player map has no public features to export as an image.'

/**
 * Owns player-file action status and cancels stale async work when a newer action or scope wins.
 * Browser APIs are used only from invoked download, share, and clipboard actions, never during setup or SSR.
 */
export function usePlayerFileExports({ prepare, prepareImage, onPlayerLinkReady, onPlayerLinkCopied }: PlayerFileExportsOptions) {
  const playerExportError = ref('')
  const generatedPlayerUrl = ref('')
  const playerLinkBusy = ref(false)
  const playerLinkStatus = ref('')
  let operation = 0
  let playerLinkAbort: AbortController | null = null
  let copyAttempt = 0
  let artifactIdentity = 0
  let disposed = false

  function isCurrent(activeOperation: number, prepared?: PlayerExportContext | null): boolean {
    return !disposed
      && operation === activeOperation
      && (prepared === undefined || prepared === null || prepared.isCurrent())
  }

  function isOperationActive(activeOperation: number): boolean {
    return !disposed && operation === activeOperation
  }

  function publishError(activeOperation: number, error: unknown, prepared?: PlayerExportContext | null): void {
    if (!isCurrent(activeOperation, prepared)) return
    playerExportError.value = error instanceof PlayerDocumentError ? error.message : GENERIC_EXPORT_ERROR
  }

  function publishFixedError(
    activeOperation: number,
    message: string,
    prepared: PlayerExportContext,
  ): void {
    if (!isCurrent(activeOperation, prepared)) return
    playerExportError.value = message
  }

  function sceneHasPublicFeatures(scene: CurrentPlayerMapScene): boolean {
    return scene.kind === 'jump-cluster'
      ? playerClusterHasPublicFeatures(scene.document)
      : scene.zone.map.objects.length > 0 || scene.zone.annotations.length > 0
  }

  function startExport(): number {
    playerLinkAbort?.abort()
    playerLinkAbort = null
    playerLinkBusy.value = false
    playerLinkStatus.value = ''
    playerExportError.value = ''
    return ++operation
  }

  function sceneFileName(
    document: PlayerClusterDocument,
    scene: CurrentPlayerMapScene,
    format: MapImageFormat,
  ): string {
    const isSystem = scene.kind === 'star-system'
    const publicName = isSystem ? scene.zone.label : document.title
    const kind = isSystem ? 'star-system' : 'jump-cluster'
    return exportFileName(`${publicName}-player`, kind, format)
  }

  async function downloadPlayerJson(): Promise<void> {
    if (disposed) return
    const activeOperation = startExport()
    let prepared: PreparedPlayerExport | null = null
    try {
      prepared = await prepare('file')
      if (!isCurrent(activeOperation, prepared) || !prepared) return

      const json = serializePlayerJson(prepared.document)
      if (!isCurrent(activeOperation, prepared)) return
      const blob = new Blob([json], { type: 'application/json' })
      if (!isCurrent(activeOperation, prepared)) return
      downloadBlob(exportFileName(`${prepared.document.title}-player`, 'jump-cluster'), blob)
    } catch (error) {
      publishError(activeOperation, error, prepared)
    }
  }

  async function downloadPlayerImage(format: MapImageFormat, palette: MapImagePalette, scope?: MapImageScope): Promise<void> {
    if (disposed) return
    if (scope && prepareImage) {
      await downloadScopedImage(format, palette, () => prepareImage(scope))
      return
    }
    const activeOperation = startExport()
    let prepared: PreparedPlayerExport | null = null
    try {
      prepared = await prepare('file')
      if (!isCurrent(activeOperation, prepared) || !prepared) return
      if (!prepared.scene) {
        publishFixedError(activeOperation, SYSTEM_NOT_REVEALED_ERROR, prepared)
        return
      }
      if (!sceneHasPublicFeatures(prepared.scene)) {
        publishFixedError(activeOperation, EMPTY_IMAGE_ERROR, prepared)
        return
      }

      const blob = await exportPlayerMapImage({
        scene: prepared.scene,
        format,
        palette,
        isCurrent: () => isCurrent(activeOperation, prepared),
      })
      if (!isCurrent(activeOperation, prepared) || !blob) return
      const filename = sceneFileName(prepared.document, prepared.scene, format)
      if (!isCurrent(activeOperation, prepared)) return
      downloadBlob(filename, blob)
    } catch (error) {
      publishError(activeOperation, error, prepared)
    }
  }

  async function downloadScopedImage(
    format: MapImageFormat,
    palette: MapImagePalette,
    capture: () => ReturnType<NonNullable<PlayerFileExportsOptions['prepareImage']>>,
  ): Promise<void> {
    const activeOperation = startExport()
    let prepared: PreparedScopedPlayerImage | null = null
    try {
      prepared = await capture()
      if (!prepared || !isCurrent(activeOperation, prepared)) return
      const { document, image } = prepared
      if (!image) {
        publishFixedError(activeOperation, SYSTEM_NOT_REVEALED_ERROR, prepared)
        return
      }
      const selectedZone = image.scope === 'system' ? document.systems.find(system => system.id === image.systemId) : null
      if (!playerClusterHasPublicFeatures(document)) {
        publishFixedError(activeOperation, EMPTY_IMAGE_ERROR, prepared)
        return
      }

      const scene = serializeContinuousPlayerMapImage(document, image, palette)
      const svg = new Blob([scene.svg], { type: 'image/svg+xml;charset=utf-8' })
      if (!isCurrent(activeOperation, prepared)) return
      const blob = format === 'svg' ? svg : await rasterizeMapSvg(svg, scene.width, scene.height)
      if (!isCurrent(activeOperation, prepared)) return

      const name = selectedZone?.label ?? document.title
      const suffix = image.scope === 'viewport' ? '-player-viewport' : '-player'
      const filename = exportFileName(name + suffix, image.scope === 'system' ? 'star-system' : 'jump-cluster', format)
      downloadBlob(filename, blob)
    } catch (error) {
      publishError(activeOperation, error, prepared)
    }
  }

  async function generatePlayerLink(readerUrl: string): Promise<PlayerLinkGenerationResult> {
    if (disposed) return { status: 'cancelled' }
    const activeOperation = startExport()
    const abortController = new AbortController()
    playerLinkAbort = abortController
    generatedPlayerUrl.value = ''
    artifactIdentity += 1
    copyAttempt += 1
    playerLinkBusy.value = true
    let prepared: PreparedPlayerExport | null = null

    try {
      prepared = await prepare('link')
      if (!isCurrent(activeOperation, prepared) || !prepared) return { status: 'cancelled' }

      const { url, document } = await createPlayerShareArtifact(prepared.document, readerUrl, { signal: abortController.signal })
      if (!isCurrent(activeOperation, prepared) || abortController.signal.aborted) return { status: 'cancelled' }

      generatedPlayerUrl.value = url
      artifactIdentity += 1
      try {
        if (isCurrent(activeOperation, prepared)) prepared.recordPlayerLink?.(document)
      } catch {
        // A comparison reference failure must leave the generated link available.
      }
      try {
        onPlayerLinkReady?.()
      } catch {
        // A success observer must not invalidate a generated link.
      }
      return { status: 'ready', url }
    } catch (error) {
      if (!isCurrent(activeOperation, prepared)) return { status: 'cancelled' }
      if (error instanceof PlayerShareLinkError) {
        playerExportError.value = error.message
        const fallback = error.code === 'too-large' || error.code === 'unavailable'
        if (fallback) {
          playerLinkStatus.value = PLAYER_LINK_JSON_FALLBACK
        }
        return { status: 'error', message: error.message, fallback }
      } else {
        publishError(activeOperation, error, prepared)
        return {
          status: 'error',
          message: error instanceof PlayerDocumentError ? error.message : GENERIC_EXPORT_ERROR,
          fallback: false,
        }
      }
    } finally {
      if (isOperationActive(activeOperation)) {
        playerLinkBusy.value = false
        if (playerLinkAbort === abortController) playerLinkAbort = null
      }
    }
  }

  async function copyPlayerLink(): Promise<void> {
    if (disposed || playerLinkBusy.value || !generatedPlayerUrl.value) return
    const activeAttempt = ++copyAttempt
    const activeArtifact = artifactIdentity
    const url = generatedPlayerUrl.value
    const isCurrentCopy = (): boolean => !disposed
      && copyAttempt === activeAttempt
      && artifactIdentity === activeArtifact
      && generatedPlayerUrl.value === url

    playerExportError.value = ''
    playerLinkStatus.value = ''
    try {
      if (typeof navigator === 'undefined' || typeof navigator.clipboard?.writeText !== 'function') {
        throw new Error('Clipboard unavailable.')
      }
      await navigator.clipboard.writeText(url)
      if (isCurrentCopy()) {
        try {
          onPlayerLinkCopied?.()
        } catch {
          // A success observer must not turn a completed clipboard write into a failure.
        }
      }
    } catch {
      if (isCurrentCopy()) {
        playerLinkStatus.value = COPY_PLAYER_LINK_ERROR
      }
    }
  }

  function dispose(): void {
    disposed = true
    operation += 1
    playerLinkAbort?.abort()
    playerLinkAbort = null
    playerLinkBusy.value = false
    copyAttempt += 1
  }

  if (getCurrentScope()) onScopeDispose(dispose)

  return {
    playerExportError,
    generatedPlayerUrl,
    playerLinkBusy,
    playerLinkStatus,
    downloadPlayerJson,
    downloadPlayerImage,
    downloadScopedImage,
    generatePlayerLink,
    copyPlayerLink,
    dispose,
  }
}
