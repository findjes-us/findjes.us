import { test as base, expect } from '@playwright/test'
import { bookPath, chapterPath, versePath } from '../../src/utils/routePaths.js'

export { expect }

export const paths = {
  book: (slug) => bookPath(slug),
  chapter: (slug, n) => chapterPath(slug, n),
  verse: (slug, n, v) => versePath(slug, n, v),
}

const THIRD_PARTY = [
  '**://*.googletagmanager.com/**',
  '**://*.google-analytics.com/**',
  '**://translate.google.com/**',
]

// Expected browser noise: Chromium logs every 404 document (which is how
// GitHub Pages serves redirect sources and malformed paths), and tests abort
// some requests on purpose.
const IGNORED_CONSOLE = [
  /Failed to load resource: the server responded with a status of 404/,
  /net::ERR_FAILED/,
  /net::ERR_ABORTED/,
]

export const test = base.extend({
  // Stub GA and Translate so test runs never send page views to production
  // analytics or depend on external networks.
  context: async ({ context }, use) => {
    for (const pattern of THIRD_PARTY) {
      await context.route(pattern, (route) =>
        route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
      )
    }
    await use(context)
  },

  appErrors: [
    async ({ page, baseURL }, use) => {
      const origin = new URL(baseURL).origin
      const errors = []
      page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
      page.on('console', (msg) => {
        if (msg.type() !== 'error') return
        const text = msg.text()
        if (IGNORED_CONSOLE.some((re) => re.test(text))) return
        const url = msg.location().url
        if (url && !url.startsWith(origin)) return
        errors.push(`console: ${text}`)
      })
      await use(errors)
      expect(errors, 'unexpected page or first-party console errors').toEqual([])
    },
    { auto: true },
  ],
})
