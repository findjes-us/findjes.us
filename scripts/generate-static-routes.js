// Post-build step for GitHub Pages, which has no rewrite rules. It writes:
// - one prerendered shell per valid route (e.g. dist/matthew/3/1.html), so
//   shared links return 200 with route-specific meta and visible content;
// - dist/404.html, a noindex app shell for redirect sources and malformed paths;
// - dist/sitemap.xml listing every canonical URL.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { listValidRoutes } from '../src/utils/resolveRoute.js'
import { shellFileFor } from '../src/utils/routePaths.js'
import { SITE_ORIGIN } from '../src/utils/routeConfig.js'
import { describeRoute, NOT_FOUND_TITLE } from '../src/utils/routeMeta.js'
import { renderShellContent, escapeHtml } from '../src/utils/shellContent.js'

const APP_MARKER = '<div id="app"'
const STATE_MARKER = '<script>window.__INITIAL_STATE__'

// Must match the root wrapper and <main> classes in src/App.vue.
export const WRAPPER_CLASS = 'min-h-screen bg-gray-50 text-gray-900'
export const MAIN_CLASS = 'max-w-6xl mx-auto px-4 py-6'

export function findMarkers(html) {
  const appStart = html.indexOf(APP_MARKER)
  if (appStart === -1) throw new Error(`generate-static-routes: missing ${APP_MARKER}`)
  const stateStart = html.indexOf(STATE_MARKER)
  if (stateStart === -1) throw new Error(`generate-static-routes: missing ${STATE_MARKER}`)
  if (stateStart < appStart) throw new Error('generate-static-routes: state script precedes #app')
  const headerStart = html.indexOf('<header', appStart)
  const headerClose = headerStart === -1 ? -1 : html.indexOf('</header>', headerStart)
  if (headerStart === -1 || headerClose === -1 || headerClose > stateStart) {
    throw new Error('generate-static-routes: missing SSR <header> inside #app')
  }
  return { appStart, stateStart, headerStart, headerEnd: headerClose + '</header>'.length }
}

// The #app container with the real SSR header and an empty <main>, so the
// header keeps its height and nothing shifts when the client app mounts.
export function appFrame(html, inner = '') {
  const { headerStart, headerEnd } = findMarkers(html)
  const header = html.slice(headerStart, headerEnd)
  return `<div id="app"><div class="${WRAPPER_CLASS}">${header}<main class="${MAIN_CLASS}">${inner}</main></div></div>\n`
}

function removeOnce(html, pattern, label) {
  const matches = html.match(new RegExp(pattern.source, 'g')) ?? []
  if (matches.length !== 1) {
    throw new Error(`generate-static-routes: expected exactly one ${label}, found ${matches.length}`)
  }
  return html.replace(pattern, '')
}

function replaceOnce(html, pattern, replacement, label) {
  const matches = html.match(new RegExp(pattern.source, 'g')) ?? []
  if (matches.length !== 1) {
    throw new Error(`generate-static-routes: expected exactly one ${label}, found ${matches.length}`)
  }
  return html.replace(pattern, () => replacement)
}

const metaPattern = (attr, key) => new RegExp(`<meta ${attr}="${key.replace(/[.:]/g, '\\$&')}" content="[^"]*"\\s*\\/?>`)

function setHead(html, { title, description, canonical }) {
  let out = html
  if (title !== undefined) {
    const t = escapeHtml(title)
    out = replaceOnce(out, /<title>[^<]*<\/title>/, `<title>${t}</title>`, '<title>')
    out = replaceOnce(out, metaPattern('property', 'og:title'), `<meta property="og:title" content="${t}">`, 'og:title meta')
    out = replaceOnce(out, metaPattern('name', 'twitter:title'), `<meta name="twitter:title" content="${t}">`, 'twitter:title meta')
  }
  if (description !== undefined) {
    const d = escapeHtml(description)
    out = replaceOnce(out, metaPattern('name', 'description'), `<meta name="description" content="${d}">`, 'description meta')
    out = replaceOnce(out, metaPattern('property', 'og:description'), `<meta property="og:description" content="${d}">`, 'og:description meta')
    out = replaceOnce(out, metaPattern('name', 'twitter:description'), `<meta name="twitter:description" content="${d}">`, 'twitter:description meta')
  }
  if (canonical !== undefined) {
    const c = escapeHtml(canonical)
    out = replaceOnce(out, /<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${c}">`, 'canonical link')
    out = replaceOnce(out, metaPattern('property', 'og:url'), `<meta property="og:url" content="${c}">`, 'og:url meta')
  }
  return out
}

export function makeShell(
  html,
  { title, description, canonical, noindex = false, keepState = true, inner = '' } = {},
) {
  const { appStart, stateStart } = findMarkers(html)
  let out = html.slice(0, appStart) + appFrame(html, inner) + html.slice(stateStart)
  out = setHead(out, { title, description, canonical })

  if (!keepState) {
    const start = out.indexOf(STATE_MARKER)
    const end = out.indexOf('</script>', start)
    if (end === -1) throw new Error('generate-static-routes: unterminated state script')
    out = out.slice(0, start) + out.slice(end + '</script>'.length)
  }

  if (noindex) {
    out = removeOnce(out, /<link rel="canonical" href="[^"]*"\s*\/?>\s*/, 'canonical link')
    out = removeOnce(out, /<meta property="og:url" content="[^"]*"\s*\/?>\s*/, 'og:url meta')
    if (!out.includes('</head>')) throw new Error('generate-static-routes: missing </head>')
    out = out.replace('</head>', '  <meta name="robots" content="noindex">\n  </head>')
  }

  return out
}

const SITEMAP_PRIORITY = { book: '0.8', chapter: '0.6', verse: '0.5', about: '0.5', themes: '0.5' }

export function buildSitemap(routes) {
  const entry = (path, priority) =>
    `  <url>\n    <loc>${escapeHtml(SITE_ORIGIN + path)}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>${priority}</priority>\n  </url>\n`
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + entry('/', '1.0')
    + routes.map((r) => entry(r.path, SITEMAP_PRIORITY[r.page])).join('')
    + '</urlset>\n'
}

export function routeShell(html, route, data) {
  const meta = describeRoute(route, data)
  return makeShell(html, {
    title: meta.title,
    description: meta.description,
    canonical: SITE_ORIGIN + route.path,
    keepState: false,
    inner: renderShellContent(route, data, describeRoute),
  })
}

export function main(distDir = resolve('dist')) {
  const html = readFileSync(resolve(distDir, 'index.html'), 'utf-8')
  const data = JSON.parse(readFileSync(resolve(distDir, 'web.json'), 'utf-8'))

  const notFound = makeShell(html, { title: NOT_FOUND_TITLE, noindex: true, keepState: false })
  writeFileSync(resolve(distDir, '404.html'), notFound)

  const routes = listValidRoutes(data)
  let bytes = 0
  for (const route of routes) {
    const file = resolve(distDir, shellFileFor(route.path))
    const out = routeShell(html, route, data)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, out)
    bytes += Buffer.byteLength(out)
  }

  writeFileSync(resolve(distDir, 'sitemap.xml'), buildSitemap(routes))

  const kib = (n) => `${(n / 1024).toFixed(1)} KiB`
  console.log(`generate-static-routes: wrote 404.html (${kib(Buffer.byteLength(notFound))})`)
  console.log(`generate-static-routes: wrote ${routes.length} route shells (${(bytes / 1048576).toFixed(1)} MiB)`)
  console.log(`generate-static-routes: wrote sitemap.xml (${routes.length + 1} URLs)`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
