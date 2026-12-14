import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const sfc = readFileSync(new URL('../src/components/NotFound.vue', import.meta.url), 'utf-8')
const template = sfc.slice(sfc.indexOf('<template>'), sfc.lastIndexOf('</template>'))

test('the 404 view has exactly one link, to the homepage', () => {
  const hrefs = [...template.matchAll(/\bhref="([^"]*)"/g)].map((m) => m[1])
  assert.deepEqual(hrefs, ['/'])
  assert.match(template, /Go to homepage/)
  assert.doesNotMatch(template, /:href|v-bind:href/)
})

test('the 404 view never references BibleGateway or the collection', () => {
  assert.doesNotMatch(sfc, /biblegateway/i)
  assert.doesNotMatch(sfc, /collection/i)
})

test('the requested path is rendered as text, not HTML', () => {
  assert.match(template, /\{\{\s*path\s*\}\}/)
  assert.doesNotMatch(template, /v-html/)
})
