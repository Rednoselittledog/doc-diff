import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { renderAsync } from 'docx-preview'
import mammoth from 'mammoth'
import { snapToWords } from './diff'
import type { Common, Ghost, Range } from './diff'
import { monotonic } from './scroll'
import type { Anchor } from './scroll'
import { isSafeHref } from './text'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export const UNSUPPORTED = 'Only .docx, .pdf and .txt are supported (re-save old .doc files as .docx).'
const extOf = (f: File) => f.name.split('.').pop()!.toLowerCase()

/** Plain text of each PDF page; other formats count as one page. */
export async function pageTexts(file: File): Promise<string[]> {
  const ext = extOf(file)
  if (ext === 'txt') return [await file.text()]
  const buf = await file.arrayBuffer()
  if (ext === 'docx') return [(await mammoth.extractRawText({ arrayBuffer: buf })).value]
  if (ext === 'pdf') {
    const pdf = await pdfjs.getDocument({ data: buf }).promise
    const out: string[] = []
    for (let p = 1; p <= pdf.numPages; p++) {
      const { items } = await (await pdf.getPage(p)).getTextContent()
      out.push(items.map(i => ('str' in i ? i.str + (i.hasEOL ? '\n' : '') : '')).join(''))
    }
    return out
  }
  throw new Error(UNSUPPORTED)
}

/** Normalize so whitespace-only extraction noise doesn't show as changes. */
export const cleanText = (t: string) =>
  t.replace(/\r/g, '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n') + '\n'

/** Render the document with its real layout into `el`; stops early once `wanted` says no. */
export async function renderDoc(file: File, el: HTMLElement, wanted: () => boolean) {
  const ext = extOf(file)
  if (ext === 'docx') {
    // renderAltChunks off: embedded HTML would run its scripts in this page's origin.
    await renderAsync(file, el, el, { inWrapper: true, ignoreLastRenderedPageBreak: true, renderAltChunks: false })
    for (const a of el.querySelectorAll('a[href]')) if (!isSafeHref(a.getAttribute('href')!)) a.removeAttribute('href')
    return
  }
  if (ext === 'txt') {
    const pre = document.createElement('pre')
    pre.className = 'txt-page'
    pre.textContent = await file.text()
    el.append(pre)
    return
  }
  if (ext !== 'pdf') throw new Error(UNSUPPORTED)
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
  const ruler = document.createElement('canvas').getContext('2d')!
  for (let p = 1; p <= pdf.numPages && wanted(); p++) {
    const page = await pdf.getPage(p)
    const viewport = page.getViewport({ scale: 1.3 })
    const div = document.createElement('div')
    div.className = 'pdf-page'
    div.style.width = `${viewport.width}px`
    div.style.height = `${viewport.height}px`
    div.style.setProperty('--scale-factor', String(viewport.scale))
    div.style.setProperty('--total-scale-factor', String(viewport.scale))
    // ponytail: fixed 2x oversample keeps text sharp up to ~200% zoom; re-render per zoom level if more is needed.
    const k = 2
    const canvas = document.createElement('canvas')
    canvas.width = viewport.width * k
    canvas.height = viewport.height * k
    canvas.style.width = `${viewport.width}px`
    canvas.style.height = `${viewport.height}px`
    const layer = document.createElement('div')
    layer.className = 'textLayer'
    div.append(canvas, layer)
    el.append(div)
    // 'print' because 'display' waits for screen frames, which stop while the tab is in the background.
    await page.render({ canvas, viewport, transform: [k, 0, 0, k, 0, 0], intent: 'print' }).promise
    const content = await page.getTextContent()
    const text = new pdfjs.TextLayer({ textContentSource: content, container: layer, viewport })
    await text.render()
    // The layer is laid out in a stand-in font; the PDF's own font puts each letter where it is drawn.
    const items = content.items.filter(i => 'str' in i)
    text.textDivs.forEach((d, i) => {
      const it = items[i]
      if (!it?.str || !it.width || it.str !== d.textContent) return
      const family = `"${it.fontName}", ${d.style.fontFamily}`
      ruler.font = `100px ${family}`
      const size = Math.hypot(it.transform[2], it.transform[3])
      const w = ruler.measureText(it.str).width * size / 100
      if (!w || content.styles[it.fontName]?.vertical) return
      d.style.fontFamily = family
      d.style.setProperty('--scale-x', String(it.width / w))
    })
  }
}

