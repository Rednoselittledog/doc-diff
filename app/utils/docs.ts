import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { snapToWords } from './diff'
import type { Common, Ghost, Range } from './diff'
import { monotonic } from './scroll'
import type { Anchor } from './scroll'
import { t } from './i18n'
import { isSafeHref } from './text'

// The readers are most of the app's code, so each loads with the first file that needs it, not with the page.
async function loadPdfjs() {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  return pdfjs
}

export const FILE_TYPES = '.docx, .pdf, .txt, .md'
export const unsupported = () => t('Only .docx, .pdf, .txt and .md are supported (re-save old .doc files as .docx).')
const extOf = (f: File) => f.name.split('.').pop()!.toLowerCase().replace('markdown', 'md')

/** Plain text of each PDF page; other formats count as one page. */
export async function pageTexts(file: File): Promise<string[]> {
  const ext = extOf(file)
  if (ext === 'txt' || ext === 'md') return [await file.text()]
  const buf = await file.arrayBuffer()
  if (ext === 'docx') return [(await (await import('mammoth')).default.extractRawText({ arrayBuffer: buf })).value]
  if (ext === 'pdf') {
    const pdf = await (await loadPdfjs()).getDocument({ data: buf }).promise
    const out: string[] = []
    for (let p = 1; p <= pdf.numPages; p++) {
      const { items } = await (await pdf.getPage(p)).getTextContent()
      out.push(items.map(i => ('str' in i ? i.str + (i.hasEOL ? '\n' : '') : '')).join(''))
    }
    pdf.loadingTask.destroy()
    return out
  }
  throw new Error(unsupported())
}

/** The same for a document already drawn, without opening the file again. */
export const drawnTexts = (host: HTMLElement) => {
  const pages = [...host.querySelectorAll('.pdf-page')]
  return pages.length ? pages.map(p => p.textContent!) : [indexText(host).text]
}

/** Normalize so whitespace-only extraction noise doesn't show as changes. */
export const cleanText = (t: string) =>
  t.replace(/\r/g, '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n') + '\n'

const LINE = 'p, li, h1, h2, h3, h4, h5, h6, td, th, pre'
const BOX = /^(P|UL|OL|PRE|BLOCKQUOTE|TABLE|H\d|HR)$/

/** A Markdown file as one page, with the line wrapping of the source taken out so re-wrapped text doesn't count as changed. */
async function markdownPage(source: string): Promise<HTMLElement> {
  const { markdownHtml } = await import('./markdown')
  const page = document.createElement('div')
  page.className = 'md-page'
  page.innerHTML = markdownHtml(source)
  for (const a of page.querySelectorAll('a')) {
    // Links inside the file's own folder lead nowhere here, and following one would leave the comparison.
    const href = a.getAttribute('href') ?? ''
    if (/^(https?:|mailto:|tel:)/i.test(href) && isSafeHref(href)) Object.assign(a, { target: '_blank', rel: 'noopener noreferrer' })
    else a.removeAttribute('href')
  }
  const w = document.createTreeWalker(page, NodeFilter.SHOW_TEXT)
  const texts: Text[] = []
  while (w.nextNode()) texts.push(w.currentNode as Text)
  for (const n of texts) {
    if (n.parentElement!.closest('pre')) continue
    const gap = !n.data.trim() && (!n.parentElement!.closest(LINE) || [n.previousSibling, n.nextSibling].some(s => s && BOX.test(s.nodeName)))
    if (gap) n.remove()
    else n.data = n.data.replace(/\s+/g, ' ')
  }
  return page
}

