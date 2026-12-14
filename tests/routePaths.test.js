import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bookPath, chapterPath, versePath, shellFileFor } from '../src/utils/routePaths.js'
import { DIR_ROUTES_TRAILING_SLASH } from '../src/utils/routeConfig.js'

test('spike chose Branch A (no trailing slash)', () => {
  assert.equal(DIR_ROUTES_TRAILING_SLASH, false)
})

test('Branch A builders', () => {
  assert.equal(bookPath('matthew', false), '/matthew')
  assert.equal(chapterPath('matthew', 3, false), '/matthew/3')
  assert.equal(versePath('matthew', 3, 1), '/matthew/3/1')
  assert.equal(shellFileFor('/matthew', false), 'matthew.html')
  assert.equal(shellFileFor('/matthew/3', false), 'matthew/3.html')
  assert.equal(shellFileFor('/matthew/3/1', false), 'matthew/3/1.html')
  assert.equal(shellFileFor('/about', false), 'about.html')
  assert.equal(shellFileFor('/', false), 'index.html')
})

test('Branch B builders', () => {
  assert.equal(bookPath('matthew', true), '/matthew/')
  assert.equal(chapterPath('matthew', 3, true), '/matthew/3/')
  assert.equal(shellFileFor('/matthew/', true), 'matthew/index.html')
  assert.equal(shellFileFor('/matthew/3/', true), 'matthew/3/index.html')
  assert.equal(shellFileFor('/matthew/3/1', true), 'matthew/3/1.html')
  assert.equal(shellFileFor('/about', true), 'about.html')
})

test('defaults follow routeConfig', () => {
  assert.equal(bookPath('john'), bookPath('john', DIR_ROUTES_TRAILING_SLASH))
  assert.equal(chapterPath('john', 3), chapterPath('john', 3, DIR_ROUTES_TRAILING_SLASH))
})
