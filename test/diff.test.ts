import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diffRanges, mapPoint, mapRange } from '../app/utils/diff.ts'

test('replace + insert', () => {
  const a = 'Price is 100 baht\nSigned'
  const b = 'Price is 150 baht\nWarranty 1 year\nSigned'
  const r = diffRanges(a, b)
  assert.deepEqual(r.del.map(([s, e]) => a.slice(s, e)), ['100'])
  assert.deepEqual(r.ins.map(([s, e]) => b.slice(s, e)).join('').trim(), '150Warranty 1 year')
  assert.deepEqual(r.ghosts.map(g => [b.slice(g.at, g.at + 3), g.text]), [['150', '100']])
  assert.equal(r.changes, 2)
})

test('rewritten sentence is one block, not word-by-word', () => {
  const a = 'Keep. This clause will be removed. End'
  const b = 'Keep. Warranty period is 1 year. End'
  const r = diffRanges(a, b)
  assert.equal(r.changes, 1)
  assert.deepEqual(r.del.map(([s, e]) => a.slice(s, e)), ['This clause will be removed'])
  assert.deepEqual(r.ins.map(([s, e]) => b.slice(s, e)), ['Warranty period is 1 year'])
  assert.deepEqual(r.ghosts, [{ at: 6, text: 'This clause will be removed' }])
})

test('mapRange keeps only shared text, both directions', () => {
  const a = 'Price is 100 baht', b = 'Price is 150 baht'
  const { common } = diffRanges(a, b)
  const slice = (s: string, rs: [number, number][]) => rs.map(([x, y]) => s.slice(x, y)).join('|')
  assert.equal(slice(b, mapRange(common, 0, a.length, true)), 'Price is | baht')
  assert.equal(slice(a, mapRange(common, 6, b.length, false)), 'is | baht')
})

test('mapPoint: exact in shared text, next shared text inside a change', () => {
  const a = 'Intro\nOld para\nEnd', b = 'Intro\nNew longer para here\nEnd'
  const { common } = diffRanges(a, b)
  assert.equal(mapPoint(common, a.indexOf('End'), true), b.indexOf('End'))
  assert.equal(mapPoint(common, b.indexOf('End'), false), a.indexOf('End'))
  const p = mapPoint(common, a.indexOf('Old'), true) // inside a change: lands within the rewritten paragraph
  assert.ok(p >= b.indexOf('New') && p <= b.indexOf('End'), `got ${p}`)
})

test('identical and whitespace-only', () => {
  assert.equal(diffRanges('a b', 'a b').changes, 0)
  assert.equal(diffRanges('a b', 'a  b').changes, 0)
})
