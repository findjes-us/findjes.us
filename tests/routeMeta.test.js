import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripMarkup, truncateText, describeRoute, NOT_FOUND_TITLE } from '../src/utils/routeMeta.js'
import { listValidRoutes } from '../src/utils/resolveRoute.js'

const webData = JSON.parse(readFileSync(new URL('../web.json', import.meta.url), 'utf-8'))

test('stripMarkup removes tags and collapses whitespace', () => {
  assert.equal(stripMarkup('  <span class="jesus">Follow\n  me</span>,  he said '), 'Follow me, he said')
  assert.equal(stripMarkup(undefined), '')
})

test('truncateText leaves short text unchanged', () => {
  assert.equal(truncateText('short text'), 'short text')
  assert.equal(truncateText('x'.repeat(155)), 'x'.repeat(155))
})

test('truncateText cuts long text on a word boundary', () => {
  let longest = ''
  for (const book of Object.values(webData)) {
    for (const c of book.chapters) {
      for (const p of c.passages) {
        const t = stripMarkup(p.text)
        if (t.length > longest.length) longest = t
      }
    }
  }
  assert.ok(longest.length >= 300)
  const out = truncateText(longest)
  assert.ok(Array.from(out).length <= 155)
  assert.ok(out.endsWith('…'))
  const kept = out.slice(0, -1)
  assert.ok(longest.startsWith(kept))
  assert.match(longest.slice(kept.length), /^\s/, 'no mid-word cut')
})

test('truncateText counts code points and preserves Unicode quotes', () => {
  const text = '“Blessed are the poor in spirit.” ' + 'word '.repeat(40)
  const out = truncateText(text, 50)
  assert.ok(out.startsWith('“Blessed are the poor in spirit.”'))
  assert.ok(Array.from(out).length <= 50)
  assert.equal(truncateText('😀'.repeat(10), 10), '😀'.repeat(10))
})

test('describeRoute: Matthew 3:1', () => {
  assert.deepEqual(describeRoute({ page: 'verse', book: 'Matthew', chapter: 3, verse: 1 }, webData), {
    title: 'Matthew 3:1 on FindJes.us',
    heading: 'Matthew 3:1',
    description: 'Matthew 3:1 (WEB): In those days, John the Baptizer came, preaching in the wilderness of Judea, saying,',
  })
})

test('describeRoute: Matthew 3', () => {
  const m = describeRoute({ page: 'chapter', book: 'Matthew', chapter: 3 }, webData)
  assert.equal(m.title, 'Matthew 3 on FindJes.us')
  assert.ok(m.description.startsWith(`Matthew 3 — 17 verses of Jesus' words and works (World English Bible). Begins: "In those days`))
  assert.ok(m.description.endsWith('…"'))
  assert.ok(Array.from(m.description).length <= 155)
})

test('describeRoute: Matthew', () => {
  assert.deepEqual(describeRoute({ page: 'book', book: 'Matthew' }, webData), {
    title: 'Matthew on FindJes.us',
    heading: 'Matthew',
    description: 'Read 1,023 verses across 26 chapters of Matthew where Jesus speaks or acts, from the public-domain World English Bible.',
  })
})

test('describeRoute: pages and 404', () => {
  assert.equal(describeRoute({ page: 'themes' }, webData).title, 'Top Themes on FindJes.us')
  assert.equal(describeRoute({ page: 'about' }, webData).heading, 'About FindJes.us')
  assert.equal(describeRoute({ page: 'notFound' }, webData).title, NOT_FOUND_TITLE)
})

test('every book, chapter and verse description is at most 155 characters', () => {
  for (const route of listValidRoutes(webData)) {
    if (route.page === 'about' || route.page === 'themes') continue
    const { description } = describeRoute(route, webData)
    assert.ok(description && Array.from(description).length <= 155, route.path)
  }
})
