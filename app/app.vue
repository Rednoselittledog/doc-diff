<script setup lang="ts">
import { useDebounceFn, useEventListener } from '@vueuse/core'
import { ArrowDown, ArrowLeftRight, ArrowUp, ChevronDown, ChevronUp, CircleQuestionMark, FileDiff, Languages, Moon, PanelLeftClose, PanelLeftOpen, Sun } from 'lucide-vue-next'
import type { Block, Common } from '~/utils/diff'
import type { Anchor } from '~/utils/scroll'
import type { Seg } from '~/utils/docs'
import type { Key, Lang } from '~/utils/i18n'
import type { Example } from '~/utils/examples'
import type Guide from '~/components/Guide.vue'
import type { TextJob } from '~/workers/diff.worker'

type View = 'doc' | 'side-by-side' | 'line-by-line'
const ACCEPT = '.docx,.pdf,.txt,.md,.markdown'

// shallowRef: a File wrapped in a reactive proxy can't be read or compared by identity.
const files = shallowRef<File[]>([])
const oldFile = shallowRef<File>()
const newFile = shallowRef<File>()
const view = ref<View>('doc')
const fullText = ref(false)
const oldMode = ref<'original' | 'del'>('del')
const newMode = ref<'diff' | 'original' | 'add'>('diff')
const collapsed = ref(false)
const syncSelection = ref(true)
const syncScroll = ref(true)
const syncZoom = ref(true)
const filesOpen = ref(true)
const keepOpen = ref(false) // set once the user works the files panel themselves; it stops closing on its own
const zoomOld = ref(1)
const zoomNew = ref(1)
// Sync zoom: either pane's zoom drives the other. Equal values don't re-trigger, so no loop.
watch(zoomOld, (z) => { if (syncZoom.value) zoomNew.value = z })
watch(zoomNew, (z) => { if (syncZoom.value) zoomOld.value = z })
watch(syncZoom, (on) => { if (on) zoomOld.value = zoomNew.value })
const msg = ref('')
const changes = ref<number | null>(null)
const error = ref(false)
const warnings = shallowRef<(() => string)[]>([]) // functions, so they follow a change of language
const busy = ref(false)
const both = computed(() => !!oldFile.value && !!newFile.value)
const showPanes = computed(() => view.value === 'doc' || !both.value) // a lone file is always shown as its pages
const oldBody = ref<HTMLElement>()
const newBody = ref<HTMLElement>()
const oldEl = ref<HTMLElement>()
const newEl = ref<HTMLElement>()
const textEl = ref<HTMLElement>()

const step = (z: number, d: number) => Math.min(3, Math.max(0.3, Math.round((z + d) * 10) / 10))
const wheelZoom = (z: number, e: WheelEvent) => step(z, e.deltaY < 0 ? 0.1 : -0.1)
// Content height scales with zoom; scale the scroll position too so the same spot stays in view.
const keepSpot = (body: Ref<HTMLElement | undefined>) => (z: number, prev: number) => {
  const el = body.value
  if (el) nextTick(() => { el.scrollTop *= z / prev; el.scrollLeft *= z / prev })
}
watch(zoomOld, keepSpot(oldBody))
watch(zoomNew, keepSpot(newBody))
const sharpen = useDebounceFn(() => drawn.forEach(watchPages), 200) // zoomed in, pages may need a finer picture
watch([zoomOld, zoomNew], sharpen)

// ---- Files: everything added stays in `files`; two of them fill the Before / After slots ----
type Side = 'old' | 'new'
const picker = ref<HTMLInputElement>()
let pickSide: Side | undefined
function choose(side?: Side) { pickSide = side; picker.value?.click() }
const dragging = shallowRef<File>()
const notice = shallowRef<{ text: () => string, act?: { label: Key, run: () => void }, pair?: readonly [File, File] }>()
watch([oldFile, newFile], ([o, n]) => { // a note about a pair goes once the pair changes
  const pair = notice.value?.pair
  if (pair && (pair[0] !== o || pair[1] !== n)) notice.value = undefined
})
const showTray = computed(() => files.value.some(f => f !== oldFile.value && f !== newFile.value))

watch(showTray, (on) => { if (on) filesOpen.value = true }) // extra files must never land in a hidden panel

/** Put a file in a slot. If it already sits in the other slot, the two trade places. */
function assign(f: File, side: Side) {
  const [slot, other] = side === 'old' ? [oldFile, newFile] : [newFile, oldFile]
  if (other.value === f) other.value = slot.value
  slot.value = f
}
function swap() { [oldFile.value, newFile.value] = [newFile.value, oldFile.value] }