/** Render the document with its real layout into `el`; stops early once `wanted` says no. */
export async function renderDoc(file: File, el: HTMLElement, wanted: () => boolean) {
  const ext = extOf(file)
  if (ext === 'docx') {
    // renderAltChunks off: embedded HTML would run its scripts in this page's origin.
    const { renderAsync } = await import('docx-preview')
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
  if (ext === 'md') return el.append(await markdownPage(await file.text()))
  if (ext !== 'pdf') throw new Error(unsupported())
  await renderPdf(file, el, wanted)
}

/** Open PDFs by the element holding their pages. */
const pdfs = new WeakMap<HTMLElement, { watch: () => void, close: () => void }>()
/** Call after moving a drawn document to another pane or zooming it: the pages near the view are drawn to suit. */
export const watchPages = (host: HTMLElement) => pdfs.get(host)?.watch()
export const closeDoc = (host: HTMLElement) => pdfs.get(host)?.close()

/**
 * Every page gets its size and its text at once, which is all a comparison needs. The picture is drawn only near
 * the view and thrown away after: one page takes up to 14 MB, so a long file drawn whole would crash a phone.
 */
async function renderPdf(file: File, el: HTMLElement, wanted: () => boolean) {
  const { getDocument, TextLayer } = await loadPdfjs()
  const pdf = await getDocument({ data: await file.arrayBuffer() }).promise
  const ruler = document.createElement('canvas').getContext('2d')!
  const pages = new Map<Element, { show: () => void, hide: () => void }>()
  let near: IntersectionObserver | undefined
  pdfs.set(el, {
    watch() {
      near?.disconnect()
      near = new IntersectionObserver((list) => {
        for (const e of list) pages.get(e.target)?.[e.isIntersecting ? 'show' : 'hide']()
      }, { root: el.closest('.doc-body'), rootMargin: '100% 0px' })
      for (const div of pages.keys()) near.observe(div)
    },
    close() {
      near?.disconnect()
      for (const p of pages.values()) p.hide()
      pdfs.delete(el)
      pdf.loadingTask.destroy()
    },
  })
  watchPages(el)

  for (let p = 1; p <= pdf.numPages && wanted(); p++) {
    const page = await pdf.getPage(p)
    const viewport = page.getViewport({ scale: 1.3 })
    const div = document.createElement('div')
    div.className = 'pdf-page'
    div.style.width = `${viewport.width}px`
    div.style.height = `${viewport.height}px`
    div.style.setProperty('--scale-factor', String(viewport.scale))
    div.style.setProperty('--total-scale-factor', String(viewport.scale))
    const layer = document.createElement('div')
    layer.className = 'textLayer'
    div.append(layer)
    el.append(div)
    const content = await page.getTextContent()
    const text = new TextLayer({ textContentSource: content, container: layer, viewport })
    await text.render()
    const items = content.items.filter(i => 'str' in i)
    const lines = text.textDivs.flatMap((d, i) => {
      const it = items[i]
      return it?.str && it.width && it.str === d.textContent && !content.styles[it.fontName]?.vertical ? [{ d, it }] : []
    })
    // The layer is laid out in a stand-in font; the PDF's own font, loaded by drawing, puts each letter where it is drawn.
    const align = () => {
      for (const { d, it } of lines.splice(0)) {
        const family = `"${it.fontName}", ${d.style.fontFamily}`
        ruler.font = `100px ${family}`
        const w = ruler.measureText(it.str).width * Math.hypot(it.transform[2], it.transform[3]) / 100
        if (!w) continue
        d.style.fontFamily = family
        d.style.setProperty('--scale-x', String(it.width / w))
      }
    }

    let shown: HTMLCanvasElement | undefined // in the page
    let task: ReturnType<typeof page.render> | undefined // being drawn
    let timer: ReturnType<typeof setTimeout> | undefined
    let sharp = 0
    const free = (c?: HTMLCanvasElement) => { if (c) { c.remove(); c.width = c.height = 0 } } // Safari keeps the picture for a while otherwise
    const draw = async () => {
      // As many pixels as this zoom needs on this screen, and no more than 2x: past that, memory costs more than it shows.
      const k = Math.min(2, Math.max(1, Number(el.parentElement?.style.zoom || 1) * devicePixelRatio))
      if (k <= sharp) return
      task?.cancel()
      sharp = k
      const canvas = document.createElement('canvas')
      canvas.width = viewport.width * k
      canvas.height = viewport.height * k
      const mine = task = page.render({ canvas, viewport, transform: [k, 0, 0, k, 0, 0] })
      try { await mine.promise }
      catch (e) {
        free(canvas)
        if (task === mine) { sharp = 0; console.warn(`Page ${p} of ${file.name} could not be drawn`, e) }
        return
      }
      if (task !== mine) return free(canvas)
      task = undefined
      free(shown)
      div.prepend(shown = canvas)
      align()
    }
    // Pages that only fly past are not worth drawing.
    const show = () => { clearTimeout(timer); timer = setTimeout(draw, 100) }
    const hide = () => {
      clearTimeout(timer)
      const old = task
      task = undefined
      old?.cancel()
      free(shown)
      shown = undefined
      sharp = 0
    }
    pages.set(div, { show, hide })
    near?.observe(div)
  }
  if (!wanted()) closeDoc(el)
}

/**
 * Visible text nodes in document order, indexed into the joined text that gets diffed.
 * Word splits a paragraph into arbitrary runs (even mid-word), so nodes of one <p> (or Markdown line) join directly;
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
    const p = n.parentElement!.closest(LINE)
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
    const str = n.nodeValue!, e = s + str.length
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
      const tn = document.createTextNode(str.slice(from, to))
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
        m.title = t('Deleted: {text}', { text: op.text })
        i = x
      }
      else {
        const y = Math.min(op.end, e) - s
        m.append(piece(x, y))
        i = y
      }
      frag.append(m)
    }
    frag.append(piece(i, str.length))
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
