// Plain-text titles and descriptions for prerendered route shells. Values are
// not HTML-escaped here; callers escape them for their output context.

export const DEFAULT_TITLE = 'FindJes.us – Words and Works of Jesus'
export const DEFAULT_DESCRIPTION =
  'Search and read every passage where Jesus speaks or acts, drawn from all four Gospels, Acts, and Revelation — using the free, public-domain World English Bible.'
export const NOT_FOUND_TITLE = 'Page not found – FindJes.us'
export const DESCRIPTION_MAX = 155

export function stripMarkup(text) {
  return String(text ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
}

export function truncateText(text, max = DESCRIPTION_MAX) {
  const chars = Array.from(text)
  if (chars.length <= max) return text
  const head = chars.slice(0, max - 1)
  if (!/\s/.test(chars[max - 1])) {
    let i = head.length - 1
    while (i > 0 && !/\s/.test(head[i])) i--
    if (i > 0) head.length = i
  }
  return head.join('').trimEnd() + '…'
}

const plural = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`

function findChapter(data, book, chapter) {
  return data?.[book]?.chapters.find((c) => c.chapter === chapter) ?? null
}

/**
 * @param {{ page: string, book?: string, chapter?: number, verse?: number }} route
 * @param {object} data parsed web.json
 * @returns {{ title: string, heading: string, description: string }}
 */
export function describeRoute(route, data) {
  switch (route.page) {
    case 'verse': {
      const ref = `${route.book} ${route.chapter}:${route.verse}`
      const passage = findChapter(data, route.book, route.chapter)
        ?.passages.find((p) => p.verse === route.verse)
      return {
        title: `${ref} on FindJes.us`,
        heading: ref,
        description: truncateText(`${ref} (WEB): ${stripMarkup(passage?.text)}`),
      }
    }
    case 'chapter': {
      const ref = `${route.book} ${route.chapter}`
      const passages = findChapter(data, route.book, route.chapter)?.passages ?? []
      const prefix = `${ref} — ${plural(passages.length, 'verse')} of Jesus' words and works (World English Bible). Begins: "`
      const room = DESCRIPTION_MAX - Array.from(prefix).length - 1
      const first = truncateText(stripMarkup(passages[0]?.text), room)
      return {
        title: `${ref} on FindJes.us`,
        heading: ref,
        description: `${prefix}${first}"`,
      }
    }
    case 'book': {
      const chapters = data?.[route.book]?.chapters ?? []
      const verses = chapters.reduce((n, c) => n + c.passages.length, 0)
      return {
        title: `${route.book} on FindJes.us`,
        heading: route.book,
        description: truncateText(
          `Read ${plural(verses, 'verse')} across ${plural(chapters.length, 'chapter')} of ${route.book} where Jesus speaks or acts, from the public-domain World English Bible.`,
        ),
      }
    }
    case 'about':
      return { title: DEFAULT_TITLE, heading: 'About FindJes.us', description: DEFAULT_DESCRIPTION }
    case 'themes':
      return { title: 'Top Themes on FindJes.us', heading: 'Top Themes', description: DEFAULT_DESCRIPTION }
    case 'notFound':
      return { title: NOT_FOUND_TITLE, heading: "We couldn't find that page", description: DEFAULT_DESCRIPTION }
    default:
      return { title: DEFAULT_TITLE, heading: 'FindJes.us', description: DEFAULT_DESCRIPTION }
  }
}
