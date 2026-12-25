<script setup lang="ts">
import { html as diffHtml } from 'diff2html'
import { createTwoFilesPatch } from 'diff'
import { useEventListener } from '@vueuse/core'
import { ArrowDown, ArrowLeftRight, ArrowRight, ArrowUp, ChevronDown, ChevronUp, FileDiff, FileText, Moon, PanelLeftClose, PanelLeftOpen, Sun } from 'lucide-vue-next'
import type { Block, Common } from '~/utils/diff'
import type { Anchor } from '~/utils/scroll'
import type { Seg } from '~/utils/docs'

type View = 'doc' | 'side-by-side' | 'line-by-line'
const ACCEPT = '.docx,.pdf,.txt'

// shallowRef: a File wrapped in a reactive proxy can't be read or compared by identity.
const files = shallowRef<File[]>([])
const oldFile = shallowRef<File>()
const newFile = shallowRef<File>()
const view = ref<View>('doc')
const fullText = ref(false)
const oldMode = ref<'original' | 'del'>('original')
const newMode = ref<'diff' | 'original' | 'add'>('diff')
const collapsed = ref(false)
const syncSelection = ref(true)
const syncScroll = ref(true)
const syncZoom = ref(true)
const filesOpen = ref(true)
const zoomOld = ref(1)
const zoomNew = ref(1)
// Sync zoom: either pane's zoom drives the other. Equal values don't re-trigger, so no loop.
watch(zoomOld, (z) => { if (syncZoom.value) zoomNew.value = z })
watch(zoomNew, (z) => { if (syncZoom.value) zoomOld.value = z })
watch(syncZoom, (on) => { if (on) zoomOld.value = zoomNew.value })
const msg = ref('')
const changes = ref<number | null>(null)
const error = ref(false)
const warnings = ref<string[]>([])
const busy = ref(false)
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

// ---- Files: everything added stays in `files`; two of them fill the Original / Revised slots ----
type Side = 'old' | 'new'
const picker = ref<HTMLInputElement>()
const dragging = shallowRef<File>()
const notice = shallowRef<{ text: string, undo?: () => void }>()
const showTray = computed(() => files.value.some(f => f !== oldFile.value && f !== newFile.value))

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
  const skipped = list.filter(f => !/\.(docx|pdf|txt)$/i.test(f.name))
  if (skipped.length) notice.value = { text: `Skipped ${skipped.map(f => f.name).join(', ')}. ${UNSUPPORTED}` }
  const same = (x: File, y: File) => x.name === y.name && x.size === y.size && x.lastModified === y.lastModified
  const added: File[] = []
  for (const f of list) {
    if (skipped.includes(f)) continue
    const known = [...files.value, ...added].find(x => same(x, f))
    if (!added.includes(known ?? f)) added.push(known ?? f)
  }
  if (!added.length) return
  files.value = [...files.value, ...added.filter(f => !files.value.includes(f))]
  if (side && added.length === 1) return assign(added[0]!, side)
  const waiting = added.filter(f => f !== oldFile.value && f !== newFile.value).sort((x, y) => x.lastModified - y.lastModified)
  if (!oldFile.value) oldFile.value = waiting.shift()
  if (!newFile.value) newFile.value = waiting.shift()
}
function removeFile(f: File) {
  const before = [files.value, oldFile.value, newFile.value] as const
  files.value = files.value.filter(x => x !== f)
  if (oldFile.value === f) oldFile.value = undefined
  if (newFile.value === f) newFile.value = undefined
  notice.value = {
    text: `Removed ${f.name}.`,
    undo: () => { [files.value, oldFile.value, newFile.value] = [[...before[0]], before[1], before[2]]; notice.value = undefined },
  }
}
function onDrop(e: DragEvent, side?: Side) {
  const f = dragging.value
  dragging.value = undefined
  if (f) { if (side) assign(f, side) }
  else if (e.dataTransfer?.files.length) addFiles([...e.dataTransfer.files], side)
}
function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  addFiles([...input.files ?? []])
  input.value = '' // picking the same file again must fire change
}
// A drop anywhere on the page counts; without this a near miss makes the browser open the file and lose the work.
useEventListener('dragover', (e: DragEvent) => e.preventDefault())
useEventListener('drop', (e: DragEvent) => { e.preventDefault(); onDrop(e) })

