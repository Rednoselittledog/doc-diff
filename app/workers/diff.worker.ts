import { createTwoFilesPatch } from 'diff'
import { html } from 'diff2html'
import type { Diff2HtmlConfig } from 'diff2html'
import { diffRanges } from '../utils/diff'

export interface TextJob { names: [string, string], context: number, options: Diff2HtmlConfig }

// Off the main thread, so the page stays usable while long documents are compared.
addEventListener('message', (e: MessageEvent<{ a: string, b: string, text?: TextJob }>) => {
  const { a, b, text } = e.data
  if (!text) return postMessage(diffRanges(a, b))
  const patch = createTwoFilesPatch(...text.names, a, b, '', '', { context: text.context, timeout: 4000 })
  if (!patch) throw new Error('These files differ too much for the text view. Use the Document view.')
  postMessage(html(patch, text.options))
})
