import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  findMarkers,
  appFrame,
  makeShell,
  routeShell,
  buildSitemap,
  WRAPPER_CLASS,
  MAIN_CLASS,
} from '../scripts/generate-static-routes.js'
import { renderShellContent, escapeHtml } from '../src/utils/shellContent.js'
import { describeRoute } from '../src/utils/routeMeta.js'
import { listValidRoutes } from '../src/utils/resolveRoute.js'
import { chapterPath } from '../src/utils/routePaths.js'
import { SITE_ORIGIN } from '../src/utils/routeConfig.js'

// Trimmed copy of a real `vite-ssg build` dist/index.html. Refresh it when
// vite-ssg is upgraded.
const fixture = readFileSync(new URL('./fixtures/ssg-index.html', import.meta.url), 'utf-8')
const appVue = readFileSync(fileURLToPath(new URL('../src/App.vue', import.meta.url)), 'utf-8')

const count = (s, needle) => s.split(needle).length - 1
const webData = JSON.parse(readFileSync(new URL('../web.json', import.meta.url), 'utf-8'))
const VERSE = { page: 'verse', path: '/matthew/3/1', book: 'Matthew', chapter: 3, verse: 1 }
const CHAPTER = { page: 'chapter', path: chapterPath('matthew', 3), book: 'Matthew', chapter: 3 }
const BOOK = { page: 'book', path: '/matthew', book: 'Matthew' }
const HEAD_TAGS = [
  /<title>[^<]*<\/title>/g,
  /<meta name="description" content="[^"]*"\s*\/?>/g,
  /<meta property="og:title" content="[^"]*"\s*\/?>/g,
  /<meta property="og:description" content="[^"]*"\s*\/?>/g,
  /<meta property="og:url" content="[^"]*"\s*\/?>/g,
  /<meta name="twitter:title" content="[^"]*"\s*\/?>/g,
  /<meta name="twitter:description" content="[^"]*"\s*\/?>/g,
  /<link rel="canonical" href="[^"]*"\s*\/?>/g,
]

test('404 shell keeps one empty #app frame with the SSR header', () => {
  const out = makeShell(fixture, { noindex: true })
  assert.equal(count(out, '<div id="app"'), 1)
  assert.ok(out.includes('<div id="app"><div class="'))
  assert.equal(count(out, '<header'), 1)
  assert.ok(!out.includes('data-server-rendered'))
  assert.ok(!out.includes('John the Baptizer'))
  assert.ok(!out.includes('<footer'))
  assert.ok(out.includes(`<main class="${MAIN_CLASS}"></main>`))
})

test('inlined state is kept by default and removed with keepState: false', () => {
  assert.ok(makeShell(fixture).includes('window.__INITIAL_STATE__'))
  const stripped = makeShell(fixture, { keepState: false })
  assert.ok(!stripped.includes('__INITIAL_STATE__'))
  assert.ok(stripped.includes('</body></html>'))
})

test('module script and stylesheet are unchanged', () => {
  const out = makeShell(fixture, { noindex: true })
  const assets = fixture.match(/<(script type="module"|link rel="stylesheet")[^>]*>/g)
  assert.equal(assets.length, 2)
  for (const tag of assets) assert.ok(out.includes(tag), tag)
})

test('noindex adds one robots meta and removes canonical and og:url', () => {
  const out = makeShell(fixture, { noindex: true })
  assert.equal(count(out, '<meta name="robots" content="noindex">'), 1)
  assert.ok(!out.includes('rel="canonical"'))
  assert.ok(!out.includes('og:url'))
  assert.ok(out.indexOf('name="robots"') < out.indexOf('</head>'))
})

