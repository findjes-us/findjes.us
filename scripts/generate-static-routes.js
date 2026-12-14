// Post-build step for GitHub Pages, which has no rewrite rules: any path without
// a matching file is answered with /404.html (HTTP 404). This script writes
// dist/404.html as an app shell so deep links like /matthew/3/1 boot the app
// instead of GitHub's default "Page not found" page.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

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

export function makeShell(html, { noindex = false, keepState = true, inner = '' } = {}) {
  const { appStart, stateStart } = findMarkers(html)
  let out = html.slice(0, appStart) + appFrame(html, inner) + html.slice(stateStart)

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

export function main(distDir = resolve('dist')) {
  const html = readFileSync(resolve(distDir, 'index.html'), 'utf-8')
  const notFound = makeShell(html, { noindex: true, keepState: true })
  writeFileSync(resolve(distDir, '404.html'), notFound)
  console.log(`generate-static-routes: wrote 404.html (${(notFound.length / 1024).toFixed(1)} KiB)`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
