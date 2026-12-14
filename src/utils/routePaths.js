import { DIR_ROUTES_TRAILING_SLASH } from './routeConfig.js'

export function bookPath(slug, slash = DIR_ROUTES_TRAILING_SLASH) {
  return `/${slug}${slash ? '/' : ''}`
}

export function chapterPath(slug, chapter, slash = DIR_ROUTES_TRAILING_SLASH) {
  return `/${slug}/${chapter}${slash ? '/' : ''}`
}

export function versePath(slug, chapter, verse) {
  return `/${slug}/${chapter}/${verse}`
}

/**
 * The dist-relative file that serves a canonical route path on GitHub Pages.
 * e.g. "/matthew/3/1" → "matthew/3/1.html"
 */
export function shellFileFor(path, slash = DIR_ROUTES_TRAILING_SLASH) {
  if (path === '/') return 'index.html'
  const trimmed = path.replace(/^\/|\/$/g, '')
  if (path.endsWith('/') && slash) return `${trimmed}/index.html`
  return `${trimmed}.html`
}