/** One file dropped on a slot goes there; otherwise empty slots fill up, oldest file first, and the rest wait in the tray. */
function addFiles(list: File[], side?: Side) {
  notice.value = undefined
  const skipped = list.filter(f => !/\.(docx|pdf|txt|md|markdown)$/i.test(f.name))
  const empty = list.filter(f => !f.size && !skipped.includes(f))
  const names = (l: File[]) => ({ names: l.map(f => f.name).join(', ') })
  const left = () => [
    skipped.length && `${t('Skipped {names}.', names(skipped))} ${unsupported()}`,
    empty.length && t('Skipped {names}: the file is empty.', names(empty)),
  ].filter(Boolean).join(' ')
  if (left()) notice.value = { text: left }
  const same = (x: File, y: File) => x.name === y.name && x.size === y.size && x.lastModified === y.lastModified
  const added: File[] = []
  for (const f of list) {
    if (skipped.includes(f) || empty.includes(f)) continue
    const known = [...files.value, ...added].find(x => same(x, f))
    if (!added.includes(known ?? f)) added.push(known ?? f)
  }
  if (!added.length) return
  // On the start page a drop is a new comparison: the dates alone decide which file is which.
  const fresh = atHome.value || (!oldFile.value && !newFile.value)
  if (atHome.value && added.length > 1) oldFile.value = newFile.value = undefined
  home.value = false
  files.value = [...files.value, ...added.filter(f => !files.value.includes(f))]
  if (side && added.length === 1) return assign(added[0]!, side)
  const waiting = added.filter(f => f !== oldFile.value && f !== newFile.value).sort((x, y) => x.lastModified - y.lastModified)
  if (!oldFile.value) oldFile.value = waiting.shift()
  if (!newFile.value) newFile.value = waiting.shift()
  if (!fresh || !oldFile.value || !newFile.value || !added.some(f => f === oldFile.value || f === newFile.value)) return
  if (oldFile.value.lastModified > newFile.value.lastModified) swap()
  const placed = [oldFile.value, newFile.value] as const
  notice.value = {
    text: () => `${left()} ${orderNote(...placed)}`.trim(),
    act: { label: 'Swap', run: swap },
    pair: placed,
  }
}
function removeFile(f: File) {
  const before = [files.value, oldFile.value, newFile.value] as const
  files.value = files.value.filter(x => x !== f)
  if (oldFile.value === f) oldFile.value = undefined
  if (newFile.value === f) newFile.value = undefined
  notice.value = {
    text: () => t('Removed {name}.', { name: f.name }),
    act: { label: 'Undo', run: () => { [files.value, oldFile.value, newFile.value] = [[...before[0]], before[1], before[2]]; notice.value = undefined } },
  }
}
function onDrop(e: DragEvent, side?: Side) {
  const f = dragging.value
  dragging.value = undefined
  fileDrag.value = false
  if (f) { if (side) assign(f, side) }
  else if (e.dataTransfer?.files.length) addFiles([...e.dataTransfer.files], side)
}
// While anything is dragged, two large targets show on screen, wherever the page is scrolled.
const fileDrag = ref(false) // files dragged in from outside; dragover keeps firing, so silence means it ended
const endFileDrag = useDebounceFn(() => { fileDrag.value = false }, 500)
const over = ref<Side>()
const dragOn = computed(() => !!dragging.value || fileDrag.value)
watch(dragOn, (on) => { if (!on) over.value = undefined })
// Next tick: changing the page inside dragstart makes Chrome cancel the drag.
const startDrag = (f?: File) => setTimeout(() => { dragging.value = f })
const zones = [
  { side: 'old', name: 'Before', hint: 'the old version', cls: 'bg-before text-before-foreground' },
  { side: 'new', name: 'After', hint: 'the new version', cls: 'bg-after text-after-foreground' },
] as const

// The start screen can be opened again at any time; the files stay loaded behind it.
const home = ref(false)
const atHome = computed(() => home.value || !files.value.length)
function goHome() { home.value = true; scrollTo(0, 0) }

// The guide opens at the topic that fits what is on screen.
const guide = ref<InstanceType<typeof Guide>>()
function openGuide() {
  guide.value!.open(atHome.value || !both.value ? 'add' : showTray.value ? 'pick' : 'read')
}

const loadingExample = ref(false)
async function loadExample(name: Example) {
  loadingExample.value = true
  const base = useRuntimeConfig().app.baseURL
  try {
    const list = await Promise.all(EXAMPLES[name].files.map(async (file, i) => {
      const res = await fetch(`${base}examples/${file}`)
      if (!res.ok) throw new Error(file)
      return new File([await res.blob()], file, { lastModified: i + 1 })
    }))
    addFiles(list)
    notice.value = undefined // the examples have no real dates to report
    // Asked for while other files fill the slots: the example takes their place, and they wait in the tray.
    const known = (f: File) => files.value.find(x => x.name === f.name && x.size === f.size && x.lastModified === f.lastModified)
    oldFile.value = known(list[0]!)
    newFile.value = known(list.at(-1)!)
  }
  catch { notice.value = { text: () => t('The example files could not be loaded. Check your connection and try again.') } }
  finally { loadingExample.value = false }
}
function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  addFiles([...input.files ?? []], pickSide)
  input.value = '' // picking the same file again must fire change
}
// A drop anywhere on the page counts; without this a near miss makes the browser open the file and lose the work.
useEventListener('dragover', (e: DragEvent) => {
  e.preventDefault()
  if (e.dataTransfer?.types.includes('Files')) { fileDrag.value = true; endFileDrag() }
})
useEventListener('drop', (e: DragEvent) => { e.preventDefault(); onDrop(e) })