/**
 * Visible text nodes in document order, indexed into the joined text that gets diffed.
 * Word splits a paragraph into arbitrary runs (even mid-word), so nodes of one <p> join directly;
 * anything else (new paragraph, <br>, PDF text item) is separated by '\n'.
 */
export function indexText(el: HTMLElement): { segs: Seg[], text: string } {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  const segs: Seg[] = []
  let text = '', prev: Element | null = null
  while (w.nextNode()) {
    const n = w.currentNode
    if (n.nodeName === 'BR') prev = null
    if (n.nodeType !== Node.TEXT_NODE || !n.nodeValue || /^(STYLE|SCRIPT)$/.test(n.parentNode!.nodeName)) continue
    const p = n.parentElement!.closest('p')
    if (segs.length && (!p || p !== prev)) text += '\n'
    prev = p
    segs.push({ node: n as Text, start: text.length })
    text += n.nodeValue
  }
  return { segs, text }
}

/** diff2html highlights Thai by character; widen its <ins>/<del> to whole words. */
export function snapTextHighlights(el: HTMLElement) {
  for (const line of el.querySelectorAll('.d2h-code-line-ctn')) {
    const mark = line.querySelector('ins, del')
    if (!mark) continue
    const text = line.textContent!
    const ranges: Range[] = []
    let at = 0
    for (const n of line.childNodes) {
      const end = at + n.textContent!.length
      if (/^(INS|DEL)$/.test(n.nodeName)) ranges.push([at, end])
      at = end
    }
    const out: (string | Node)[] = []
    at = 0
    for (const [x, y] of snapToWords(text, ranges)) {
      const m = mark.cloneNode() as Element
      m.textContent = text.slice(x, y)
      out.push(text.slice(at, x), m)
      at = y
    }
    line.replaceChildren(...out, text.slice(at))
  }
}

type Op = { start: number, end: number, cls: string, text?: string }
/** A text node and where it starts in the joined (diffed) text. Ghost text is not indexed. */
export type Seg = { node: Text, start: number }

/**
 * Wrap ranges of the joined text in <mark class=cls>, and insert ghost (deleted) text at points.
 * Offsets refer to the text from indexText. Returns the offset index of the resulting text nodes.
 */
export function applyMarks(segs: Seg[], ranges: Range[], cls: string, ghosts: Ghost[] = []): Seg[] {
  const ops: Op[] = [
    ...ghosts.map(g => ({ start: g.at, end: g.at, cls: g.line ? 'del ghost line' : 'del ghost', text: g.text })),
    ...ranges.map(([start, end]) => ({ start, end, cls })),
  ].sort((x, y) => x.start - y.start || x.end - y.end) // ghosts (zero-width) before a range at the same spot
  const index: Seg[] = []
  let k = 0
  for (const { node: n, start: s } of segs) {
    const t = n.nodeValue!, e = s + t.length
    const hits: Op[] = []
    while (k < ops.length) {
      const op = ops[k]!
      const point = op.start === op.end
      if (point ? op.start > e : op.start >= e) break
      hits.push(op)
      if (!point && op.end > e) break // continues into the next node
      k++
    }
    if (!hits.length) { index.push({ node: n, start: s }); continue }
    const piece = (from: number, to: number) => {
      const tn = document.createTextNode(t.slice(from, to))
      if (to > from) index.push({ node: tn, start: s + from })
      return tn
    }
    const frag = document.createDocumentFragment()
    let i = 0
    for (const op of hits) {
      const x = Math.max(op.start, s) - s
      if (op.text === undefined && Math.min(op.end, e) - s <= x) continue // range only spilled over the '\n' joint
      frag.append(piece(i, x))
      const m = document.createElement('mark')
      m.className = op.cls
      if (op.text !== undefined) {
        m.textContent = op.text
        m.title = 'Deleted: ' + op.text
        i = x
      }
      else {
        const y = Math.min(op.end, e) - s
        m.append(piece(x, y))
        i = y
      }
      frag.append(m)
    }
    frag.append(piece(i, t.length))
    n.replaceWith(frag)
  }
  return index
}

