import { expect, test } from '@playwright/test'
import { createLocalWorkspace, projectPlayerCluster, updateChartDetails } from '../domain/workspace'
import type { PlayerClusterDocument } from '../domain/player-projection'
import type { CurrentPlayerMapScene } from '../domain/player-scene'
import { usePlayerFileExports } from '../composables/usePlayerFileExports'
import { decodePlayerShareFragment } from '../utils/player-share-link'

interface PreparedPlayerExport {
  document: PlayerClusterDocument
  scene: CurrentPlayerMapScene | null
  isCurrent: () => boolean
}

function publicPlayerDocument(): PlayerClusterDocument {
  const workspace = createLocalWorkspace('Private Lantern Reach', 'Public Vesper')
  const system = workspace.cluster.systems[0]!
  const publishedWorkspace = updateChartDetails(workspace, system.id, {
    clusterName: workspace.cluster.name,
    systemName: system.name,
    playerTitle: 'Pilgrim Reach',
    publication: 'revealed',
  })
  return projectPlayerCluster(publishedWorkspace)
}

function preparedExport(
  document: PlayerClusterDocument,
  isCurrent: () => boolean = () => true,
): PreparedPlayerExport {
  return {
    document,
    scene: { kind: 'jump-cluster', document },
    isCurrent,
  }
}

async function withDownloadBoundary(
  run: (downloads: Array<{ filename: string; blob: Blob }>) => Promise<void>,
): Promise<void> {
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const createUrlDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
  const revokeUrlDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL')
  const downloads: Array<{ filename: string; blob: Blob }> = []

  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: (blob: Blob) => {
      downloads.push({ filename: '', blob })
      return 'blob:player-share-action-test'
    },
  })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => undefined })
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => {
        const link = {
          href: '',
          download: '',
          click() { downloads[downloads.length - 1]!.filename = this.download },
          remove: () => undefined,
        }
        return link as unknown as HTMLAnchorElement
      },
      body: { append: () => undefined },
    } as unknown as Document,
  })
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      setTimeout: (callback: TimerHandler) => {
        if (typeof callback === 'function') callback()
        return 0
      },
    } as unknown as Window,
  })

  try {
    await run(downloads)
  } finally {
    if (documentDescriptor) Object.defineProperty(globalThis, 'document', documentDescriptor)
    else Reflect.deleteProperty(globalThis, 'document')
    if (windowDescriptor) Object.defineProperty(globalThis, 'window', windowDescriptor)
    else Reflect.deleteProperty(globalThis, 'window')
    if (createUrlDescriptor) Object.defineProperty(URL, 'createObjectURL', createUrlDescriptor)
    else Reflect.deleteProperty(URL, 'createObjectURL')
    if (revokeUrlDescriptor) Object.defineProperty(URL, 'revokeObjectURL', revokeUrlDescriptor)
    else Reflect.deleteProperty(URL, 'revokeObjectURL')
  }
}

async function withGatedNativeCompression(
  run: (gate: { started: Promise<void>; release: () => void }) => Promise<void>,
): Promise<void> {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'CompressionStream')
  const NativeCompressionStream = globalThis.CompressionStream
  if (typeof NativeCompressionStream !== 'function') {
    throw new Error('The native CompressionStream API is required for this test.')
  }

  let releaseOutput!: () => void
  const outputGate = new Promise<void>(resolve => { releaseOutput = resolve })
  let signalStarted!: () => void
  const started = new Promise<void>(resolve => { signalStarted = resolve })
  let didSignalStart = false

  function GatedCompressionStream(format: CompressionFormat) {
    const native = new NativeCompressionStream(format)
    const readable = native.readable.pipeThrough(new TransformStream({
      async transform(chunk, controller) {
        if (!didSignalStart) {
          didSignalStart = true
          signalStarted()
        }
        await outputGate
        controller.enqueue(chunk)
      },
    }))
    return { readable, writable: native.writable }
  }

  Object.defineProperty(globalThis, 'CompressionStream', {
    configurable: true,
    writable: true,
    value: GatedCompressionStream,
  })

  try {
    await run({ started, release: releaseOutput })
  } finally {
    releaseOutput()
    if (descriptor) Object.defineProperty(globalThis, 'CompressionStream', descriptor)
    else Reflect.deleteProperty(globalThis, 'CompressionStream')
  }
}

test('a declined preflight leaves player link state empty @pure', async () => {
  const owner = usePlayerFileExports({ prepare: async () => null })
  try {
    const result = await owner.generatePlayerLink('https://reader.example.test/player')
    expect(result).toEqual({ status: 'cancelled' })
    expect(owner.generatedPlayerUrl.value).toBe('')
    expect(owner.playerLinkBusy.value).toBe(false)
    expect(owner.playerLinkStatus.value).toBe('')
    expect(owner.playerExportError.value).toBe('')
  } finally {
    owner.dispose()
  }
})

