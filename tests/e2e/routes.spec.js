import { test, expect, paths } from './fixtures.js'

const MATTHEW_3_1 = 'In those days, John the Baptizer came'
const NOT_FOUND_HEADING = "We couldn't find that page"

const pathOf = (page) => {
  const u = new URL(page.url())
  return u.pathname + u.search + u.hash
}

test('direct verse load renders the verse @prod', async ({ page }) => {
  const response = await page.goto('/matthew/3/1')
  expect(response.status()).toBe(200)
  await expect(page.locator('meta[property="og:description"]'))
    .toHaveAttribute('content', /^Matthew 3:1 \(WEB\):/)
  await expect(page.locator('main')).toContainText(MATTHEW_3_1)
  await expect(page.locator('#filter-book')).toHaveValue('Matthew')
  await expect(page.locator('#filter-chapter')).toHaveValue('3')
  await expect(page.locator('#filter-verse')).toHaveValue('1')
  await expect(page).toHaveTitle('Matthew 3:1 on FindJes.us')
})

test('refresh keeps the verse and URL @prod', async ({ page }) => {
  await page.goto('/matthew/3/1')
  await expect(page.locator('main')).toContainText(MATTHEW_3_1)
  await page.reload()
  await expect(page.locator('main')).toContainText(MATTHEW_3_1)
  expect(pathOf(page)).toBe('/matthew/3/1')
})

test('non-canonical forms redirect to the canonical URL', async ({ page }) => {
  const bookWrongSlash = paths.book('matthew').endsWith('/') ? '/matthew' : '/matthew/'
  const cases = [
    ['/Matthew/03/01/', '/matthew/3/1'],
    ['/About', '/about'],
    ['/MATTHEW/3', paths.chapter('matthew', 3)],
    [bookWrongSlash, paths.book('matthew')],
  ]
  for (const [from, to] of cases) {
    await page.goto(from)
    await expect.poll(() => pathOf(page), { message: from }).toBe(to)
  }
  await expect(page.locator('#filter-book')).toHaveValue('Matthew')
})

test('legacy query URLs redirect', async ({ page }) => {
  const cases = [
    ['/?page=themes', '/themes'],
    ['/?book=Matthew', paths.book('matthew')],
    ['/?book=Matthew&chapter=3&verse=1', '/matthew/3/1'],
    ['/?topic=love', '/?q=love'],
  ]
  for (const [from, to] of cases) {
    await page.goto(from)
    await expect.poll(() => pathOf(page), { message: from }).toBe(to)
  }
})

