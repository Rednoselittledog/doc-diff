import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diffRanges, mapRange, snapToWords } from '../app/utils/diff.ts'
import { mapY, monotonic } from '../app/utils/scroll.ts'
import { TH, lang, t } from '../app/utils/i18n.ts'
import { markdownHtml } from '../app/utils/markdown.ts'
import { isSafeHref, missingTextNote, openError, orderNote } from '../app/utils/text.ts'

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

test('identical and whitespace-only', () => {
  assert.equal(diffRanges('a b', 'a b').changes, 0)
  assert.equal(diffRanges('a b', 'a  b').changes, 0)
})

test('Thai is compared by whole words, not characters', () => {
  const a = 'การรับประกันสินค้ามีระยะเวลาหนึ่งปี', b = 'การรับประกันสินค้ามีระยะเวลาสองปี'
  const r = diffRanges(a, b)
  assert.deepEqual(r.del.map(([s, e]) => a.slice(s, e)), ['หนึ่ง'])
  assert.deepEqual(r.ins.map(([s, e]) => b.slice(s, e)), ['สอง'])
})

test('snapToWords widens partial highlights to whole words', () => {
  const t = 'เวลาหนึ่งปี', at = t.indexOf('หนึ่ง')
  assert.deepEqual(snapToWords(t, [[at, at + 4]]).map(([s, e]) => t.slice(s, e)), ['หนึ่ง'])
  assert.deepEqual(snapToWords('one two', []), [])
})

test('only web, mail, phone and in-document links stay clickable', () => {
  for (const ok of ['https://example.com', 'mailto:a@example.com', 'tel:123', '#clause-2']) assert.ok(isSafeHref(ok), ok)
  for (const bad of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'vbscript:x']) assert.ok(!isSafeHref(bad), bad)
})

test('missing text is reported for scans, fully or by page', () => {
  assert.equal(missingTextNote('a.pdf', ['text', 'more']), '')
  assert.match(missingTextNote('a.pdf', ['', ' \n']), /no readable text \(is it a scan/)
  assert.match(missingTextNote('a.pdf', ['text', '', 'x', '']), /page 2, 4/)
})

test('synced scrolling stays aligned past a long insertion and reaches both ends', () => {
  // Shared text at 100 and 200 in the old document; 1000px were inserted between them in the new one.
  const an: [number, number][] = [[0, 0], [100, 100], [200, 1200], [300, 1300]]
  assert.equal(mapY(an, 1200, false), 200)
  assert.equal(mapY(an, 1250, false), 250)
  assert.equal(mapY(an, 650, false), 150) // halfway through the insertion: halfway between, not stuck
  assert.equal(mapY(an, 300, true), 1300)
  assert.equal(mapY(an, 0, true), 0)
})

test('monotonic drops anchors that run backwards', () => {
  assert.deepEqual(monotonic([[10, 10], [20, 900], [30, 30], [40, 40]]), [[10, 10], [30, 30], [40, 40]])
  assert.deepEqual(monotonic([]), [])
})

test('unrelated long texts stop at the time limit and still cover everything', () => {
  let seed = 1
  const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647
  const doc = () => Array.from({ length: 6000 }, (_, i) => `w${Math.floor(rnd() * 40)}${i % 12 === 11 ? '\n' : ' '}`).join('')
  const a = `Same title\n${doc()}`, b = `Same title\n${doc()}`
  const t = Date.now()
  const r = diffRanges(a, b, 100)
  assert.ok(Date.now() - t < 2000, `took ${Date.now() - t} ms`)
  assert.equal(r.coarse, true)
  // Rebuilding `b` from shared + inserted text proves no part was lost; whitespace-only edits aren't marked.
  const seen = new Uint8Array(b.length)
  for (const [, s, n] of r.common) seen.fill(1, s, s + n)
  for (const [s, e] of r.ins) seen.fill(1, s, e)
  assert.equal([...b].filter((c, i) => c.trim() && !seen[i]).length, 0)
})

test('a file that will not open says why', () => {
  assert.match(openError('a.pdf', Object.assign(new Error('x'), { name: 'PasswordException' })), /password protected/)
  assert.match(openError('a.docx', new Error('bad zip')), /a\.docx couldn't be opened/)
})

test('a removed line is shown under the line before it, not inside the next one', () => {
  const a = 'First line\nSecond goes away\nCell', b = 'First line\nCell'
  const { ghosts } = diffRanges(a, b)
  assert.equal(ghosts.length, 1)
  assert.equal(ghosts[0]!.line, true)
  assert.equal(b.slice(0, ghosts[0]!.at), 'First line')
  assert.equal(ghosts[0]!.text.trim(), 'Second goes away')
})

test('the order note names both files, and warns when dates are too close to tell', () => {
  const f = (name: string, lastModified: number) => new File(['x'], name, { lastModified })
  assert.match(orderNote(f('a.docx', 0), f('b.docx', 86_400_000 * 40)), /Before: a\.docx, .*After: b\.docx/)
  assert.match(orderNote(f('a.docx', 1000), f('b.docx', 5000)), /nearly the same date/)
})

test('every Thai line keeps the names of its English line', () => {
  const names = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort()
  for (const [en, th] of Object.entries(TH)) assert.deepEqual(names(th), names(en), en)
  lang.value = 'th'
  assert.equal(t('{i} of {n}', { i: 2, n: 8 }), '2 จาก 8')
  lang.value = 'en'
})

test('Markdown from a file cannot run code or fetch pictures', () => {
  const html = markdownHtml('---\ntitle: x\n---\n# Hi <img src=x onerror=alert(1)>\n\n<script>alert(1)</script>\n\n![logo](https://a.test/b.png) a<br>b\n')
  assert.doesNotMatch(html, /<(script|img)/i)
  assert.match(html, /^<pre>---\ntitle: x\n---<\/pre><h1>Hi &#60;img/)
  assert.match(html, /&#60;script&#62;.*logo.*a<br>b/s)
})
