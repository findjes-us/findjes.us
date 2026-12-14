import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BIBLE_CANON } from '../src/data/bibleCanon.js'
import { bookToSlug } from '../src/utils/bookToSlug.js'

// Tests read the repo-root web.json; the build ships a copy of it as dist/web.json.
const data = JSON.parse(readFileSync(new URL('../web.json', import.meta.url), 'utf-8'))
const byName = new Map(BIBLE_CANON.map((b) => [b.name, b]))

test('canon has 66 books and 1,189 chapters of positive integers', () => {
  assert.equal(BIBLE_CANON.length, 66)
  assert.equal(new Set(BIBLE_CANON.map((b) => b.name)).size, 66)
  assert.equal(new Set(BIBLE_CANON.map((b) => bookToSlug(b.name))).size, 66)
  assert.equal(BIBLE_CANON.reduce((n, b) => n + b.chapters.length, 0), 1189)
  for (const b of BIBLE_CANON) {
    for (const v of b.chapters) assert.ok(Number.isInteger(v) && v > 0, `${b.name}: ${v}`)
  }
})

test('spot counts match the WEB', () => {
  const ch = (name) => byName.get(name).chapters
  assert.equal(ch('Genesis').length, 50)
  assert.equal(ch('Genesis')[0], 31)
  assert.equal(ch('Psalms').length, 150)
  assert.equal(ch('Psalms')[118], 176)
  assert.equal(ch('Matthew').length, 28)
  assert.equal(ch('Matthew')[2], 17)
  assert.equal(ch('Luke')[16], 37)
  assert.equal(ch('John').length, 21)
  assert.equal(ch('Acts').length, 28)
  assert.equal(ch('Revelation').length, 22)
  assert.equal(ch('Revelation')[21], 21)
})

test('every dataset reference falls inside the canon', () => {
  for (const [book, { chapters }] of Object.entries(data)) {
    const canon = byName.get(book)
    assert.ok(canon, `dataset book ${book} missing from canon`)
    for (const { chapter, passages } of chapters) {
      assert.ok(chapter >= 1 && chapter <= canon.chapters.length, `${book} ${chapter}`)
      for (const { verse } of passages) {
        assert.ok(verse >= 1 && verse <= canon.chapters[chapter - 1], `${book} ${chapter}:${verse}`)
      }
    }
  }
})
