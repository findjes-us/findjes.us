import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolveRoute, listValidRoutes } from '../src/utils/resolveRoute.js'
import { BIBLE_CANON } from '../src/data/bibleCanon.js'
import { bookToSlug } from '../src/utils/bookToSlug.js'
import { bookPath, chapterPath, versePath } from '../src/utils/routePaths.js'

// Tests read the repo-root web.json; the build ships a copy of it as dist/web.json.
const data = JSON.parse(readFileSync(new URL('../web.json', import.meta.url), 'utf-8'))

const r = (path, search = '', d = data) => resolveRoute(path, search, d)
const redirect = (to, reason, keepSearch = reason !== 'legacy') => ({ type: 'redirect', to, reason, keepSearch })

test('ok routes', () => {
  assert.deepEqual(r('/'), { type: 'ok', page: 'home', path: '/' })
  assert.deepEqual(r('/', '?q=love'), { type: 'ok', page: 'search', path: '/', q: 'love' })
  assert.deepEqual(r('/about'), { type: 'ok', page: 'about', path: '/about' })
  assert.deepEqual(r('/themes'), { type: 'ok', page: 'themes', path: '/themes' })
  assert.deepEqual(r('/matthew/3/1'), {
    type: 'ok', page: 'passage', path: '/matthew/3/1', book: 'Matthew', chapter: '3', verse: '1',
  })
  assert.deepEqual(r('/acts/26/14').book, 'Acts')
  assert.deepEqual(r(chapterPath('matthew', 3)), {
    type: 'ok', page: 'passage', path: chapterPath('matthew', 3), book: 'Matthew', chapter: '3', verse: '',
  })
  assert.deepEqual(r(bookPath('matthew')), {
    type: 'ok', page: 'passage', path: bookPath('matthew'), book: 'Matthew', chapter: '', verse: '',
  })
})

test('canonical redirects', () => {
  for (const p of ['/matthew/3/1/', '/Matthew/3/1', '/MATTHEW/03/01', '/matthew/3/1.html', '/matthew//3/1']) {
    assert.deepEqual(r(p), redirect('/matthew/3/1', 'canonical'), p)
  }
  assert.deepEqual(r('/matthew/003'), redirect(chapterPath('matthew', 3), 'canonical'))
  assert.deepEqual(r('/MATTHEW/3'), redirect(chapterPath('matthew', 3), 'canonical'))
  assert.deepEqual(r('/matthew/'), redirect(bookPath('matthew'), 'canonical'))
  assert.deepEqual(r('/matthew.html'), redirect(bookPath('matthew'), 'canonical'))
  assert.deepEqual(r('/matthew/index.html'), redirect(bookPath('matthew'), 'canonical'))
  assert.deepEqual(r('/About'), redirect('/about', 'canonical'))
  assert.deepEqual(r('/themes/'), redirect('/themes', 'canonical'))
  assert.deepEqual(r('/about.html'), redirect('/about', 'canonical'))
  assert.deepEqual(r('/index.html'), redirect('/', 'canonical'))
})

test('legacy redirects', () => {
  assert.deepEqual(r('/', '?page=about'), redirect('/about', 'legacy'))
  assert.deepEqual(r('/', '?page=themes&x=1'), redirect('/themes?x=1', 'legacy'))
  assert.deepEqual(r('/', '?topic=love'), redirect('/?q=love', 'legacy'))
  assert.deepEqual(r('/', '?q=peace&topic=love'), redirect('/?q=peace', 'legacy'))
  assert.deepEqual(r('/about', '?topic=love&x=1'), redirect('/about?x=1', 'legacy'))
  assert.deepEqual(r('/', '?book=Matthew'), redirect(bookPath('matthew'), 'legacy'))
  assert.deepEqual(r('/', '?book=matthew&chapter=3&verse=1'), redirect('/matthew/3/1', 'legacy'))
  assert.deepEqual(r('/', '?book=Matthew&chapter=1'), redirect(bookPath('matthew'), 'legacy'))
  assert.deepEqual(r('/', '?book=Genesis'), redirect('/', 'legacy'))
  assert.deepEqual(r('/', '?book=Nope&x=1'), redirect('/?x=1', 'legacy'))
  assert.deepEqual(r('/', '?book=Matthew&chapter=abc'), redirect('/', 'legacy'))
  assert.deepEqual(r('/', '?book=Matthew', null), { type: 'pending' })
})

