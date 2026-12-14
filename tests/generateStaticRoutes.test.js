import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  findMarkers,
  appFrame,
  makeShell,
  WRAPPER_CLASS,
  MAIN_CLASS,
} from '../scripts/generate-static-routes.js'

// Trimmed copy of a real `vite-ssg build` dist/index.html. Refresh it when
// vite-ssg is upgraded.
const fixture = readFileSync(new URL('./fixtures/ssg-index.html', import.meta.url), 'utf-8')
const appVue = readFileSync(fileURLToPath(new URL('../src/App.vue', import.meta.url)), 'utf-8')

const count = (s, needle) => s.split(needle).length - 1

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