/** Take the marks from applyMarks out again, so drawn pages can be compared with another file. */
export function removeMarks(el: HTMLElement) {
  for (const m of el.querySelectorAll('mark.ghost')) m.remove()
  for (const m of el.querySelectorAll('mark.del, mark.ins')) m.replaceWith(...m.childNodes)
  el.normalize()
}

/** Selection range -> [start, end) in the joined text, or null if it touches no indexed text. */
export function rangeToOffsets(index: Seg[], r: globalThis.Range): [number, number] | null {
  let s = -1, e = -1
  for (const g of index) {
    if (!r.intersectsNode(g.node)) { if (s >= 0) break; continue }
    const a = g.node === r.startContainer ? r.startOffset : 0
    const b = g.node === r.endContainer ? r.endOffset : g.node.length
    if (s < 0) s = g.start + a
    e = g.start + b
  }
  return s < 0 || e <= s ? null : [s, e]
}

/** Sorted joined-text ranges -> DOM Ranges (one per text node piece). */
export function offsetsToDomRanges(index: Seg[], ranges: Range[]): globalThis.Range[] {
  const out: globalThis.Range[] = []
  let j = 0
  for (const [x, y] of ranges) {
    while (j < index.length && index[j]!.start + index[j]!.node.length <= x) j++
    for (let k = j; k < index.length && index[k]!.start < y; k++) {
      const g = index[k]!
      const r = document.createRange()
      r.setStart(g.node, Math.max(x, g.start) - g.start)
      r.setEnd(g.node, Math.min(y, g.start + g.node.length) - g.start)
      out.push(r)
    }
  }
  return out
}

/** Height of the character at a joined-text offset inside its scrolling pane; null if it isn't laid out. */
export function offsetTop(index: Seg[], pane: HTMLElement, off: number): number | null {
  if (!index.length) return null
  let lo = 0, hi = index.length - 1 // last piece starting at or before the offset
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (index[m]!.start <= off) lo = m; else hi = m - 1 }
  const g = index[lo]!
  const i = Math.max(0, Math.min(off - g.start, g.node.length - 1))
  const r = document.createRange()
  r.setStart(g.node, i)
  r.setEnd(g.node, i + 1)
  const box = r.getBoundingClientRect()
  return box.height ? box.top - pane.getBoundingClientRect().top + pane.scrollTop : null
}

/** Pair up the heights of shared text in both panes, for synced scrolling. */
export function buildAnchors(ia: Seg[], ib: Seg[], common: Common[], paneA: HTMLElement, paneB: HTMLElement): Anchor[] {
  const pts: Anchor[] = []
  let k = 0
  for (const [a0, b0, len] of common) {
    if (len < 12) continue // stray words matched inside rewritten text would pull the panes apart
    const offs = [a0, a0 + len - 1]
    while (k < ia.length && ia[k]!.start < a0) k++
    for (; k < ia.length && ia[k]!.start < a0 + len; k++) offs.push(ia[k]!.start)
    for (const off of offs) {
      const ya = offsetTop(ia, paneA, off), yb = offsetTop(ib, paneB, b0 + off - a0)
      if (ya !== null && yb !== null && ya > 0 && yb > 0 && ya < paneA.scrollHeight && yb < paneB.scrollHeight) pts.push([ya, yb])
    }
  }
  return [[0, 0], ...monotonic(pts), [paneA.scrollHeight, paneB.scrollHeight]]
}
