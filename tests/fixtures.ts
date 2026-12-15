import {
  test as playwrightTest,
  expect,
  type BrowserContext,
  type Locator,
  type Page,
  type WorkerInfo,
} from '@playwright/test'
import { acquirePreviewCookies, type PreviewCookie } from './vercel-preview-auth'
import type { JumpClusterExport } from '../domain/workspace'
import {
  importCampaignWorkspace,
  openImportedCampaignWorkspace,
} from './scenarios/campaign-workspace'
import { releaseMapExportBlobs } from './helpers'

export { expect, type Locator, type Page }

type PreviewWorkerFixtures = {
  previewCookies: PreviewCookie[]
}

/**
 * Shared browser test fixture. Preview cookies are requested only by the remote browser project;
 * context creation remains lazy, so pure tests do not launch a browser or request authentication.
 */
type PageFixtures = {
  /**
   * The map tool guide starts shown for a new browser. Journeys start with it collapsed so map framing and hit
   * targets match the rest of the suite; the tool guide journey opts in.
   */
  toolGuide: 'shown' | 'hidden'
}

export const test = playwrightTest.extend<PageFixtures, PreviewWorkerFixtures>({
  toolGuide: ['hidden', { option: true }],
  previewCookies: [async (
    // Playwright requires this worker fixture's empty dependency map to be destructured.
    // eslint-disable-next-line no-empty-pattern
    {}, use, workerInfo,
  ) => {
    const previewURL = workerInfo.project.name === 'browser'
      ? process.env.PLAYWRIGHT_PRODUCTION_URL
      : undefined
    const cookies = await acquirePreviewCookies(
      previewURL,
      previewURL ? process.env.VERCEL_AUTOMATION_BYPASS_SECRET : undefined,
    )
    await use(cookies)
  }, { scope: 'worker' }],
  context: async ({ context, previewCookies }, use) => {
    if (previewCookies.length) await context.addCookies(previewCookies)
    await use(context)
  },
  page: async ({ page, toolGuide }, use) => {
    // Applies only when the stored display preferences do not already choose, so a reload keeps the user's choice.
    await page.addInitScript((state) => {
      const key = 'ttrpg-cluster-control:warden-display'
      try {
        const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
        const preferences = stored !== null && typeof stored === 'object' ? stored : {}
        if (!('toolGuide' in preferences)) localStorage.setItem(key, JSON.stringify({ ...preferences, toolGuide: state }))
      } catch {
        // The app falls back to its defaults when storage is unavailable.
      }
    }, toolGuide)
    try {
      await use(page)
    } finally {
      await releaseMapExportBlobs(page)
    }
  },
})

type CampaignPreparation = 'public-import' | 'prepared-snapshot'
type CampaignViewport = { width: number; height: number } | undefined
type CampaignFixtures = {
  campaignPreparation: CampaignPreparation
  campaignViewport: CampaignViewport
  campaignWorkspacePage: Page
}
type CampaignWorkerFixtures = {
  campaignInput: JumpClusterExport | undefined
  campaignSnapshotProvider: () => Promise<Awaited<ReturnType<BrowserContext['storageState']>>>
}

function projectBaseURL(workerInfo: WorkerInfo): string {
  const baseURL = workerInfo.project.use.baseURL
  if (typeof baseURL !== 'string') {
    throw new Error('Campaign workspace preparation requires a configured Playwright baseURL.')
  }
  return baseURL
}

/**
 * Baseline route scenarios can opt into a per-worker immutable IndexedDB snapshot while each
 * test still receives its own context and reopens the public app before running.
 */
export const campaignTest = test.extend<CampaignFixtures, CampaignWorkerFixtures>({
  campaignPreparation: ['public-import', { option: true }],
  campaignViewport: [undefined, { option: true }],
  campaignInput: [undefined, { scope: 'worker', option: true }],
  campaignSnapshotProvider: [async ({ browser, previewCookies, campaignInput }, use, workerInfo) => {
    let snapshot: Promise<Awaited<ReturnType<BrowserContext['storageState']>>> | undefined
    const provideSnapshot = () => {
      snapshot ??= (async () => {
        const context = await browser.newContext({ baseURL: projectBaseURL(workerInfo) })
        try {
          if (previewCookies.length) await context.addCookies(previewCookies)
          await importCampaignWorkspace(await context.newPage(), campaignInput)
          return await context.storageState({ indexedDB: true })
        } finally {
          await context.close()
        }
      })()
      return snapshot
    }
    await use(provideSnapshot)
  }, { scope: 'worker' }],
  storageState: async ({ storageState, campaignPreparation, campaignSnapshotProvider }, use) => {
    if (campaignPreparation === 'prepared-snapshot') {
      await use(structuredClone(await campaignSnapshotProvider()))
      return
    }
    await use(storageState)
  },
  campaignWorkspacePage: async ({ page, campaignPreparation, campaignViewport, campaignInput }, use) => {
    if (campaignPreparation === 'prepared-snapshot') {
      await openImportedCampaignWorkspace(page, campaignViewport)
    } else {
      await importCampaignWorkspace(page, campaignInput, campaignViewport)
    }
    await use(page)
  },
})

/**
 * Prepare the public import during worker setup, before a prepared scenario's test budget starts.
 * Every test still receives a cloned snapshot in its own fresh browser context.
 */
export const preparedCampaignTest = campaignTest.extend({
  campaignPreparation: 'prepared-snapshot',
  campaignSnapshotProvider: [async ({ campaignSnapshotProvider }, use) => {
    await campaignSnapshotProvider()
    await use(campaignSnapshotProvider)
  }, { scope: 'worker' }],
})
