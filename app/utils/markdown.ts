import { Marked } from 'marked'

const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)
const md = new Marked({
  gfm: true,
  renderer: {
    // HTML inside the file is shown as text: it must not run here, and hiding it would hide edits.
    html: ({ text, block }) => /^<br\s*\/?>$/i.test(text.trim()) ? '<br>' : block ? `<p>${esc(text.trim())}</p>` : esc(text),
    // A picture on another server would tell that server the file was opened.
    image: ({ text, href }) => `<span class="md-img">${esc(text || href)}</span>`,
  },
})

/** Markdown as HTML. The leading `---` settings block, if any, stays readable as it was written. */
export function markdownHtml(source: string): string {
  const [front = ''] = /^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(source) ?? []
  return (front && `<pre>${esc(front.trim())}</pre>`) + md.parse(source.slice(front.length), { async: false })
}