// Theme: saved choice, else system preference. shadcn-vue themes key off the `.dark` class.
const theme = ref<'light' | 'dark'>('light')
onMounted(() => {
  let saved: string | null = null
  try { saved = localStorage.getItem('theme') } catch {}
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

let token = 0
async function run() {
  const [a, b] = [oldFile.value, newFile.value]
  const my = ++token
  ctx = anchors = null
  current.value = -1
  clearMirror()
  highlights()?.delete('current')
  changes.value = null
  error.value = false
  warnings.value = []
  msg.value = ''
  oldEl.value?.replaceChildren()
  newEl.value?.replaceChildren()
  if (textEl.value) textEl.value.innerHTML = ''
  if (!a || !b) { busy.value = false; return }
  busy.value = true
  try {
    const [pa, pb] = await Promise.all([pageTexts(a), pageTexts(b)])
    if (my !== token) return
    warnings.value = [missingTextNote(a.name, pa), missingTextNote(b.name, pb)].filter(Boolean)
    if (view.value === 'doc') {
      // Render into fresh hosts so a superseded run can't append into the current view.
      const ha = document.createElement('div'), hb = document.createElement('div')
      oldEl.value!.replaceChildren(ha)
      newEl.value!.replaceChildren(hb)
      await Promise.all([renderDoc(a, ha), renderDoc(b, hb)])
      if (my !== token) return
      const ta = indexText(ha), tb = indexText(hb)
      const r = diffRanges(ta.text, tb.text)
      ctx = { ia: applyMarks(ta.segs, r.del, 'del'), ib: applyMarks(tb.segs, r.ins, 'ins', r.ghosts), common: r.common, blocks: r.blocks }
      changes.value = r.changes
    }
    else {
      const ta = cleanText(pa.join('\n')), tb = cleanText(pb.join('\n'))
      const patch = createTwoFilesPatch(a.name, b.name, ta, tb, '', '', { context: fullText.value ? 1e9 : 3 })
      textEl.value!.innerHTML = diffHtml(patch, {
        outputFormat: view.value, drawFileList: false, matching: 'lines', diffStyle: 'word', colorScheme: theme.value as never,
      })
      snapTextHighlights(textEl.value!)
      if (ta === tb) changes.value = 0
    }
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
const ON = {
  primary: 'font-semibold data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/90 data-[state=on]:hover:text-primary-foreground',
  plain: 'font-semibold data-[state=on]:bg-foreground data-[state=on]:text-background data-[state=on]:hover:bg-foreground/90 data-[state=on]:hover:text-background',
  del: 'font-semibold data-[state=on]:bg-red-600 data-[state=on]:text-white data-[state=on]:hover:bg-red-600/90 data-[state=on]:hover:text-white',
  ins: 'font-semibold data-[state=on]:bg-emerald-600 data-[state=on]:text-white data-[state=on]:hover:bg-emerald-600/90 data-[state=on]:hover:text-white',
}

// ToggleGroup emits undefined when the active item is clicked again; keep one option always selected.
const pickMode = <T,>(target: Ref<T>) => (v: unknown) => { if (v) target.value = v as T }
const setOldMode = pickMode(oldMode)
const setNewMode = pickMode(newMode)
</script>

<template>
  <TooltipProvider :delay-duration="300">
    <div class="min-h-screen bg-background text-foreground">
      <header class="sticky top-0 z-30 border-b bg-card/85 backdrop-blur">
        <div class="mx-auto flex h-14 max-w-[1800px] items-center gap-3 px-4">
          <div class="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <FileDiff class="size-4" />
          </div>
          <div class="leading-tight">
            <h1 class="font-heading text-sm font-semibold">Docs Diff</h1>
            <p class="hidden text-xs text-muted-foreground sm:block">Compare Word, PDF and text files. Nothing leaves your browser.</p>
          </div>
          <div class="ml-auto">
            <Tooltip>
              <TooltipTrigger as-child>
                <Button
                  variant="ghost" size="icon" :aria-label="theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
                  @click="theme = theme === 'dark' ? 'light' : 'dark'"
                >
                  <Sun v-if="theme === 'dark'" />
                  <Moon v-else />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{{ theme === 'dark' ? 'Light' : 'Dark' }} theme</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </header>

      <input ref="picker" type="file" multiple hidden :accept="ACCEPT" @change="onPick">
      <main class="mx-auto max-w-[1800px] space-y-4 p-4" :style="{ '--chrome': filesOpen ? (showTray ? '24rem' : '19rem') : '12rem' }">
        <Collapsible v-model:open="filesOpen" as-child>
        <Card class="gap-0 py-0 shadow-sm">
          <CardContent class="grid p-4">
            <CollapsibleContent class="collapse-anim">
              <div class="grid items-end gap-3 pb-4 md:grid-cols-[1fr_auto_1fr]">
                <FileDrop
                  :file="oldFile" label="Original (old)" :accept="ACCEPT" tone="old"
                  @add="addFiles($event, 'old')" @dropped="onDrop($event, 'old')" @clear="oldFile = undefined" @drag="dragging = $event"
                />
                <Tooltip>
                  <TooltipTrigger as-child>
                    <Button
                      variant="outline" size="icon" class="justify-self-center md:mb-4" aria-label="Swap original and revised"
                      :disabled="!oldFile && !newFile" @click="swap"
                    >
                      <ArrowLeftRight class="rotate-90 md:rotate-0" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Swap original and revised</TooltipContent>
                </Tooltip>
                <FileDrop
                  :file="newFile" label="Revised (new)" :accept="ACCEPT" tone="new"
                  @add="addFiles($event, 'new')" @dropped="onDrop($event, 'new')" @clear="newFile = undefined" @drag="dragging = $event"
                />
              </div>
              <FileTray
                v-if="showTray" :files="files" :old-file="oldFile" :new-file="newFile"
                @use="assign" @remove="removeFile" @drag="dragging = $event"
              />
              <Separator class="mb-4" />
            </CollapsibleContent>

            <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
              <button
                v-if="!filesOpen" type="button"
                class="flex min-w-0 max-w-full items-center gap-2 rounded-md px-1 text-sm hover:bg-muted"
                title="Change files" @click="filesOpen = true"
              >
                <FileText class="size-4 shrink-0 text-red-600 dark:text-red-400" />
                <span class="max-w-[18rem] truncate font-medium">{{ oldFile?.name ?? 'No original' }}</span>
                <ArrowRight class="size-4 shrink-0 text-primary" />
                <FileText class="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span class="max-w-[18rem] truncate font-medium">{{ newFile?.name ?? 'No revision' }}</span>
              </button>
              <div class="flex items-center gap-2">
                <Label for="view" class="text-muted-foreground">View</Label>
                <Select v-model="view">
                  <SelectTrigger id="view" size="sm" class="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="doc">Document</SelectItem>
                    <SelectItem value="side-by-side">Text · split</SelectItem>
                    <SelectItem value="line-by-line">Text · unified</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <template v-if="view === 'doc'">
                <div class="flex items-center gap-2">
                  <Switch id="sync-sel" v-model="syncSelection" />
                  <Label for="sync-sel">Sync selection</Label>
                </div>
                <div class="flex items-center gap-2">
                  <Switch id="sync-scroll" v-model="syncScroll" />
                  <Label for="sync-scroll">Sync scrolling</Label>
                </div>
                <div class="flex items-center gap-2">
                  <Switch id="sync-zoom" v-model="syncZoom" />
                  <Label for="sync-zoom">Sync zoom</Label>
                </div>
              </template>
              <div v-else class="flex items-center gap-2">
                <Switch id="full-text" v-model="fullText" />
                <Label for="full-text">Show full document</Label>
              </div>

              <div class="ml-auto flex flex-wrap items-center gap-3 text-xs text-muted-foreground" role="status">
                <template v-if="view === 'doc'">
                  <span class="flex items-center gap-1.5"><i class="legend del" />Deleted</span>
                  <span class="flex items-center gap-1.5"><i class="legend ins" />Added</span>
                  <span v-if="syncSelection" class="flex items-center gap-1.5"><i class="legend mirror" />Matching selection</span>
                </template>
                <span v-if="busy" class="text-foreground">Comparing…</span>
                <span v-else-if="error" class="font-medium text-destructive">{{ msg }}</span>
                <Badge v-else-if="changes || (changes === 0 && !warnings.length)" :variant="changes ? 'default' : 'outline'">
                  {{ !changes ? 'No differences' : current >= 0 ? `${current + 1} of ${changes}` : `${changes} change${changes > 1 ? 's' : ''}` }}
                </Badge>
                <ButtonGroup v-if="view === 'doc' && changes" aria-label="Jump between changes">
                  <Button variant="outline" size="icon-sm" aria-label="Previous change" title="Previous change (Alt+↑)" @click="goTo(-1)">
                    <ArrowUp />
                  </Button>
                  <Button variant="outline" size="icon-sm" aria-label="Next change" title="Next change (Alt+↓)" @click="goTo(1)">
                    <ArrowDown />
                  </Button>
                </ButtonGroup>
                <Tooltip>
                  <TooltipTrigger as-child>
                    <CollapsibleTrigger as-child>
                      <Button variant="ghost" size="icon-sm" :aria-label="filesOpen ? 'Hide file pickers' : 'Show file pickers'">
                        <ChevronUp v-if="filesOpen" />
                        <ChevronDown v-else />
                      </Button>
                    </CollapsibleTrigger>
                  </TooltipTrigger>
                  <TooltipContent>{{ filesOpen ? 'Hide' : 'Show' }} file pickers</TooltipContent>
                </Tooltip>
              </div>
            </div>
            <p v-if="notice" role="status" class="mt-3 flex items-center gap-2 text-sm">
              {{ notice.text }}
              <Button v-if="notice.undo" size="xs" variant="outline" @click="notice.undo">Undo</Button>
              <Button size="xs" variant="ghost" @click="notice = undefined">Dismiss</Button>
            </p>
            <div v-if="warnings.length" role="alert" class="mt-3 rounded-md bg-amber-500/15 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
              <p v-for="w in warnings" :key="w">{{ w }}</p>
            </div>
          </CardContent>
        </Card>
        </Collapsible>

        <div v-show="view === 'doc'" class="grid gap-4" :class="collapsed ? 'grid-cols-[3rem_1fr]' : 'lg:grid-cols-2'">
          <!-- Old document -->
          <Card class="pane min-w-0 gap-0 overflow-hidden py-0 shadow-sm" :class="`mode-${oldMode}`">
            <div v-if="collapsed" class="flex h-full flex-col items-center gap-3 py-2">
              <Tooltip>
                <TooltipTrigger as-child>
                  <Button variant="ghost" size="icon-sm" aria-label="Expand old document" :aria-expanded="false" @click="collapsed = false">
                    <PanelLeftOpen />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">Show old document</TooltipContent>
              </Tooltip>
              <span class="text-xs font-medium text-muted-foreground [writing-mode:vertical-rl]">Old · {{ oldFile?.name ?? 'no file' }}</span>
            </div>
            <template v-else>
              <div class="flex flex-wrap items-center gap-2 border-b border-t-2 border-t-red-500 bg-red-500/5 px-3 py-2">
                <Tooltip>
                  <TooltipTrigger as-child>
                    <Button variant="ghost" size="icon-sm" aria-label="Collapse old document" :aria-expanded="true" @click="collapsed = true">
                      <PanelLeftClose />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Hide old document</TooltipContent>
                </Tooltip>
                <Badge class="border-transparent bg-red-500/15 text-red-700 dark:text-red-300">Old</Badge>
                <span class="min-w-0 flex-1 truncate text-sm font-medium">{{ oldFile?.name ?? '—' }}</span>
                <ZoomControl v-model="zoomOld" label="old document" />
                <ToggleGroup type="single" variant="outline" size="sm" :model-value="oldMode" aria-label="Old document display" @update:model-value="setOldMode">
                  <ToggleGroupItem value="original" :class="ON.plain">Original</ToggleGroupItem>
                  <ToggleGroupItem value="del" :class="ON.del">Show deletions</ToggleGroupItem>
                </ToggleGroup>
              </div>
            </template>
            <div
              v-show="!collapsed" ref="oldBody" class="doc-body"
              @scroll="onScroll(true)" @wheel.ctrl.prevent="zoomOld = wheelZoom(zoomOld, $event)"
            >
              <div ref="oldEl" :style="{ zoom: zoomOld }" />
              <div v-if="!oldFile" class="empty">
                <div>
                  <p>{{ newFile ? 'Now add the original document' : 'Drop two or more files anywhere on this page' }}</p>
                  <Button variant="outline" size="sm" class="mt-3" @click="picker?.click()">Choose files</Button>
                </div>
              </div>
            </div>
          </Card>

          <!-- New document -->
          <Card class="pane min-w-0 gap-0 overflow-hidden py-0 shadow-sm" :class="`mode-${newMode}`">
            <div class="flex flex-wrap items-center gap-2 border-b border-t-2 border-t-emerald-500 bg-emerald-500/5 px-3 py-2">
              <Badge class="border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">New</Badge>
              <span class="min-w-0 flex-1 truncate text-sm font-medium">{{ newFile?.name ?? '—' }}</span>
              <ZoomControl v-model="zoomNew" label="new document" />
              <ToggleGroup type="single" variant="outline" size="sm" :model-value="newMode" aria-label="New document display" @update:model-value="setNewMode">
                <ToggleGroupItem value="diff" :class="ON.primary">Show diff</ToggleGroupItem>
                <ToggleGroupItem value="original" :class="ON.plain">Original</ToggleGroupItem>
                <ToggleGroupItem value="add" :class="ON.ins">Show additions</ToggleGroupItem>
              </ToggleGroup>
            </div>
            <div ref="newBody" class="doc-body" @scroll="onScroll(false)" @wheel.ctrl.prevent="zoomNew = wheelZoom(zoomNew, $event)">
              <div ref="newEl" :style="{ zoom: zoomNew }" />
              <p v-if="!newFile" class="empty">{{ oldFile ? 'Now add the revised document' : 'The marked-up revision will appear here' }}</p>
            </div>
          </Card>
        </div>

        <Card v-show="view !== 'doc'" class="gap-0 overflow-hidden py-0">
          <div ref="textEl" />
          <p v-if="!oldFile || !newFile" class="empty py-16">Add both documents above to see the text diff</p>
        </Card>
      </main>
    </div>
  </TooltipProvider>
</template>
