import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolveRequest } from '../scripts/pages-preview.js'

let root

before(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'pages-')))
  for (const f of ['index.html', '404.html', 'a.html', 'a/index.html', 'a/b.html', 'd.html', 'd/e.html', 'web.json']) {
    mkdirSync(join(root, f, '..'), { recursive: true })
    writeFileSync(join(root, f), f)
  }
  mkdirSync(join(root, 'assets'))
  writeFileSync(join(root, '..', 'secret.txt'), 'x')
})

after(() => {
  rmSync(root, { recursive: true, force: true })
  rmSync(join(root, '..', 'secret.txt'), { force: true })
})

const rel = (res) => ({ ...res, file: res.file?.slice(root.length + 1) })

test('resolution order mirrors GitHub Pages', () => {
  assert.deepEqual(rel(resolveRequest(root, '/')), { status: 200, file: 'index.html' })
  assert.deepEqual(rel(resolveRequest(root, '/web.json')), { status: 200, file: 'web.json' })
  assert.deepEqual(rel(resolveRequest(root, '/a')), { status: 200, file: 'a.html' })
  assert.deepEqual(rel(resolveRequest(root, '/a/')), { status: 200, file: 'a/index.html' })
  assert.deepEqual(rel(resolveRequest(root, '/a/b')), { status: 200, file: 'a/b.html' })
  assert.deepEqual(rel(resolveRequest(root, '/d')), { status: 200, file: 'd.html' })
  assert.deepEqual(rel(resolveRequest(root, '/d/e')), { status: 200, file: 'd/e.html' })
  assert.deepEqual(rel(resolveRequest(root, '/a.html')), { status: 200, file: 'a.html' })
  for (const p of ['/a/b/', '/d/', '/c', '/foo', '/assets/']) {
    assert.deepEqual(rel(resolveRequest(root, p)), { status: 404, file: '404.html' }, p)
  }
})

test('a directory is never served as an exact file and 301s keep the query', () => {
  assert.deepEqual(resolveRequest(root, '/assets?x=1&y=2'), { status: 301, location: '/assets/?x=1&y=2' })
})

test('traversal is rejected', () => {
  for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/a/../../secret.txt', '/%2E%2E%2Fsecret.txt']) {
    assert.equal(resolveRequest(root, p).status, 404, p)
    assert.ok(resolveRequest(root, p).file.endsWith('404.html'), p)
  }
})

test('malformed encoding is a 404', () => {
  assert.equal(resolveRequest(root, '/%E0%A4%A').status, 404)
})

test('paths are case-sensitive like GitHub Pages', () => {
  assert.equal(resolveRequest(root, '/A').status, 404)
  assert.equal(resolveRequest(root, '/a/B').status, 404)
  assert.equal(resolveRequest(root, '/WEB.json').status, 404)
  assert.equal(resolveRequest(root, '/a/b').status, 200)
})