test('real references not in the collection redirect silently @prod', async ({ page }) => {
  const cases = [
    ['/matthew/1/1', paths.book('matthew')],
    ['/luke/17/36', paths.chapter('luke', 17)],
    ['/acts/2/1', paths.book('acts')],
    ['/genesis/1/1', '/'],
    ['/matthew/1/1?utm_source=t#x', `${paths.book('matthew')}?utm_source=t#x`],
  ]
  for (const [from, to] of cases) {
    await page.goto(from)
    await expect.poll(() => pathOf(page), { message: from }).toBe(to)
    await expect(page.locator('main h2').first()).toBeVisible()
    await expect(page.getByText(NOT_FOUND_HEADING)).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText(/page not found|isn't in this collection/i)
    await expect(page).not.toHaveTitle(/not found/i)
  }

  await page.goto('/about')
  await page.goto('/matthew/1/1')
  await expect.poll(() => pathOf(page)).toBe(paths.book('matthew'))
  await page.goBack()
  await expect.poll(() => pathOf(page)).toBe('/about')
})

test('malformed paths show the friendly 404 view @prod', async ({ page }) => {
  const malformed = [
    '/matthew/3/99', '/matthew/29/1', '/matthew/abc', '/matthew/3/1/extra',
    '/notabook/1/1', '/foo', '/about/x', '/foo.html',
  ]
  for (const path of malformed) {
    const response = await page.goto(path)
    expect(response.status(), path).toBe(404)
    const view = page.locator('main section')
    await expect(view.getByRole('heading', { name: NOT_FOUND_HEADING })).toBeVisible()
    await expect(view).toContainText(path)
    const links = view.locator('a')
    await expect(links).toHaveCount(1)
    await expect(links).toHaveAttribute('href', '/')
    await expect(links).toHaveText('Go to homepage')
    await expect(page.locator('a[href*="biblegateway.com"]')).toHaveCount(0)
    await expect(page.locator('main')).not.toContainText(/biblegateway|collection/i)
    expect(pathOf(page), path).toBe(path)
  }
})

test('404 view, About and shells render without waiting for a slow web.json', async ({ page }) => {
  let release
  const gate = new Promise((r) => { release = r })
  await page.route('**/web.json', async (route) => {
    await gate
    await route.continue().catch(() => {})
  })

  await page.goto('/matthew/3/1', { waitUntil: 'commit' })
  await expect(page.locator('[data-shell]')).toContainText(MATTHEW_3_1)
  const headerBefore = await page.locator('header').boundingBox()
  await page.waitForFunction(() => document.querySelector('#app')?.__vue_app__)
  await expect(page.locator('[data-shell]')).toContainText(MATTHEW_3_1)
  await expect(page.getByText('Loading passages')).toHaveCount(0)
  expect(await page.locator('header').boundingBox()).toEqual(headerBefore)
  release()
  await expect(page.locator('#filter-verse')).toHaveValue('1')
  expect(await page.locator('header').boundingBox()).toEqual(headerBefore)
  await page.unrouteAll({ behavior: 'ignoreErrors' })

  await page.route('**/web.json', (route) => setTimeout(() => route.continue().catch(() => {}), 4000))
  await page.goto('/foo')
  await expect(page.getByRole('heading', { name: NOT_FOUND_HEADING })).toBeVisible({ timeout: 1000 })
  await expect(page.getByText('Loading passages')).toHaveCount(0)
  await page.goto('/about')
  await expect(page.getByRole('heading', { name: 'About FindJes.us' })).toBeVisible({ timeout: 1000 })
  await expect(page.getByText('Loading passages')).toHaveCount(0)
})

test('404 view and About render when web.json fails to load', async ({ page }) => {
  await page.route('**/web.json', (route) => route.abort())
  await page.goto('/matthew/3/1')
  await expect(page.locator('main .text-red-600')).toBeVisible()
  await expect(page).toHaveURL(/\/matthew\/3\/1$/)
  await page.goto('/foo')
  await expect(page.getByRole('heading', { name: NOT_FOUND_HEADING })).toBeVisible()
  await page.goto('/about')
  await expect(page.getByRole('heading', { name: 'About FindJes.us' })).toBeVisible()
})

test('Go to homepage returns home, and Back returns to the 404 view @prod', async ({ page }) => {
  await page.goto('/foo')
  await page.getByRole('link', { name: 'Go to homepage' }).click()
  await expect.poll(() => pathOf(page)).toBe('/')
  await expect(page.locator('main')).toContainText(MATTHEW_3_1)
  await page.goBack()
  await expect.poll(() => pathOf(page)).toBe('/foo')
  await expect(page.getByRole('heading', { name: NOT_FOUND_HEADING })).toBeVisible()
})

test('/about and /themes render when opened directly @prod', async ({ page }) => {
  expect((await page.goto('/about')).status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'About FindJes.us' })).toBeVisible()
  expect((await page.goto('/themes')).status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'Top Themes' })).toBeVisible()
})

test('clicking a verse link updates the URL and survives reload', async ({ page }) => {
  await page.goto(paths.chapter('matthew', 3))
  await page.locator('main sup a', { hasText: /^1$/ }).first().click()
  await expect.poll(() => pathOf(page)).toBe(paths.verse('matthew', 3, 1))
  await page.reload()
  await expect(page.locator('#filter-verse')).toHaveValue('1')
})

test('canonical book and chapter URLs return 200 without redirects @prod', async ({ page }) => {
  for (const path of [paths.book('matthew'), paths.chapter('matthew', 3)]) {
    const response = await page.goto(path)
    expect(response.status(), path).toBe(200)
    expect(response.request().redirectedFrom(), path).toBeNull()
    expect(pathOf(page)).toBe(path)
  }
})

test('shell content and header are visible without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('/matthew/3/1')
  await expect(page.locator('[data-shell] h2')).toHaveText('Matthew 3:1')
  await expect(page.locator('[data-shell]')).toContainText(MATTHEW_3_1)
  await expect(page.locator('header')).toBeVisible()
  await context.close()
})

test('.html and index.html forms canonicalize', async ({ page }) => {
  await page.goto('/matthew/3/1.html')
  await expect.poll(() => pathOf(page)).toBe('/matthew/3/1')
  await page.goto('/index.html')
  await expect.poll(() => pathOf(page)).toBe('/')
})

test('shell content is not shown under another URL while web.json loads', async ({ page }) => {
  await page.route('**/web.json', () => {})
  await page.goto(paths.chapter('matthew', 3))
  await page.waitForFunction(() => document.querySelector('#app')?.__vue_app__)
  await expect(page.locator('[data-shell]')).toBeVisible()
  await page.locator('header nav a[href="/themes"]').click()
  await page.locator('header nav a[href="/"]').click()
  await expect.poll(() => pathOf(page)).toBe('/')
  await expect(page.locator('[data-shell]')).toHaveCount(0)
  await expect(page.getByText('Loading passages')).toBeVisible()
  await page.goBack()
  await page.goBack()
  await expect.poll(() => pathOf(page)).toBe(paths.chapter('matthew', 3))
  await expect(page.locator('[data-shell]')).toHaveCount(0)
})
