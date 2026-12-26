import { diffArrays } from 'diff'

export type Range = [number, number]
/** Removed text and where it goes in `b`; `line` when a whole line went, so it is shown on its own line. */
export interface Ghost { at: number, text: string, line?: true }
/** One change: its range in `a` and in `b` (either may be empty). */
export interface Block { a: Range, b: Range }

// Dictionary-based word breaks, so Thai (written without spaces) is compared by word, not by character.
const segmenter = new Intl.Segmenter('th', { granularity: 'word' })
const words = (s: string) => Array.from(segmenter.segment(s), w => w.segment)

const lines = (s: string) => s.split(/(?<=\n)/)

type Part = { value: string[], added?: boolean, removed?: boolean }
/**
 * Word diff, which takes quadratic time on unrelated texts. Past `limit` ms, compare by line and refine only
 * the small rewritten stretches by word; if even lines take too long, call everything rewritten.
 */
function diffParts(a: string, b: string, limit: number): { parts: Part[], coarse: boolean } {
  const byWord = diffArrays(words(a), words(b), { timeout: limit })
  if (byWord) return { parts: byWord, coarse: false }
  const byLine: Part[] = diffArrays(lines(a), lines(b), { timeout: limit })
    ?? [{ value: [a], removed: true }, { value: [b], added: true }]
  const end = Date.now() + limit
  const parts: Part[] = []
  for (let i = 0; i < byLine.length; i++) {
    const p = byLine[i]!, q = byLine[i + 1]
    const x = p.value.join(''), y = q?.value.join('') ?? ''
    const small = p.removed && q?.added && x.length + y.length < 4000 && Date.now() < end
    if (small) { parts.push(...diffArrays(words(x), words(y))); i++ }
    else parts.push(p)
  }
  return { parts, coarse: true }
}

/** Grow each range to whole words, merging ranges that then touch. */
export function snapToWords(text: string, ranges: Range[]): Range[] {
  const out: Range[] = []
  let at = 0
  for (const w of words(text)) {
    const start = at, end = at += w.length
    if (!ranges.some(([x, y]) => x < end && y > start)) continue
    const last = out.at(-1)
    if (last?.[1] === start) last[1] = end
    else out.push([start, end])
  }
  return out
}

/**
 * Word-level diff of two plain strings, grouped into change blocks (like GitHub):
 * neighbouring edits separated only by whitespace become one deleted range + one inserted range.
 * del: ranges in `a` that were removed; ins: ranges in `b` that were added;
 * ghosts: removed text anchored at its position in `b` (to show deletions inside the new doc).
 * Whitespace-only changes are ignored (extraction noise).
 */
export function diffRanges(a: string, b: string, limit = 4000) {
  const del: Range[] = [], ins: Range[] = [], ghosts: Ghost[] = []
  const common: Common[] = []
  const blocks: Block[] = []
  let ia = 0, ib = 0
  let blk: { a0: number, a1: number, b0: number, b1: number, hasDel: boolean, hasIns: boolean } | null = null
  const flush = () => {
    if (!blk) return
    if (blk.hasDel) {
      const text = a.slice(blk.a0, blk.a1), afterBreak = b[blk.b0 - 1] === '\n'
      del.push([blk.a0, blk.a1])
      // A removed line belongs under the line before it, not inside whatever follows (a table cell, say).
      if (!blk.hasIns && (afterBreak || text.startsWith('\n'))) ghosts.push({ at: blk.b0 - (afterBreak ? 1 : 0), text, line: true })
      else ghosts.push({ at: blk.b0, text })
    }
    if (blk.hasIns) ins.push([blk.b0, blk.b1])
    blocks.push({ a: [blk.a0, blk.a1], b: [blk.b0, blk.b1] })
    blk = null
  }
  const { parts, coarse } = diffParts(a, b, limit)
  for (const p of parts) {
    const value = p.value.join('')
    const len = value.length
    const real = value.trim() !== ''
    if ((p.added || p.removed) && real) {
      blk ??= { a0: ia, a1: ia, b0: ib, b1: ib, hasDel: false, hasIns: false }
      if (p.removed) { blk.a1 = ia + len; blk.hasDel = true }
      else { blk.b1 = ib + len; blk.hasIns = true }
    }
    else if (!p.added && !p.removed && real) flush()
    if (!p.added && !p.removed) common.push([ia, ib, len])
    if (!p.added) ia += len
    if (!p.removed) ib += len
  }
  flush()
  return { del, ins, ghosts, blocks, changes: blocks.length, common, coarse }
}

/** Text present in both docs: [startInA, startInB, length]. */
export type Common = [number, number, number]

/** Map [x,y) of one side onto the other side's ranges, keeping only text both sides share. */
export function mapRange(common: Common[], x: number, y: number, fromA: boolean): Range[] {
  const out: Range[] = []
  for (const [a0, b0, len] of common) {
    const [src, dst] = fromA ? [a0, b0] : [b0, a0]
    const s = Math.max(x, src), e = Math.min(y, src + len)
    if (s < e) out.push([dst + s - src, dst + e - src])
  }
  return out
}