test('real references missing from the dataset redirect to the closest level', () => {
  const cases = {
    '/matthew/1/1': bookPath('matthew'),
    '/matthew/1': bookPath('matthew'),
    '/matthew/2/5': bookPath('matthew'),
    '/luke/17/36': chapterPath('luke', 17),
    '/acts/2': bookPath('acts'),
    '/acts/2/1': bookPath('acts'),
    '/revelation/4/1': bookPath('revelation'),
    '/genesis': '/',
    '/genesis/1': '/',
    '/genesis/1/1': '/',
    '/1-john/4/8': '/',
    '/song-of-solomon/2/1': '/',
    '/MATTHEW/01/1/': bookPath('matthew'),
    '/matthew/1/1.html': bookPath('matthew'),
  }
  for (const [path, to] of Object.entries(cases)) {
    assert.deepEqual(r(path), redirect(to, 'notInCollection'), path)
  }
})

test('malformed paths are notFound with the original path', () => {
  const paths = [
    '/matthew/3/99', '/matthew/3/18', '/matthew/3/0', '/matthew/29/1', '/matthew/0', '/genesis/51',
    '/genesis/1/99', '/matthew/abc', '/matthew/3/1a', '/matthew/-1', '/matthew/3.0', '/matthew/3/1/extra',
    '/matthew/3/1/2', '/notabook/1/1', '/psalm/23', '/foo', '/foo.html', '/about/team', '/themes/x',
    '/%E0%A4%A', '/<script>', '/404.html',
  ]
  for (const p of paths) assert.deepEqual(r(p), { type: 'notFound', path: p }, p)
  assert.deepEqual(r('/foo', '?q=love'), { type: 'notFound', path: '/foo' })
})

test('data === null: malformed is notFound, real references are pending', () => {
  assert.deepEqual(r('/foo', '', null), { type: 'notFound', path: '/foo' })
  assert.deepEqual(r('/matthew/29/1', '', null), { type: 'notFound', path: '/matthew/29/1' })
  assert.deepEqual(r('/matthew/3/1', '', null), { type: 'pending' })
  assert.deepEqual(r('/genesis/1/1', '', null), { type: 'pending' })
  assert.equal(r('/', '', null).type, 'ok')
  assert.equal(r('/about', '', null).type, 'ok')
  assert.equal(r('/', '?q=x', null).type, 'ok')
})

test('{} is treated as loaded-but-empty, which is why callers must pass null', () => {
  assert.deepEqual(r('/matthew/3/1', '', {}), redirect('/', 'notInCollection'))
})

test('every dataset verse resolves to ok with string chapter and verse', () => {
  for (const [book, { chapters }] of Object.entries(data)) {
    for (const { chapter, passages } of chapters) {
      for (const { verse } of passages) {
        const res = r(versePath(bookToSlug(book), chapter, verse))
        assert.equal(res.type, 'ok')
        assert.equal(res.chapter, String(chapter))
        assert.equal(res.verse, String(verse))
      }
    }
  }
})

test('whole canon: single-hop redirects to the deepest existing dataset level', () => {
  let checked = 0
  for (const { name, chapters } of BIBLE_CANON) {
    const slug = bookToSlug(name)
    const bookData = data[name]
    chapters.forEach((maxVerse, i) => {
      const ch = i + 1
      const chapterData = bookData?.chapters.find((c) => c.chapter === ch)
      for (let v = 1; v <= maxVerse; v++) {
        const res = r(versePath(slug, ch, v))
        checked++
        if (res.type === 'ok') continue
        assert.equal(res.reason, 'notInCollection')
        const expected = chapterData ? chapterPath(slug, ch) : bookData ? bookPath(slug) : '/'
        assert.equal(res.to, expected, `${name} ${ch}:${v}`)
        assert.equal(r(res.to).type, 'ok', `${res.to} must resolve to ok`)
      }
    })
  }
  assert.ok(checked > 31000)
})

test('one past the last chapter or verse of every canon book is notFound', () => {
  for (const { name, chapters } of BIBLE_CANON) {
    const slug = bookToSlug(name)
    assert.equal(r(`/${slug}/${chapters.length + 1}`).type, 'notFound', name)
    assert.equal(r(`/${slug}/1/${chapters[0] + 1}`).type, 'notFound', name)
  }
})

test('listValidRoutes lists 4,191 unique canonical routes', () => {
  const routes = listValidRoutes(data)
  assert.equal(routes.length, 4191)
  assert.equal(new Set(routes.map((x) => x.path)).size, 4191)
  for (const { path } of routes) assert.equal(r(path).type, 'ok', path)
})
