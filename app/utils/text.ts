const SAFE_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:']

/** Links come from the opened document, so `javascript:` and friends must never stay clickable. */
export function isSafeHref(href: string): boolean {
  try { return SAFE_PROTOCOLS.includes(new URL(href, 'https://relative.invalid').protocol) }
  catch { return false }
}

/** Why a document can't be fully compared, given the text of each page; '' when every page has text. */
export function missingTextNote(name: string, pages: string[]): string {
  const missing = pages.flatMap((t, i) => (t.trim() ? [] : [i + 1]))
  if (!missing.length) return ''
  if (missing.length === pages.length) return `${name} has no readable text (is it a scan?), so it can't be compared.`
  return `${name}: no readable text on page ${missing.join(', ')} (scanned or blank), so differences there won't show.`
}
