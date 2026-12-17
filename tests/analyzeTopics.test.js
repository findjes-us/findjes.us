import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

test('generated themes preserve proper names and group verb forms once per verse', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'findjes-topics-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'scripts'))
  copyFileSync(new URL('../scripts/analyze-topics.js', import.meta.url), join(root, 'scripts/analyze-topics.js'))
  writeFileSync(join(root, 'package.json'), '{"type":"module"}')
  writeFileSync(join(root, 'web.json'), JSON.stringify({
    Matthew: {
      chapters: [{
        chapter: 1,
        passages: [
          { verse: 1, text: '<span class="jesus">God god gods Moses moses Jerusalem Pharisees kill killed killing deliver delivered delivering</span>' },
          { verse: 2, text: '<span class="jesus">God Moses killed delivered</span>' },
        ],
      }],
    },
  }))

  const run = spawnSync(process.execPath, [join(root, 'scripts/analyze-topics.js')], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  const topics = JSON.parse(readFileSync(join(root, 'public/topics.json'), 'utf8'))
  const find = (topic) => topics.find((item) => item.topic === topic)

  for (const topic of ['God', 'Moses', 'kill', 'deliver']) {
    assert.deepEqual(find(topic), {
      topic,
      count: 2,
      verses: ['Matthew 1:1', 'Matthew 1:2'],
    })
  }
  for (const topic of ['Jerusalem', 'Pharisee', 'gods']) assert.ok(find(topic), topic)
  for (const topic of ['god', 'mose', 'moses', 'kil', 'delivere']) assert.equal(find(topic), undefined, topic)
})
