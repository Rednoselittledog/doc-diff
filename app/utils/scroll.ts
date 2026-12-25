/** The same text's vertical position in both documents: [y in old, y in new]. */
export type Anchor = [number, number]

/**
 * Longest run of anchors that goes down the page in both documents. Text order isn't always visual order
 * (PDF footers, table cells), and one stray pair would otherwise bend everything around it.
 */
export function monotonic(anchors: Anchor[]): Anchor[] {
  const pts = [...anchors].sort((p, q) => p[0] - q[0] || q[1] - p[1])
  const tails: number[] = [], prev: number[] = [] // tails[k]: index of the lowest end of a run of length k+1
  pts.forEach(([, y], i) => {
    let lo = 0, hi = tails.length
    while (lo < hi) { const m = (lo + hi) >> 1; if (pts[tails[m]!]![1] < y) lo = m + 1; else hi = m }
    prev[i] = lo ? tails[lo - 1]! : -1
    tails[lo] = i
  })
  const out: Anchor[] = []
  for (let i = tails.at(-1) ?? -1; i >= 0; i = prev[i]!) out.push(pts[i]!)
  return out.reverse()
}

/** Map a height in one document to the other, moving evenly between the two nearest anchors. */
export function mapY(anchors: Anchor[], y: number, fromA: boolean): number {
  const s = fromA ? 0 : 1, d = 1 - s
  let lo = 0, hi = anchors.length - 1
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (anchors[m]![s]! <= y) lo = m; else hi = m }
  const p = anchors[lo]!, q = anchors[hi]!
  const span = q[s]! - p[s]!
  return span ? p[d]! + (y - p[s]!) / span * (q[d]! - p[d]!) : p[d]!
}