// Counts one visit per tab on the live site, in an outside counter. Nothing about the documents is sent, and it may fail freely.
onMounted(() => {
  if (!location.hostname.endsWith('.vercel.app')) return
  try {
    if (sessionStorage.getItem('counted')) return
    sessionStorage.setItem('counted', '1')
  }
  catch { return }
  fetch('https://abacus.jasoncameron.dev/hit/rednoselittledog-docs-diff/visits', { credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(() => {})
})

// Language: saved choice, else Thai for a browser set to Thai.
try { lang.value = localStorage.getItem('lang') as Lang | null ?? (navigator.language.startsWith('th') ? 'th' : 'en') } catch {}
watch(lang, (l) => { document.documentElement.lang = l }, { immediate: true })
function setLang(l: Lang) {
  lang.value = l
  try { localStorage.setItem('lang', l) } catch {}
  for (const m of document.querySelectorAll<HTMLElement>('mark.ghost')) m.title = t('Deleted: {text}', { text: m.textContent! })
  if (error.value || (view.value !== 'doc' && changes.value === 0)) run() // these two write their text once
}

// Theme: saved choice, else system preference. shadcn-vue themes key off the `.dark` class.
const theme = ref<'light' | 'dark'>('light')
onMounted(() => {
  let saved: string | null = null
  try { saved = localStorage.getItem('theme') } catch {}
  // Two columns don't fit a phone; start with the single-column view there.
  if (matchMedia('(max-width: 767px)').matches) view.value = 'line-by-line'
  theme.value = saved === 'dark' || saved === 'light' ? saved : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
})
watch(theme, (t) => {
  document.documentElement.classList.toggle('dark', t === 'dark')
  try { localStorage.setItem('theme', t) } catch {}
  if (view.value !== 'doc') run()
})

// What the sync features need from the last rendered diff.
let ctx: { ia: Seg[], ib: Seg[], common: Common[], blocks: Block[] } | null = null
let anchors: Anchor[] | null = null // measured on demand, dropped when either document's size changes
const current = ref(-1) // change last jumped to

let worker: Worker | undefined
function inWorker<T>(a: string, b: string, text?: TextJob) {
  worker = new Worker(new URL('./workers/diff.worker.ts', import.meta.url), { type: 'module' })
  const w = worker
  return new Promise<T>((resolve, reject) => {
    w.onmessage = (e) => { resolve(e.data); w.terminate() }
    w.onerror = (e) => { reject(new Error(t((e.message.replace(/^Uncaught Error: /, '') || 'The comparison failed. Try again.') as Key))); w.terminate() }
    w.postMessage({ a, b, text })
  })
}

/** Start with whole pages in view: shrink until the widest page fits its pane, never enlarge. */
let unfitted = false // the pages were hidden behind the start screen when their width was needed
function fitWidth() {
  unfitted = atHome.value
  if (unfitted) return
  const fit = (body?: HTMLElement, zoom = 1) => {
    const pages = [...body?.querySelectorAll('.docx-wrapper > section, .pdf-page') ?? []]
    const widest = Math.max(0, ...pages.map(p => p.getBoundingClientRect().width / zoom))
    return widest && body!.clientWidth ? Math.max(0.3, Math.min(1, Math.floor((body!.clientWidth - 34) / widest * 100) / 100)) : 1
  }
  const [a, b] = [fit(oldBody.value, zoomOld.value), fit(newBody.value, zoomNew.value)]
  zoomOld.value = syncZoom.value ? Math.min(a, b) : a
  zoomNew.value = syncZoom.value ? Math.min(a, b) : b
}

watch(atHome, (on) => { if (!on && unfitted) nextTick(fitWidth) })

// Overlay: at once for a comparison, only if it takes a while for one file; up long enough not to flash, then it fades.
const loading = ref(false)
let overlayTimer: ReturnType<typeof setTimeout> | undefined
let shownAt = 0
watch(busy, (on) => {
  clearTimeout(overlayTimer)
  if (on && !loading.value) overlayTimer = setTimeout(() => { loading.value = true; shownAt = performance.now() }, both.value ? 0 : 400)
  if (!on && loading.value) overlayTimer = setTimeout(() => { loading.value = false }, error.value ? 0 : 700 - (performance.now() - shownAt))
})

const drawn = new Map<File, HTMLElement>() // finished pages of the files in use, so adding the second file doesn't redraw the first
let token = 0
async function run() {
  const [a, b] = [oldFile.value, newFile.value]
  const my = ++token
  worker?.terminate() // a newer choice of files replaces the running comparison
  ctx = anchors = null
  current.value = -1
  clearMirror()
  highlights()?.delete('current')
  changes.value = null
  error.value = false
  warnings.value = []
  msg.value = ''
  if (textEl.value) textEl.value.innerHTML = ''
  for (const [f, host] of drawn) if (f !== a && f !== b) { closeDoc(host); drawn.delete(f) }
  if (!a) oldEl.value?.replaceChildren()
  if (!b) newEl.value?.replaceChildren()
  if (!a && !b) { busy.value = false; return }
  busy.value = true
  try {
    const named = <T,>(f: File, p: Promise<T>) => p.catch((e) => { throw new Error(openError(f.name, e)) })
    const checkText = (pa?: string[], pb?: string[]) => {
      warnings.value = [a && (() => missingTextNote(a.name, pa!)), b && (() => missingTextNote(b.name, pb!))].filter(x => !!x && !!x()) as (() => string)[]
    }
    if (view.value === 'doc' || !a || !b) {
      const wanted = () => my === token
      const draw = async (f: File | undefined, el: HTMLElement) => {
        const ready = f && drawn.get(f)
        // A fresh host otherwise, so a superseded run can't append into the current view.
        const host = ready ?? document.createElement('div')
        if (ready) removeMarks(ready)
        if (el.firstChild !== host) el.replaceChildren(host)
        if (ready) watchPages(ready)
        if (!f || ready) return host
        await named(f, renderDoc(f, host, wanted))
        if (wanted()) drawn.set(f, host)
        return host
      }
      const [ha, hb] = await Promise.all([draw(a, oldEl.value!), draw(b, newEl.value!)])
      if (my !== token) return
      checkText(drawnTexts(ha), drawnTexts(hb))
      fitWidth()
      if (!a || !b) return
      const ta = indexText(ha), tb = indexText(hb)
      const r = await inWorker<ReturnType<typeof diffRanges>>(ta.text, tb.text)
      if (my !== token) return
      if (r.coarse) warnings.value = [...warnings.value, () => t('These files differ a lot, so parts are compared line by line. Are they two versions of the same document?')]
      ctx = { ia: applyMarks(ta.segs, r.del, 'del'), ib: applyMarks(tb.segs, r.ins, 'ins', r.ghosts), common: r.common, blocks: r.blocks }
      changes.value = r.changes
    }
    else {
      const [pa, pb] = await Promise.all([a, b].map(f => named(f, pageTexts(f))))
      if (my !== token) return
      checkText(pa, pb)
      const ta = cleanText(pa!.join('\n')), tb = cleanText(pb!.join('\n'))
      const markup = await inWorker<string>(ta, tb, {
        names: [a.name, b.name],
        context: fullText.value ? 1e9 : 3,
        options: { outputFormat: view.value, drawFileList: false, matching: 'lines', diffStyle: 'word', colorScheme: theme.value as never },
      })
      if (my !== token) return
      textEl.value!.innerHTML = ta === tb ? markup.replace('File without changes', t('No differences')) : markup // diff2html escapes the document text
      snapTextHighlights(textEl.value!)
      if (ta === tb) changes.value = 0
    }
    // Two files, compared: give the room to the documents. With more files waiting, the tray stays in reach.
    if (!keepOpen.value && !showTray.value) filesOpen.value = false
  }
  catch (e) {
    if (my !== token) return
    error.value = true
    msg.value = (e as Error).message
  }
  finally {
    if (my === token) busy.value = false
  }
}
watch([oldFile, newFile, view, fullText], run)

// ---- Sync selection: paint the matching shared text on the other side (display only, never copied) ----
const highlights = () => (globalThis.CSS && 'highlights' in CSS ? CSS.highlights : undefined)
function clearMirror() { highlights()?.delete('mirror') }
function onSelectionChange() {
  clearMirror()
  const sel = getSelection()
  if (!syncSelection.value || !ctx || !sel || sel.isCollapsed || !sel.rangeCount) return
  const r = sel.getRangeAt(0)
  const fromA = !!oldEl.value?.contains(r.commonAncestorContainer)
  if (!fromA && !newEl.value?.contains(r.commonAncestorContainer)) return
  const off = rangeToOffsets(fromA ? ctx.ia : ctx.ib, r)
  if (!off) return
  const target = offsetsToDomRanges(fromA ? ctx.ib : ctx.ia, mapRange(ctx.common, off[0], off[1], fromA))
  if (target.length) highlights()?.set('mirror', new Highlight(...target))
}
watch(syncSelection, on => on ? onSelectionChange() : clearMirror())
onMounted(() => document.addEventListener('selectionchange', onSelectionChange))
onBeforeUnmount(() => document.removeEventListener('selectionchange', onSelectionChange))

// ---- Sync scrolling: shared text pairs up heights in both documents, and we move evenly between the pairs ----
const lastSet = new WeakMap<HTMLElement, number>() // scroll positions we set ourselves, so they don't echo back
function setTop(el: HTMLElement, top: number) {
  el.scrollTop = top
  lastSet.set(el, el.scrollTop)
}
onMounted(() => {
  const ro = new ResizeObserver(() => { anchors = null })
  for (const el of [oldEl.value, newEl.value, oldBody.value, newBody.value]) if (el) ro.observe(el)
  onBeforeUnmount(() => ro.disconnect())
})
function onScroll(fromA: boolean) {
  const src = fromA ? oldBody.value : newBody.value, dst = fromA ? newBody.value : oldBody.value
  if (!src || !dst) return
  const echo = Math.abs((lastSet.get(src) ?? -9) - src.scrollTop) < 1
  lastSet.delete(src)
  if (echo || !syncScroll.value || !ctx || !src.clientHeight || !dst.clientHeight) return
  anchors ??= buildAnchors(ctx.ia, ctx.ib, ctx.common, oldBody.value!, newBody.value!)
  // Line up at a point that slides from the pane's top (start) to its bottom (end), so both ends are reachable.
  const max = src.scrollHeight - src.clientHeight
  const f = max > 0 ? Math.min(1, src.scrollTop / max) : 0
  setTop(dst, mapY(anchors, src.scrollTop + f * src.clientHeight, fromA) - f * dst.clientHeight)
  // Horizontal: same fraction of the scrollable width, so it lines up even at different zoom levels.
  const srcMaxX = src.scrollWidth - src.clientWidth, dstMaxX = dst.scrollWidth - dst.clientWidth
  if (srcMaxX > 0 && dstMaxX > 0) dst.scrollLeft = (src.scrollLeft / srcMaxX) * dstMaxX
}
watch([syncScroll, collapsed], () => nextTick(() => onScroll(false)))

// ---- Jump between changes: both sides of the change a third of the way down their panes ----
function goTo(step: 1 | -1) {
  const [a, b] = [oldBody.value, newBody.value]
  if (!ctx?.blocks.length || !a || !b) return
  const n = ctx.blocks.length
  current.value = current.value < 0 ? (step > 0 ? 0 : n - 1) : (current.value + step + n) % n
  const blk = ctx.blocks[current.value]!
  for (const [pane, index, off] of [[a, ctx.ia, blk.a[0]], [b, ctx.ib, blk.b[0]]] as const) {
    const y = pane.clientHeight ? offsetTop(index, pane, off) : null
    if (y !== null) setTop(pane, y - pane.clientHeight / 3)
  }
  highlights()?.set('current', new Highlight(...offsetsToDomRanges(ctx.ia, [blk.a]), ...offsetsToDomRanges(ctx.ib, [blk.b])))
}
useEventListener('keydown', (e: KeyboardEvent) => {
  if (!e.altKey || view.value !== 'doc' || (e.target as HTMLElement).closest('[role=combobox]')) return
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  e.preventDefault()
  goTo(e.key === 'ArrowDown' ? 1 : -1)
})

// Selected mode = solid fill in the colour of what it shows, so the active option is obvious at a glance.
const SEG = 'gap-0.5 max-sm:gap-0 rounded-full bg-muted p-1'
const ON = {
  primary: 'rounded-full! border-0! font-medium data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/90 data-[state=on]:hover:text-primary-foreground',
  plain: 'rounded-full! border-0! font-medium data-[state=on]:bg-foreground data-[state=on]:text-background data-[state=on]:hover:bg-foreground/90 data-[state=on]:hover:text-background',
  del: 'rounded-full! border-0! font-medium data-[state=on]:bg-[#ffb9ba] data-[state=on]:text-[#4a0d10] data-[state=on]:hover:bg-[#ffb9ba]/90 data-[state=on]:hover:text-[#4a0d10]',
  ins: 'rounded-full! border-0! font-medium data-[state=on]:bg-[#abd9b4] data-[state=on]:text-[#0b3316] data-[state=on]:hover:bg-[#abd9b4]/90 data-[state=on]:hover:text-[#0b3316]',
}

// ToggleGroup emits undefined when the active item is clicked again; keep one option always selected.
const pickMode = <T,>(target: Ref<T>) => (v: unknown) => { if (v) target.value = v as T }
const setOldMode = pickMode(oldMode)
const setNewMode = pickMode(newMode)
const setView = pickMode(view)
</script>

<template>
  <TooltipProvider :delay-duration="300">
    <div class="app min-h-screen text-foreground">
      <header class="sticky top-0 z-30" :class="atHome ? 'text-white' : 'bg-background/80 backdrop-blur-lg'">
        <div class="mx-auto flex h-14 max-w-[1800px] items-center gap-3 px-4">
          <h1>
            <button
              type="button" :aria-label="t('Docs Diff, go to the start page')" @click="goHome"
              class="-ml-1.5 flex cursor-pointer items-center gap-3 rounded-[1.125rem] p-1.5 pr-4 text-left leading-tight outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50"
              :class="atHome ? 'hover:bg-white/10' : 'hover:bg-accent'"
            >
              <span class="grid size-9 place-items-center rounded-xl bg-linear-to-br from-[#04b3b8] to-[#5cf0b8] text-[#021f1c]">
                <FileDiff class="size-5" />
              </span>
              <span>
                <span class="block font-heading text-lg font-semibold leading-tight">Docs Diff</span>
                <span v-if="!atHome" class="hidden text-xs font-normal text-muted-foreground sm:block">{{ t('Your files stay on this device') }}</span>
              </span>
            </button>
          </h1>
          <div class="ml-auto flex items-center gap-1">
            <Button variant="ghost" :class="atHome ? 'hover:bg-white/10! hover:text-white' : 'hover:bg-accent!'" class="max-sm:size-9 max-sm:p-0" :aria-label="t('How to use')" @click="openGuide">
              <CircleQuestionMark class="size-5" /><span class="max-sm:hidden">{{ t('How to use') }}</span>
            </Button>
            <Button
              variant="ghost" :class="atHome ? 'hover:bg-white/10! hover:text-white' : 'hover:bg-accent!'" class="max-sm:px-2.5" :lang="lang === 'th' ? 'en' : 'th'"
              :aria-label="lang === 'th' ? 'Switch to English' : 'เปลี่ยนเป็นภาษาไทย'" @click="setLang(lang === 'th' ? 'en' : 'th')"
            >
              <Languages class="size-5" />{{ lang === 'th' ? 'EN' : 'ไทย' }}
            </Button>
            <Tooltip v-if="!atHome">
              <TooltipTrigger as-child>
                <Button
                  variant="ghost" size="icon" :aria-label="t(theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme')"
                  @click="theme = theme === 'dark' ? 'light' : 'dark'"
                >
                  <Sun v-if="theme === 'dark'" />
                  <Moon v-else />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{{ t(theme === 'dark' ? 'Light theme' : 'Dark theme') }}</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </header>

      <Guide ref="guide" @example="loadExample" />
      <input ref="picker" type="file" multiple hidden :accept="ACCEPT" @change="onPick">
      <StartScreen v-if="atHome" :loading="loadingExample" :files="files.length" :dragging="fileDrag" @choose="choose()" @example="loadExample" @back="home = false" />
      <p v-if="atHome && notice" role="status" class="panel fixed inset-x-4 bottom-4 z-30 mx-auto flex max-w-xl items-center gap-2 rounded-2xl px-4 py-3 text-sm shadow-lg">
        <span class="flex-1">{{ notice.text() }}</span>
        <Button v-if="notice.act" size="sm" @click="notice.act.run">{{ t(notice.act.label) }}</Button>
        <Button size="sm" variant="ghost" @click="notice = undefined">{{ t('Dismiss') }}</Button>
      </p>

      <main v-show="!atHome" class="mx-auto max-w-[1800px] space-y-4 p-4" :style="{ '--chrome': filesOpen ? (showTray ? '28.75rem' : '24.75rem') : '16.25rem' }">
        <Collapsible v-model:open="filesOpen" as-child>
        <Card class="panel gap-0 rounded-3xl py-0 ring-0">
          <CardContent class="grid grid-cols-1 p-4 sm:p-5">
            <CollapsibleContent class="collapse-anim">
              <div class="grid items-end gap-3 pb-4 md:grid-cols-[1fr_auto_1fr]">
                <FileDrop
                  :file="oldFile" label="Before (old version)" :accept="ACCEPT" tone="old"
                  @add="addFiles($event, 'old')" @dropped="onDrop($event, 'old')" @clear="oldFile = undefined" @drag="startDrag"
                />
                <Tooltip>
                  <TooltipTrigger as-child>
                    <Button
                      variant="outline" size="icon" class="justify-self-center md:mb-4" :aria-label="t('Swap before and after')"
                      :disabled="!oldFile && !newFile" @click="swap"
                    >
                      <ArrowLeftRight class="rotate-90 md:rotate-0" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{{ t('Swap before and after') }}</TooltipContent>
                </Tooltip>
                <FileDrop
                  :file="newFile" label="After (new version)" :accept="ACCEPT" tone="new"
                  @add="addFiles($event, 'new')" @dropped="onDrop($event, 'new')" @clear="newFile = undefined" @drag="startDrag"
                />
              </div>
              <FileTray
                v-if="showTray" :files="files" :old-file="oldFile" :new-file="newFile" :dragging="dragging"
                @use="assign" @remove="removeFile" @drag="startDrag"
              />
              <div v-if="both && view === 'doc'" role="group" aria-labelledby="sync-label" class="flex flex-wrap items-center gap-x-4 gap-y-2 pb-4">
                <span id="sync-label" class="text-sm text-muted-foreground">{{ t('Move together') }}</span>
                <div class="flex items-center gap-2">
                  <Switch id="sync-scroll" v-model="syncScroll" />
                  <Label for="sync-scroll">{{ t('Scroll') }}</Label>
                </div>
                <div class="flex items-center gap-2">
                  <Switch id="sync-zoom" v-model="syncZoom" />
                  <Label for="sync-zoom">{{ t('Zoom') }}</Label>
                </div>
                <div class="flex items-center gap-2">
                  <Switch id="sync-sel" v-model="syncSelection" />
                  <Label for="sync-sel">{{ t('Selection') }}</Label>
                </div>
              </div>
            </CollapsibleContent>

            <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
              <ToggleGroup v-if="both" type="single" size="sm" :class="SEG" :model-value="view" :aria-label="t('View')" @update:model-value="setView">
                <ToggleGroupItem value="doc" class="px-3 max-sm:px-2 max-sm:text-xs" :class="ON.primary">{{ t('Document') }}</ToggleGroupItem>
                <ToggleGroupItem value="side-by-side" class="px-3 max-sm:px-2 max-sm:text-xs" :class="ON.primary">{{ t('Text, two columns') }}</ToggleGroupItem>
                <ToggleGroupItem value="line-by-line" class="px-3 max-sm:px-2 max-sm:text-xs" :class="ON.primary">{{ t('Text, one column') }}</ToggleGroupItem>
              </ToggleGroup>

              <div v-if="!showPanes" class="flex items-center gap-2">
                <Switch id="full-text" v-model="fullText" />
                <Label for="full-text">{{ t('Show full document') }}</Label>
              </div>

              <div class="ml-auto flex flex-wrap items-center gap-3 text-xs text-muted-foreground" role="status">
                <template v-if="both && view === 'doc'">
                  <span class="flex items-center gap-1.5"><i class="legend del" />{{ t('Deleted') }}</span>
                  <span class="flex items-center gap-1.5"><i class="legend ins" />{{ t('Added') }}</span>
                </template>
                <Badge v-if="!busy && (changes || (changes === 0 && !warnings.length))" class="h-7 px-3 text-sm" :variant="changes ? 'default' : 'outline'">
                  {{ !changes ? t('No differences') : current >= 0 ? t('{i} of {n}', { i: current + 1, n: changes }) : t(changes > 1 ? '{n} changes' : '{n} change', { n: changes }) }}
                </Badge>
                <ButtonGroup v-if="view === 'doc' && changes" :aria-label="t('Jump between changes')">
                  <Button variant="outline" size="icon-sm" :aria-label="t('Previous change')" :title="`${t('Previous change')} (Alt+↑)`" @click="goTo(-1)">
                    <ArrowUp />
                  </Button>
                  <Button variant="outline" size="icon-sm" :aria-label="t('Next change')" :title="`${t('Next change')} (Alt+↓)`" @click="goTo(1)">
                    <ArrowDown />
                  </Button>
                </ButtonGroup>
                <CollapsibleTrigger as-child>
                  <Button variant="outline" size="sm" @click="keepOpen = true">
                    {{ t(filesOpen ? 'Hide files and options' : 'Files and options') }}
                    <ChevronUp v-if="filesOpen" />
                    <ChevronDown v-else />
                  </Button>
                </CollapsibleTrigger>
              </div>
            </div>
            <p v-if="error" role="alert" class="mt-3 rounded-2xl bg-destructive/15 px-4 py-3 text-sm">{{ msg }}</p>
            <p v-if="notice" role="status" class="mt-3 flex items-center gap-2 text-sm">
              {{ notice.text() }}
              <Button v-if="notice.act" size="xs" variant="outline" @click="notice.act.run">{{ t(notice.act.label) }}</Button>
              <Button size="xs" variant="ghost" @click="notice = undefined">{{ t('Dismiss') }}</Button>
            </p>
            <div v-if="warnings.length" role="alert" class="mt-3 rounded-2xl bg-before/20 px-4 py-3 text-sm">
              <p v-for="w in warnings" :key="w()">{{ w() }}</p>
            </div>
          </CardContent>
        </Card>
        </Collapsible>

        <p role="status" class="sr-only">{{ loading ? t('Processing…') : '' }}</p>
        <div v-show="showPanes" class="grid gap-4" :class="collapsed ? 'grid-cols-[3rem_1fr]' : 'lg:grid-cols-2'">
          <!-- Old document -->
          <Card class="pane panel relative min-w-0 gap-0 overflow-hidden rounded-3xl py-0 ring-0" :class="`mode-${oldMode}`">
            <CompareOverlay :on="loading && !!oldFile && !collapsed" />
            <div v-if="collapsed" class="flex h-full flex-col items-center gap-3 py-2">
              <Tooltip>
                <TooltipTrigger as-child>
                  <Button variant="ghost" size="icon-sm" class="hover:bg-accent! aria-expanded:bg-transparent" :aria-label="t('Show before document')" :aria-expanded="false" @click="collapsed = false">
                    <PanelLeftOpen />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">{{ t('Show before document') }}</TooltipContent>
              </Tooltip>
              <span class="text-xs font-medium text-muted-foreground [writing-mode:vertical-rl]">{{ t('Before') }} · {{ oldFile?.name ?? t('no file') }}</span>
            </div>
            <template v-else>
              <div class="flex min-h-13 flex-wrap items-center gap-2 bg-linear-to-r from-before/20 dark:from-before/10 to-transparent px-4 py-2.5">
                <Tooltip>
                  <TooltipTrigger as-child>
                    <Button variant="ghost" size="icon-sm" class="hover:bg-accent! aria-expanded:bg-transparent" :aria-label="t('Hide before document')" :aria-expanded="true" @click="collapsed = true">
                      <PanelLeftClose />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{{ t('Hide before document') }}</TooltipContent>
                </Tooltip>
                <Badge class="bg-before text-before-foreground">{{ t('Before') }}</Badge>
                <span class="min-w-0 flex-1 truncate text-sm font-medium">{{ oldFile?.name ?? '—' }}</span>
                <ZoomControl v-if="oldFile" v-model="zoomOld" label="before" />
                <ToggleGroup v-if="both" type="single" size="sm" :class="SEG" :model-value="oldMode" :aria-label="t('Before document display')" @update:model-value="setOldMode">
                  <ToggleGroupItem value="del" :class="ON.del">{{ t('Deletions') }}</ToggleGroupItem>
                  <ToggleGroupItem value="original" :class="ON.plain">{{ t('No marks') }}</ToggleGroupItem>
                </ToggleGroup>
              </div>
            </template>
            <div
              v-show="!collapsed" ref="oldBody" class="doc-body"
              @scroll="onScroll(true)" @wheel.ctrl.prevent="zoomOld = wheelZoom(zoomOld, $event)"
            >
              <div ref="oldEl" :style="{ zoom: zoomOld }" />
              <EmptyPane
                v-if="!oldFile" tone="old" :over="over === 'old'" @click="choose('old')"
                @dragover.prevent="over = 'old'" @dragleave="over = undefined" @drop.prevent.stop="onDrop($event, 'old')"
              />
            </div>
          </Card>

          <!-- New document -->
          <Card class="pane panel relative min-w-0 gap-0 overflow-hidden rounded-3xl py-0 ring-0" :class="`mode-${newMode}`">
            <CompareOverlay :on="loading && !!newFile" />
            <div class="flex min-h-13 flex-wrap items-center gap-2 bg-linear-to-r from-after/20 dark:from-after/10 to-transparent px-4 py-2.5">
              <Badge class="bg-after text-after-foreground">{{ t('After') }}</Badge>
              <span class="min-w-0 flex-1 truncate text-sm font-medium">{{ newFile?.name ?? '—' }}</span>
              <ZoomControl v-if="newFile" v-model="zoomNew" label="after" />
              <ToggleGroup v-if="both" type="single" size="sm" :class="SEG" :model-value="newMode" :aria-label="t('After document display')" @update:model-value="setNewMode">
                <ToggleGroupItem value="diff" :class="ON.primary">{{ t('All changes') }}</ToggleGroupItem>
                <ToggleGroupItem value="add" :class="ON.ins">{{ t('Additions') }}</ToggleGroupItem>
                <ToggleGroupItem value="original" :class="ON.plain">{{ t('No marks') }}</ToggleGroupItem>
              </ToggleGroup>
            </div>
            <div ref="newBody" class="doc-body" @scroll="onScroll(false)" @wheel.ctrl.prevent="zoomNew = wheelZoom(zoomNew, $event)">
              <div ref="newEl" :style="{ zoom: zoomNew }" />
              <EmptyPane
                v-if="!newFile" tone="new" :over="over === 'new'" @click="choose('new')"
                @dragover.prevent="over = 'new'" @dragleave="over = undefined" @drop.prevent.stop="onDrop($event, 'new')"
              />
            </div>
          </Card>
        </div>

        <Card v-show="!showPanes" class="panel relative min-h-96 gap-0 overflow-hidden rounded-3xl py-0 ring-0">
          <CompareOverlay :on="loading" />
          <div ref="textEl" />
        </Card>
      </main>

      <div v-if="dragOn && !atHome" class="fixed inset-x-4 bottom-4 z-40 mx-auto grid h-[45vh] max-w-[1768px] grid-cols-2 gap-4">
        <div
          v-for="z in zones" :key="z.side"
          class="flex flex-col items-center justify-center gap-1 rounded-3xl p-4 text-center shadow-2xl transition-[scale] duration-200"
          :class="[z.cls, over === z.side && 'scale-102 outline-4 outline-offset-4 outline-foreground']"
          @dragover.prevent="over = z.side" @drop.prevent.stop="onDrop($event, z.side)"
        >
          <p class="font-heading text-3xl font-semibold">{{ t('Drop here for {name}', { name: t(z.name) }) }}</p>
          <p>{{ t(z.hint) }}</p>
        </div>
      </div>
    </div>
  </TooltipProvider>
</template>
