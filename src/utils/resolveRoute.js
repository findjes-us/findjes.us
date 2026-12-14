import { BIBLE_CANON } from '../data/bibleCanon.js'
import { bookToSlug } from './bookToSlug.js'
import { bookPath, chapterPath, versePath } from './routePaths.js'

const CANON_BY_SLUG = new Map(BIBLE_CANON.map((b) => [bookToSlug(b.name), b]))
const STATIC_PAGES = new Set(['about', 'themes'])
const NUMERIC = /^\d+$/

/**
 * @typedef {{ type: 'ok', page: 'home'|'search'|'about'|'themes'|'passage', path: string,
 *   q?: string, book?: string, chapter?: string, verse?: string }} OkRoute
 * @typedef {{ type: 'redirect', to: string, reason: 'canonical'|'legacy'|'notInCollection',
 *   keepSearch: boolean }} RedirectRoute
 * @typedef {{ type: 'notFound', path: string }} NotFoundRoute
 * @typedef {{ type: 'pending' }} PendingRoute
 */

/**
 * Resolve a URL to what the app should do with it.
 *
 * `data` is the parsed web.json, or `null` when it has not loaded yet (or failed
 * to load). Never pass an empty placeholder object such as `{}`: it would be
 * treated as a loaded, empty dataset and every real reference would redirect
 * to `/`.
 *
 * @param {string} pathname
 * @param {string} [search]
 * @param {object|null} [data]
 * @returns {OkRoute|RedirectRoute|NotFoundRoute|PendingRoute}
 */
export function resolveRoute(pathname, search = '', data = null) {
  const segments = normalizeSegments(pathname)
  if (segments === null) return { type: 'notFound', path: pathname }

  const result = resolveSegments(segments, new URLSearchParams(search), data)
  if (result.type === 'notFound') return { type: 'notFound', path: pathname }
  if (result.type === 'ok' && result.path !== pathname) {
    return { type: 'redirect', to: result.path, reason: 'canonical', keepSearch: true }
  }
  return result
}

function normalizeSegments(pathname) {
  let raw = pathname.split('/')
  try {
    raw = raw.map((s) => decodeURIComponent(s))
  } catch {
    return null
  }
  if (raw[raw.length - 1] === 'index.html') raw.pop()
  const last = raw.length - 1
  if (last >= 0 && raw[last].endsWith('.html')) raw[last] = raw[last].slice(0, -'.html'.length)
  return raw.filter(Boolean).map((s) => s.toLowerCase())
}

function withQuery(path, params) {
  const qs = params.toString()
  return qs ? `${path}?${qs}` : path
}

function without(params, ...keys) {
  const out = new URLSearchParams(params)
  for (const k of keys) out.delete(k)
  return out
}

function legacy(to) {
  return { type: 'redirect', to, reason: 'legacy', keepSearch: false }
}

function resolveSegments(segments, params, data) {
  if (segments.length === 0) return resolveRoot(params, data)

  const [first, ...rest] = segments
  if (STATIC_PAGES.has(first)) {
    if (rest.length > 0) return { type: 'notFound' }
    if (params.has('topic')) return legacy(withQuery(`/${first}`, without(params, 'topic')))
    return { type: 'ok', page: first, path: `/${first}` }
  }

  if (segments.length > 3) return { type: 'notFound' }
  return resolveReference(first, rest[0], rest[1], data)
}

function resolveRoot(params, data) {
  const page = params.get('page')
  if (STATIC_PAGES.has(page)) return legacy(withQuery(`/${page}`, without(params, 'page', 'topic')))

  if (params.has('book')) {
    const rest = without(params, 'book', 'chapter', 'verse', 'page')
    const name = params.get('book').trim().toLowerCase()
    const book = BIBLE_CANON.find((b) => b.name.toLowerCase() === name || bookToSlug(b.name) === name)
    if (!book) return legacy(withQuery('/', rest))
    const chapter = params.get('chapter') || undefined
    const verse = chapter ? params.get('verse') || undefined : undefined
    const target = resolveReference(bookToSlug(book.name), chapter, verse, data)
    if (target.type === 'pending') return target
    if (target.type === 'notFound') return legacy(withQuery('/', rest))
    return legacy(withQuery(target.type === 'ok' ? target.path : target.to, rest))
  }

  const topic = params.get('topic')
  if (topic !== null) {
    const next = without(params, 'topic')
    if (!next.has('q')) next.set('q', topic)
    return legacy(withQuery('/', next))
  }

  const q = params.get('q')
  if (q) return { type: 'ok', page: 'search', path: '/', q }
  return { type: 'ok', page: 'home', path: '/' }
}

function resolveReference(slug, chapterSeg, verseSeg, data) {
  const book = CANON_BY_SLUG.get(slug)
  if (!book) return { type: 'notFound' }
  if (chapterSeg !== undefined && !NUMERIC.test(chapterSeg)) return { type: 'notFound' }
  if (verseSeg !== undefined && !NUMERIC.test(verseSeg)) return { type: 'notFound' }

  const ch = chapterSeg === undefined ? null : Number(chapterSeg)
  const v = verseSeg === undefined ? null : Number(verseSeg)
  if (ch !== null && (ch < 1 || ch > book.chapters.length)) return { type: 'notFound' }
  if (v !== null && (v < 1 || v > book.chapters[ch - 1])) return { type: 'notFound' }

  if (data === null) return { type: 'pending' }

  const bookData = data[book.name]
  const chapterData = ch === null ? null : bookData?.chapters.find((c) => c.chapter === ch)
  const hasVerse = v === null || Boolean(chapterData?.passages.some((p) => p.verse === v))

  if (bookData && (ch === null || chapterData) && hasVerse) {
    let path = bookPath(slug)
    if (ch !== null) path = v === null ? chapterPath(slug, ch) : versePath(slug, ch, v)
    return {
      type: 'ok',
      page: 'passage',
      path,
      book: book.name,
      chapter: ch === null ? '' : String(ch),
      verse: v === null ? '' : String(v),
    }
  }

  let to = '/'
  if (chapterData) to = chapterPath(slug, ch)
  else if (bookData) to = bookPath(slug)
  return { type: 'redirect', to, reason: 'notInCollection', keepSearch: true }
}

/**
 * Every canonical route that gets its own page: /about, /themes, then each
 * dataset book, chapter and verse.
 */
export function listValidRoutes(data) {
  const routes = [
    { page: 'about', path: '/about' },
    { page: 'themes', path: '/themes' },
  ]
  for (const [book, bookData] of Object.entries(data)) {
    const slug = bookToSlug(book)
    routes.push({ page: 'book', path: bookPath(slug), book })
    for (const { chapter, passages } of bookData.chapters) {
      routes.push({ page: 'chapter', path: chapterPath(slug, chapter), book, chapter })
      for (const { verse } of passages) {
        routes.push({ page: 'verse', path: versePath(slug, chapter, verse), book, chapter, verse })
      }
    }
  }
  return routes
}
