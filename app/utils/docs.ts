import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { renderAsync } from 'docx-preview'
import mammoth from 'mammoth'
import type { Ghost, Range } from './diff'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const UNSUPPORTED = 'Only .docx, .pdf and .txt are supported (re-save old .doc files as .docx).'
const extOf = (f: File) => f.name.split('.').pop()!.toLowerCase()

/** Plain text for the GitHub-style text views. */
export async function toText(file: File): Promise<string> {
  const ext = extOf(file)
  if (ext === 'txt') return file.text()
  const buf = await file.arrayBuffer()
  if (ext === 'docx') return (await mammoth.extractRawText({ arrayBuffer: buf })).value
  if (ext === 'pdf') {
    const pdf = await pdfjs.getDocument({ data: buf }).promise
    let out = ''
    for (let p = 1; p <= pdf.numPages; p++) {
      const { items } = await (await pdf.getPage(p)).getTextContent()
      out += items.map(i => ('str' in i ? i.str + (i.hasEOL ? '\n' : '') : '')).join('') + '\n'
    }
    return out
  }
  throw new Error(UNSUPPORTED)
}

/** Normalize so whitespace-only extraction noise doesn't show as changes. */
export const cleanText = (t: string) =>
  t.replace(/\r/g, '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n') + '\n'

/** Render the document with its real layout into `el`. */
export async function renderDoc(file: File, el: HTMLElement) {
  const ext = extOf(file)
  if (ext === 'docx') return renderAsync(file, el, el, { inWrapper: true, ignoreLastRenderedPageBreak: true })
  if (ext === 'txt') {
    const pre = document.createElement('pre')
    pre.className = 'txt-page'
    pre.textContent = await file.text()
    return el.append(pre)
  }
  if (ext !== 'pdf') throw new Error(UNSUPPORTED)
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
  for (let p = 1; p <= pdf.numPages; p++) {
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
    await page.render({ canvas, viewport, transform: [k, 0, 0, k, 0, 0] }).promise
    await new pdfjs.TextLayer({ textContentSource: await page.getTextContent(), container: layer, viewport }).render()
  }
}

/** Visible text nodes, in document order. Their texts joined by '\n' are what gets diffed. */
export function textNodes(el: HTMLElement): Text[] {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode: n => (n.nodeValue && !/^(STYLE|SCRIPT)$/.test(n.parentNode!.nodeName) ? 1 : 2),
  })
  const out: Text[] = []
  while (w.nextNode()) out.push(w.currentNode as Text)
  return out
}

type Op = { start: number, end: number, cls: string, text?: string }
/** A text node and where it starts in the joined (diffed) text. Ghost text is not indexed. */
export type Seg = { node: Text, start: number }

/**
 * Wrap ranges of the joined text in <mark class=cls>, and insert ghost (deleted) text at points.
 * Offsets refer to nodes' texts joined by '\n'. Returns the offset index of the resulting text nodes.
 */
export function applyMarks(nodes: Text[], ranges: Range[], cls: string, ghosts: Ghost[] = []): Seg[] {
  const ops: Op[] = [
    ...ghosts.map(g => ({ start: g.at, end: g.at, cls: 'del ghost', text: g.text })),
    ...ranges.map(([start, end]) => ({ start, end, cls })),
  ].sort((x, y) => x.start - y.start || x.end - y.end) // ghosts (zero-width) before a range at the same spot
  const index: Seg[] = []
  let off = 0, k = 0
  for (const n of nodes) {
    const t = n.nodeValue!, s = off, e = off + t.length
    off = e + 1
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

/** Selection range -> [start, end) in the joined text, or null if it touches no indexed text. */
export function rangeToOffsets(index: Seg[], r: Range): [number, number] | null {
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
