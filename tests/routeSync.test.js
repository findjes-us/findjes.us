import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRouteSync } from '../src/composables/useRouteSync.js'
import { resolveRoute } from '../src/utils/resolveRoute.js'

const data = JSON.parse(readFileSync(new URL('../web.json', import.meta.url), 'utf-8'))

function setup({ url = '/', loading = false, error = false, resolve } = {}) {
  const state = { loading, error, page: 'home' }
  const u = new URL(url, 'http://x')
  const loc = { pathname: u.pathname, search: u.search, hash: u.hash }
  const replaced = []
  const applied = []
  const errors = []
  const ticks = []
  const sync = createRouteSync({
    resolve,
    getLocation: () => loc,
    replaceState: (to) => {
      replaced.push(to)
      const n = new URL(to, 'http://x')
      Object.assign(loc, { pathname: n.pathname, search: n.search, hash: n.hash })
    },
    getData: () => (state.loading || state.error ? null : data),
    apply: (res) => {
      applied.push(res)
      state.page = res.type === 'notFound' ? 'notFound' : res.type === 'ok' ? res.page : 'home'
    },
    nextTick: (fn) => ticks.push(fn),
    getPage: () => state.page,
    onError: (m) => errors.push(m),
  })
  const flush = () => ticks.splice(0).forEach((fn) => fn())
  return { sync, state, loc, replaced, applied, errors, flush, ticks }
}

test('ok applies without replaceState', () => {
  const t = setup({ url: '/matthew/3/1' })
  t.sync.sync()
  assert.deepEqual(t.replaced, [])
  assert.equal(t.applied.at(-1).page, 'passage')
})

test('redirect replaces once, keeping search and hash, then applies the target', () => {
  const t = setup({ url: '/matthew/1/1?utm_source=t#x' })
  t.sync.sync()
  assert.deepEqual(t.replaced, ['/matthew?utm_source=t#x'])
  assert.equal(t.applied.length, 1)
  assert.equal(t.applied[0].book, 'Matthew')
})

test('legacy redirect does not duplicate the rewritten query', () => {
  const t = setup({ url: '/?topic=love#top' })
  t.sync.sync()
  assert.deepEqual(t.replaced, ['/?q=love#top'])
  assert.equal(t.applied[0].page, 'search')
})

test('depth guard stops redirect loops', () => {
  const t = setup({ url: '/a', resolve: () => ({ type: 'redirect', to: '/b', reason: 'canonical', keepSearch: true }) })
  t.sync.sync()
  assert.equal(t.replaced.length, 2)
  assert.equal(t.errors.length, 1)
  assert.equal(t.applied.at(-1).type, 'notFound')
})

test('pending resolves on data ready, including a notInCollection redirect', () => {
  const t = setup({ url: '/genesis/1/1', loading: true })
  t.sync.sync()
  assert.deepEqual(t.applied.at(-1), { type: 'pending' })
  assert.deepEqual(t.replaced, [])
  t.state.loading = false
  t.sync.onDataReady()
  assert.deepEqual(t.replaced, ['/'])
  assert.equal(t.applied.at(-1).page, 'home')
})

test('onDataReady is a no-op when nothing is pending', () => {
  const t = setup({ url: '/about' })
  t.sync.sync()
  t.sync.onDataReady()
  assert.equal(t.applied.length, 1)
})

test('fetch failure never rewrites a pending real reference (N1)', () => {
  const t = setup({ url: '/matthew/3/1', loading: true })
  t.sync.sync()
  t.state.loading = false
  t.state.error = true
  // App.vue only calls onDataReady() after a successful load; even a stray
  // re-sync keeps the route pending because getData() returns null on error.
  t.sync.sync()
  assert.deepEqual(t.replaced, [])
  assert.ok(t.applied.every((a) => a.type === 'pending'))
  assert.equal(t.loc.pathname, '/matthew/3/1')
})

test('passing {} instead of null after a failed fetch would have redirected to /', () => {
  assert.deepEqual(resolveRoute('/matthew/3/1', '', {}).to, '/')
})

test('notFound never replaces the URL and blocks pushes', () => {
  const t = setup({ url: '/foo' })
  t.sync.sync()
  t.flush()
  assert.deepEqual(t.replaced, [])
  assert.deepEqual(t.applied[0], { type: 'notFound', path: '/foo' })
  assert.equal(t.sync.canPushURL(), false)
  t.state.page = 'home'
  assert.equal(t.sync.canPushURL(), true)
})

test('syncing stays true until the nextTick callback runs', () => {
  const t = setup({ url: '/matthew/1/1' })
  t.sync.sync()
  assert.equal(t.sync.isSyncing(), true)
  assert.equal(t.sync.canPushURL(), false)
  t.flush()
  assert.equal(t.sync.isSyncing(), false)
  assert.equal(t.sync.canPushURL(), true)
})

test('a stale nextTick from an earlier sync does not release a newer sync', () => {
  const t = setup({ url: '/about' })
  t.sync.sync()
  const stale = t.ticks.splice(0)
  t.sync.sync()
  stale.forEach((fn) => fn())
  assert.equal(t.sync.isSyncing(), true)
  t.flush()
  assert.equal(t.sync.isSyncing(), false)
})

test('popstate-style re-sync follows the new location', () => {
  const t = setup({ url: '/about' })
  t.sync.sync()
  Object.assign(t.loc, { pathname: '/matthew/3/1', search: '', hash: '' })
  t.sync.sync()
  assert.equal(t.applied.at(-1).verse, '1')
})
