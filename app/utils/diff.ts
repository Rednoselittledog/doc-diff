import { diffWordsWithSpace } from 'diff'

export type Range = [number, number]
export interface Ghost { at: number, text: string }

/**
 * Word-level diff of two plain strings, grouped into change blocks (like GitHub):
 * neighbouring edits separated only by whitespace become one deleted range + one inserted range.
 * del: ranges in `a` that were removed; ins: ranges in `b` that were added;
 * ghosts: removed text anchored at its position in `b` (to show deletions inside the new doc).
 * Whitespace-only changes are ignored (extraction noise).
 */
export function diffRanges(a: string, b: string) {
  const del: Range[] = [], ins: Range[] = [], ghosts: Ghost[] = []
  const common: Common[] = []
  let ia = 0, ib = 0, changes = 0
  let blk: { a0: number, a1: number, b0: number, b1: number, hasDel: boolean, hasIns: boolean } | null = null
  const flush = () => {
    if (!blk) return
    if (blk.hasDel) { del.push([blk.a0, blk.a1]); ghosts.push({ at: blk.b0, text: a.slice(blk.a0, blk.a1) }) }
    if (blk.hasIns) ins.push([blk.b0, blk.b1])
    changes++
    blk = null
  }
  // ponytail: word diff over whole docs is O(N*D); fine for tens of pages, slow for huge heavily-changed docs.
  for (const p of diffWordsWithSpace(a, b)) {
    const len = p.value.length
    const real = p.value.trim() !== ''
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
  return { del, ins, ghosts, changes, common }
}

/** Text present in both docs: [startInA, startInB, length]. */
export type Common = [number, number, number]

/** Map one offset to the other side: exact inside shared text, else the start of the next shared text. */
export function mapPoint(common: Common[], x: number, fromA: boolean): number {
  let last = 0
  for (const [a0, b0, len] of common) {
    const [src, dst] = fromA ? [a0, b0] : [b0, a0]
    if (x < src) return dst
    if (x < src + len) return dst + x - src
    last = dst + len
  }
  return last
}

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
