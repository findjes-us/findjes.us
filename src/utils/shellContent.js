// Static, escaped HTML rendered into each prerendered route shell so content is
// visible before JavaScript runs. Lives under src/ so Tailwind scans its classes.
import { stripMarkup } from './routeMeta.js'
import { chapterPath } from './routePaths.js'
import { bookToSlug } from './bookToSlug.js'

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c])
}

const H2 = 'text-3xl font-bold text-jesuspurple-700 mb-4'
const P = 'text-lg leading-relaxed text-gray-800'

const chapterOf = (data, book, chapter) =>
  data?.[book]?.chapters.find((c) => c.chapter === chapter)?.passages ?? []

/**
 * @param {{ page: string, book?: string, chapter?: number, verse?: number }} route
 * @param {object} data parsed web.json
 * @param {(route: object, data: object) => { heading: string, description: string }} describe
 */
export function renderShellContent(route, data, describe) {
  const { heading, description } = describe(route, data)
  const h2 = `<h2 class="${H2}">${escapeHtml(heading)}</h2>`
  let body

  if (route.page === 'verse') {
    const passage = chapterOf(data, route.book, route.chapter).find((p) => p.verse === route.verse)
    body = `<p class="${P}">${escapeHtml(stripMarkup(passage?.text))}</p>`
  } else if (route.page === 'chapter') {
    body = chapterOf(data, route.book, route.chapter)
      .map((p) => `<p class="${P}"><sup class="text-xs text-gray-500 mr-1">${p.verse}</sup>${escapeHtml(stripMarkup(p.text))}</p>`)
      .join('')
  } else if (route.page === 'book') {
    const slug = bookToSlug(route.book)
    const items = (data?.[route.book]?.chapters ?? [])
      .map(({ chapter }) => `<li><a class="text-jesuspurple-700 hover:underline" href="${escapeHtml(chapterPath(slug, chapter))}">Chapter ${chapter}</a></li>`)
      .join('')
    body = `<p class="${P} mb-4">${escapeHtml(description)}</p><ul class="space-y-1">${items}</ul>`
  } else {
    body = `<p class="${P}">${escapeHtml(description)}</p>`
  }

  return `<div data-shell class="space-y-2">${h2}${body}</div>`
}