test('successful player link actions notify each current success without inline status copy @pure', async () => {
  const document = publicPlayerDocument()
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const copiedUrls: string[] = []
  const references: PlayerClusterDocument[] = []
  let readyNotifications = 0
  let copiedNotifications = 0
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async (url: string) => { copiedUrls.push(url) } } },
  })
  const owner = usePlayerFileExports({
    prepare: async () => ({
      ...preparedExport(document),
      recordPlayerLink: encoded => references.push(encoded),
    }),
    onPlayerLinkReady: () => { readyNotifications += 1 },
    onPlayerLinkCopied: () => { copiedNotifications += 1 },
  })

  try {
    const result = await owner.generatePlayerLink('https://reader.example.test/player')
    expect(result).toEqual({ status: 'ready', url: owner.generatedPlayerUrl.value })
    expect(owner.generatedPlayerUrl.value).not.toBe('')
    expect(owner.playerLinkStatus.value).toBe('')
    expect(readyNotifications).toBe(1)

    await owner.generatePlayerLink('https://reader.example.test/player')
    expect(owner.playerLinkStatus.value).toBe('')
    expect(readyNotifications).toBe(2)

    await owner.copyPlayerLink()
    await owner.copyPlayerLink()
    expect(copiedUrls).toEqual([owner.generatedPlayerUrl.value, owner.generatedPlayerUrl.value])
    expect(copiedNotifications).toBe(2)
    expect(references).toEqual([document, document])
    expect(owner.playerLinkStatus.value).toBe('')
  } finally {
    owner.dispose()
    if (navigatorDescriptor) Object.defineProperty(globalThis, 'navigator', navigatorDescriptor)
    else Reflect.deleteProperty(globalThis, 'navigator')
  }
})

test('a generated link records the exact encoded document after a public rename @pure', async () => {
  const document = publicPlayerDocument()
  const records: PlayerClusterDocument[] = []
  let latest = document
  const owner = usePlayerFileExports({
    prepare: async () => ({
      ...preparedExport(latest),
      recordPlayerLink: (encoded: PlayerClusterDocument) => records.push(encoded),
    }),
  })

  try {
    const first = await owner.generatePlayerLink('https://reader.example.test/player')
    const original = document.systems[0]!
    if (original.disclosure !== 'revealed') throw new Error('The initial Zone must be revealed.')
    latest = {
      ...document,
      systems: [{ ...original, label: 'Vesper Arrival', position: { ...original.position, y: -0 } }],
    }
    const second = await owner.generatePlayerLink('https://reader.example.test/player')
    if (first.status !== 'ready' || second.status !== 'ready') throw new Error('Expected two player links.')
    const before = await decodePlayerShareFragment(new URL(first.url).hash)
    const after = await decodePlayerShareFragment(new URL(second.url).hash)
    expect(before.systems[0]?.label).toBe('Public Vesper')
    expect(after.systems[0]?.label).toBe('Vesper Arrival')
    expect(after.systems[0]?.position.y).toBe(0)
    expect(records).toEqual([before, after])

    const failed = await owner.generatePlayerLink('invalid-reader-url')
    expect(failed.status).toBe('error')
    expect(records).toEqual([before, after])
  } finally {
    owner.dispose()
  }
})

test('a newer JSON export aborts pending native link compression and clears busy state @pure', async () => {
  const document = publicPlayerDocument()
  await withDownloadBoundary(async (downloads) => {
    await withGatedNativeCompression(async (gate) => {
      let prepareCount = 0
      let recorded = 0
      const owner = usePlayerFileExports({
        prepare: async () => {
          prepareCount += 1
          return {
            ...preparedExport(document),
            recordPlayerLink: () => { recorded += 1 },
          }
        },
      })
      try {
        const linkAction = owner.generatePlayerLink('https://reader.example.test/player')
        await gate.started
        expect(owner.playerLinkBusy.value).toBe(true)
        expect(owner.generatedPlayerUrl.value).toBe('')

        await owner.downloadPlayerJson()
        expect(owner.playerLinkBusy.value).toBe(false)
        expect(downloads).toHaveLength(1)
        expect(prepareCount).toBe(2)

        expect(await linkAction).toEqual({ status: 'cancelled' })
        expect(recorded).toBe(0)
        expect(owner.generatedPlayerUrl.value).toBe('')
        expect(owner.playerLinkStatus.value).toBe('')
        expect(owner.playerExportError.value).toBe('')
      } finally {
        owner.dispose()
      }
    })
  })
})

test('a replaced workspace cannot receive a URL or reference from pending link compression @pure', async () => {
  const document = publicPlayerDocument()
  await withGatedNativeCompression(async (gate) => {
    const workspace = { id: 'initial', reference: publicPlayerDocument() }
    let active = workspace
    const owner = usePlayerFileExports({
      prepare: async () => {
        const initial = active
        return {
          ...preparedExport(document, () => active === initial),
          recordPlayerLink: encoded => { active.reference = encoded },
        }
      },
    })
    try {
      const linkAction = owner.generatePlayerLink('https://reader.example.test/player')
      await gate.started
      expect(owner.playerLinkBusy.value).toBe(true)

      const restoredReference = { ...document, title: 'Restored campaign' }
      active = { id: 'restored', reference: restoredReference }
      gate.release()
      expect(await linkAction).toEqual({ status: 'cancelled' })
      expect(active.reference).toBe(restoredReference)
      expect(owner.generatedPlayerUrl.value).toBe('')
      expect(owner.playerLinkBusy.value).toBe(false)
      expect(owner.playerLinkStatus.value).toBe('')
      expect(owner.playerExportError.value).toBe('')
    } finally {
      owner.dispose()
    }
  })
})