test('noindex handles self-closing head tags', () => {
  const selfClosing = fixture
    .replace(/(<link rel="canonical" href="[^"]*")>/, '$1 />')
    .replace(/(<meta property="og:url" content="[^"]*")>/, '$1 />')
  assert.ok(selfClosing.includes('" />'))
  const out = makeShell(selfClosing, { noindex: true })
  assert.ok(!out.includes('rel="canonical"'))
  assert.ok(!out.includes('og:url'))
})

test('missing markers throw', () => {
  assert.throws(() => makeShell(fixture.replace('<div id="app"', '<div id="root"')), /#app|<div id="app"/)
  assert.throws(() => makeShell(fixture.replace('<script>window.__INITIAL_STATE__', '<script>x')), /__INITIAL_STATE__/)
  assert.throws(() => makeShell(fixture.replace(/<header/g, '<nav').replace(/<\/header>/g, '</nav>')), /header/)
  assert.throws(() => makeShell(fixture.replace(/<link rel="canonical"[^>]*>/, ''), { noindex: true }), /canonical/)
  assert.throws(() => makeShell(fixture.replace(/<meta property="og:url"[^>]*>/, ''), { noindex: true }), /og:url/)
})

test('findMarkers locates the header inside #app', () => {
  const m = findMarkers(fixture)
  assert.ok(m.appStart < m.headerStart && m.headerEnd <= m.stateStart)
})

test('frame classes match the fixture SSR markup and App.vue', () => {
  assert.ok(fixture.includes(`<div id="app" data-server-rendered="true"><div class="${WRAPPER_CLASS}">`))
  assert.ok(fixture.includes(`<main class="${MAIN_CLASS}">`))
  assert.ok(appVue.includes(`<div class="${WRAPPER_CLASS}">`))
  assert.ok(appVue.includes(`<main class="${MAIN_CLASS}">`))
  assert.ok(appFrame(fixture, '<p>x</p>').includes(`<main class="${MAIN_CLASS}"><p>x</p></main>`))
})

test('head tags are replaced exactly once, including self-closing forms', () => {
  const selfClosing = fixture.replace(/(<(?:meta|link) (?:name|property|rel)="[^"]*" (?:content|href)="[^"]*")>/g, '$1 />')
  for (const html of [fixture, selfClosing]) {
    const out = makeShell(html, { title: 'T', description: 'D', canonical: 'https://findjes.us/x', keepState: false })
    for (const re of HEAD_TAGS) assert.equal(out.match(re)?.length, 1, re.source)
    assert.ok(out.includes('<title>T</title>'))
    assert.ok(out.includes('<meta property="og:title" content="T">'))
    assert.ok(out.includes('<meta name="twitter:title" content="T">'))
    assert.ok(out.includes('<meta name="description" content="D">'))
    assert.ok(out.includes('<meta property="og:description" content="D">'))
    assert.ok(out.includes('<meta name="twitter:description" content="D">'))
    assert.ok(out.includes('<link rel="canonical" href="https://findjes.us/x">'))
    assert.ok(out.includes('<meta property="og:url" content="https://findjes.us/x">'))
  }
  assert.throws(() => makeShell(fixture.replace(/<meta name="twitter:title"[^>]*>/, ''), { title: 'T' }), /twitter:title/)
})

test('keepState: false removes the inlined state from route shells', () => {
  assert.ok(!routeShell(fixture, VERSE, webData).includes('__INITIAL_STATE__'))
})

test('injected values are escaped and cannot break out of their context', () => {
  const payload = `"><script>alert('x')</script>&`
  const out = makeShell(fixture, { title: payload, description: payload, canonical: payload })
  assert.ok(!out.includes("<script>alert("))
  assert.ok(out.includes('&quot;&gt;&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;&amp;'))
  assert.equal(escapeHtml(`&<>"'`), '&amp;&lt;&gt;&quot;&#39;')

  const evil = { Matthew: { chapters: [{ chapter: 3, passages: [{ verse: 1, text: payload }] }] } }
  const shell = routeShell(fixture, VERSE, evil)
  assert.ok(!shell.includes("<script>alert("))
  assert.ok(!shell.includes('content=""><'))
})

test('renderShellContent: verse, chapter and book shells', () => {
  const verse = renderShellContent(VERSE, webData, describeRoute)
  assert.ok(verse.startsWith('<div data-shell'))
  assert.ok(verse.includes('>Matthew 3:1</h2>'))
  assert.ok(verse.includes('In those days, John the Baptizer came'))

  const chapter = renderShellContent(CHAPTER, webData, describeRoute)
  assert.equal(count(chapter, '<p '), 17)

  const book = renderShellContent(BOOK, webData, describeRoute)
  for (const { chapter: n } of webData.Matthew.chapters) {
    assert.ok(book.includes(`href="${chapterPath('matthew', n)}"`), `chapter ${n}`)
  }
  for (const html of [verse, chapter, book]) assert.ok(!html.includes('<span class="jesus">'))

  const out = routeShell(fixture, VERSE, webData)
  assert.ok(out.indexOf('</header>') < out.indexOf('<div data-shell'))
  assert.ok(out.includes(`<main class="${MAIN_CLASS}"><div data-shell`))
  assert.equal(count(out, 'data-shell'), 1)
})

test('sitemap lists / and every valid route once, with canonical URLs only', () => {
  const routes = listValidRoutes(webData)
  const xml = buildSitemap(routes)
  const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1])
  assert.equal(locs.length, 4192)
  assert.ok(locs.every((l) => !l.includes('?')))
  const allowed = new Set([SITE_ORIGIN + '/', ...routes.map((r) => SITE_ORIGIN + r.path)])
  assert.ok(locs.every((l) => allowed.has(l)))
  assert.equal(new Set(locs).size, locs.length)
  assert.ok(xml.includes('<loc>https://findjes.us/</loc>\n    <changefreq>monthly</changefreq>\n    <priority>1.0</priority>'))
})
