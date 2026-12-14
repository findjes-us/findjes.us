// Static server for dist/ that mimics GitHub Pages resolution (no SPA
// fallback), so routes behave locally as they do in production:
//   1. exact file              → 200
//   2. /path → path.html       → 200   (no trailing slash only)
//   3. /dir  → 301 /dir/       (query string preserved)
//   4. /dir/ → dir/index.html  → 200
//   5. anything else           → 404.html with status 404
import { createServer } from 'node:http'
import { statSync, readFileSync, readdirSync } from 'node:fs'
import { extname, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

// GitHub Pages is case-sensitive; macOS and Windows filesystems usually are not.
function exactCase(root, p) {
  let dir = root
  for (const part of relative(root, p).split(sep).filter(Boolean)) {
    try {
      if (!readdirSync(dir).includes(part)) return false
    } catch {
      return false
    }
    dir = resolve(dir, part)
  }
  return true
}

function isFile(root, p) {
  try {
    return statSync(p).isFile() && exactCase(root, p)
  } catch {
    return false
  }
}

function isDir(root, p) {
  try {
    return statSync(p).isDirectory() && exactCase(root, p)
  } catch {
    return false
  }
}

/**
 * @param {string} root absolute path of the served directory
 * @param {string} reqUrl request URL (path + query)
 * @returns {{ status: number, file?: string, location?: string }}
 */
export function resolveRequest(root, reqUrl) {
  const notFound = { status: 404, file: resolve(root, '404.html') }
  const url = new URL(reqUrl, 'http://x')
  if (reqUrl.split('?')[0].split('/').includes('..')) return notFound

  let pathname
  try {
    pathname = decodeURIComponent(url.pathname)
  } catch {
    return notFound
  }
  if (pathname.split('/').includes('..') || pathname.includes('\0')) return notFound

  const target = resolve(root, '.' + pathname)
  if (target !== root && !target.startsWith(root + sep)) return notFound

  const slash = pathname.endsWith('/')
  if (!slash && isFile(root, target)) return { status: 200, file: target }
  if (!slash && isFile(root, target + '.html')) return { status: 200, file: target + '.html' }
  if (!slash && isDir(root, target)) return { status: 301, location: `${url.pathname}/${url.search}` }
  if (slash && isFile(root, resolve(target, 'index.html'))) return { status: 200, file: resolve(target, 'index.html') }
  return notFound
}

export function startServer({ root = resolve('dist'), port = Number(process.env.PORT) || 4173 } = {}) {
  const server = createServer((req, res) => {
    const result = resolveRequest(root, req.url)
    if (result.status === 301) {
      res.writeHead(301, { Location: result.location })
      res.end()
      return
    }
    let body
    try {
      body = readFileSync(result.file)
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' })
      res.end('Not found')
      return
    }
    res.writeHead(result.status, { 'Content-Type': TYPES[extname(result.file)] ?? 'application/octet-stream' })
    res.end(req.method === 'HEAD' ? undefined : body)
  })
  server.listen(port, () => console.log(`pages-preview: serving ${root} at http://localhost:${port}`))
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) startServer()
