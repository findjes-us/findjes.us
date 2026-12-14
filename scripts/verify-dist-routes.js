// Post-build assertions for the GitHub Pages output (`npm run verify:dist`).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { listValidRoutes } from '../src/utils/resolveRoute.js'
import { shellFileFor } from '../src/utils/routePaths.js'
import { SITE_ORIGIN } from '../src/utils/routeConfig.js'

const STATE = '__INITIAL_STATE__'
const MAX_DESCRIPTION = 160
// ~8.7 KB per shell, mostly the SSR header (inlined logo + icon SVGs). Pages allows 1 GB.
const MAX_SHELL_BYTES = 48 * 1024 * 1024

const unescape = (s) => s
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

const attr = (html, re) => html.match(re)?.[1]

function walkHtml(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walkHtml(full, out)
    else if (name.endsWith('.html')) out.push(full)
  }
  return out
}

export function verifyDist(distDir = resolve('dist'), repoDir = resolve('.')) {
  const failures = []
  const check = (ok, msg) => { if (!ok) failures.push(msg) }
  const read = (rel) => readFileSync(join(distDir, rel), 'utf-8')

  // 404 shell
  check(existsSync(join(distDir, '404.html')), '404.html is missing')
  if (existsSync(join(distDir, '404.html'))) {
    const nf = read('404.html')
    check(nf.includes('<meta name="robots" content="noindex">'), '404.html lacks noindex')
    check(!nf.includes('rel="canonical"'), '404.html has a canonical link')
    check(!nf.includes(STATE), `404.html contains ${STATE}`)
    check(!nf.includes('data-shell'), '404.html contains data-shell')
    check(nf.includes('<header'), '404.html lacks the SSR <header>')
    check(!/biblegateway/i.test(nf), '404.html mentions BibleGateway')
  }

  // Route shells
  const data = JSON.parse(read('web.json'))
  const routes = listValidRoutes(data)
  const expected = new Map(routes.map((r) => [join(distDir, shellFileFor(r.path)), r.path]))
  const ignored = new Set([join(distDir, 'index.html'), join(distDir, '404.html')])
  const shells = walkHtml(distDir).filter((f) => !ignored.has(f))

  check(shells.length === routes.length, `expected ${routes.length} shells, found ${shells.length}`)
  let bytes = 0
  for (const file of shells) {
    const rel = relative(distDir, file)
    const path = expected.get(file)
    if (!path) { failures.push(`unexpected shell ${rel}`); continue }
    const html = readFileSync(file, 'utf-8')
    bytes += Buffer.byteLength(html)
    check(!html.includes(STATE), `${rel} contains ${STATE}`)
    const canonical = attr(html, /<link rel="canonical" href="([^"]*)"/)
    check(canonical === SITE_ORIGIN + path, `${rel} canonical ${canonical} != ${SITE_ORIGIN + path}`)
    check(attr(html, /<meta property="og:url" content="([^"]*)"/) === canonical, `${rel} og:url differs from canonical`)
    const description = unescape(attr(html, /<meta name="description" content="([^"]*)"/) ?? '')
    check(description && Array.from(description).length <= MAX_DESCRIPTION, `${rel} description missing or > ${MAX_DESCRIPTION} chars`)
  }
  for (const [file] of expected) check(existsSync(file), `missing shell ${relative(distDir, file)}`)
  check(bytes < MAX_SHELL_BYTES, `shells total ${bytes} bytes (limit ${MAX_SHELL_BYTES})`)

  // Spot check: Matthew 3:1
  const verseFile = shellFileFor('/matthew/3/1')
  if (existsSync(join(distDir, verseFile))) {
    const v = read(verseFile)
    check(/<div data-shell[^>]*>[\s\S]*In those days, John the Baptizer came/.test(v), `${verseFile} lacks shell verse text`)
    const og = attr(v, /<meta property="og:description" content="([^"]*)"/)
    check(og?.startsWith('Matthew 3:1 (WEB):'), `${verseFile} og:description is ${og}`)
    check(attr(v, /<meta name="twitter:description" content="([^"]*)"/) === og, `${verseFile} twitter:description differs`)
    check(attr(v, /<meta name="description" content="([^"]*)"/) === og, `${verseFile} description differs`)
  } else {
    failures.push(`${verseFile} is missing`)
  }

  // No files for redirect sources
  for (const rel of ['matthew/1/1.html', 'matthew/1.html', 'matthew/1/index.html']) {
    check(!existsSync(join(distDir, rel)), `redirect source ${rel} should not exist`)
  }
  check(!readdirSync(distDir).some((n) => n.startsWith('genesis')), 'dist/genesis* should not exist')

  // Sitemap and config
  const sitemapPath = join(distDir, 'sitemap.xml')
  check(existsSync(sitemapPath), 'sitemap.xml is missing')
  if (existsSync(sitemapPath)) {
    const locs = readFileSync(sitemapPath, 'utf-8').match(/<loc>/g)?.length ?? 0
    check(locs === routes.length + 1, `sitemap.xml has ${locs} <loc>, expected ${routes.length + 1}`)
  }
  check(!existsSync(join(repoDir, 'public/sitemap.xml')), 'public/sitemap.xml should be removed')
  check(!existsSync(join(distDir, 'serve.json')), 'dist/serve.json must not be published')

  return { failures, shells: shells.length, bytes }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { failures, shells, bytes } = verifyDist()
  if (failures.length) {
    console.error(`verify-dist-routes: ${failures.length} failure(s)`)
    for (const f of failures.slice(0, 50)) console.error(`  - ${f}`)
    process.exit(1)
  }
  console.log(`verify-dist-routes: OK (${shells} shells, ${(bytes / 1048576).toFixed(1)} MiB)`)
}
