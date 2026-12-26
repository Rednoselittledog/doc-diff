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

/** Say what is wrong with a file that wouldn't open, and what to do about it. */
export function openError(name: string, e: unknown): string {
  const err = e as Error
  if (err?.name === 'PasswordException') return `${name} is password protected. Save a copy without the password, then add that copy.`
  return `${name} couldn't be opened. It may be damaged: open it in its own app, save it again, then retry.`
}

const fileDate = (f: File) => new Date(f.lastModified).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Say how two files were put in order. Files saved within a minute of each other were likely downloaded together, so their dates prove little. */
export function orderNote(before: File, after: File): string {
  if (after.lastModified - before.lastModified < 60_000) return 'These files have nearly the same date, so check that Before is the old version.'
  return `Ordered by file date. Before: ${before.name}, ${fileDate(before)}. After: ${after.name}, ${fileDate(after)}.`
}

export const fileSize = ({ size }: File) =>
  size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`
