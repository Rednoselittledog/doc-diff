<script setup lang="ts">
import { html as diffHtml } from 'diff2html'
import { createTwoFilesPatch } from 'diff'
import { ArrowRight, ChevronDown, ChevronUp, FileDiff, FileText, Moon, PanelLeftClose, PanelLeftOpen, Sun } from 'lucide-vue-next'
import type { Common } from '~/utils/diff'
import type { Seg } from '~/utils/docs'

type View = 'doc' | 'side-by-side' | 'line-by-line'
const ACCEPT = '.docx,.pdf,.txt'

const oldFile = ref<File>()
const newFile = ref<File>()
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
let ctx: { ia: Seg[], ib: Seg[], common: Common[] } | null = null

let token = 0
async function run() {
  const [a, b] = [oldFile.value, newFile.value]
  const my = ++token
  ctx = null
  clearMirror()
  changes.value = null
  error.value = false
  msg.value = ''
  oldEl.value?.replaceChildren()
  newEl.value?.replaceChildren()
  if (textEl.value) textEl.value.innerHTML = ''
  if (!a || !b) { busy.value = false; return }
  busy.value = true
  try {
    if (view.value === 'doc') {
      // Render into fresh hosts so a superseded run can't append into the current view.
      const ha = document.createElement('div'), hb = document.createElement('div')
      oldEl.value!.replaceChildren(ha)
      newEl.value!.replaceChildren(hb)
      await Promise.all([renderDoc(a, ha), renderDoc(b, hb)])
      if (my !== token) return
      const na = textNodes(ha), nb = textNodes(hb)
      const r = diffRanges(na.map(n => n.nodeValue).join('\n'), nb.map(n => n.nodeValue).join('\n'))
      ctx = { ia: applyMarks(na, r.del, 'del'), ib: applyMarks(nb, r.ins, 'ins', r.ghosts), common: r.common }
      changes.value = r.changes
    }
    else {
      const [ta, tb] = (await Promise.all([toText(a), toText(b)])).map(cleanText) as [string, string]
      if (my !== token) return
      const patch = createTwoFilesPatch(a.name, b.name, ta, tb, '', '', { context: fullText.value ? 1e9 : 3 })
      textEl.value!.innerHTML = diffHtml(patch, {
        outputFormat: view.value, drawFileList: false, matching: 'lines', diffStyle: 'word', colorScheme: theme.value as never,
      })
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

// ---- Sync scrolling: keep the same shared text at the same height in both panes ----
const topOf = (g: Seg) => { const r = document.createRange(); r.selectNodeContents(g.node); return r.getBoundingClientRect() }
let ignoreScroll: HTMLElement | null = null
// Browsers already fire scroll at most once per frame, and each sync is two binary searches: no throttling needed.
function onScroll(fromA: boolean) {
  const src = fromA ? oldBody.value : newBody.value, dst = fromA ? newBody.value : oldBody.value
  if (src && ignoreScroll === src) { ignoreScroll = null; return } // our own programmatic scroll
  if (!syncScroll.value || !ctx || !src || !dst || !src.clientHeight || !dst.clientHeight) return
  const [si, di] = fromA ? [ctx.ia, ctx.ib] : [ctx.ib, ctx.ia]
  if (!si.length || !di.length) return
  const top = src.getBoundingClientRect().top
  let lo = 0, hi = si.length - 1 // first text piece whose bottom is below the pane top
  while (lo < hi) { const m = (lo + hi) >> 1; if (topOf(si[m]!).bottom <= top) lo = m + 1; else hi = m }
  const g = si[lo]!
  const offsetInPane = topOf(g).top - top
  const t = mapPoint(ctx.common, g.start, fromA)
  lo = 0; hi = di.length - 1 // last piece starting at or before the mapped offset
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (di[m]!.start <= t) lo = m; else hi = m - 1 }
  const before = dst.scrollTop
  dst.scrollTop += topOf(di[lo]!).top - dst.getBoundingClientRect().top - offsetInPane
  // Horizontal: same fraction of the scrollable width, so it lines up even at different zoom levels.
  const beforeX = dst.scrollLeft
  const srcMaxX = src.scrollWidth - src.clientWidth, dstMaxX = dst.scrollWidth - dst.clientWidth
  if (srcMaxX > 0 && dstMaxX > 0) dst.scrollLeft = (src.scrollLeft / srcMaxX) * dstMaxX
  if (dst.scrollTop !== before || dst.scrollLeft !== beforeX) ignoreScroll = dst
}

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

      <main class="mx-auto max-w-[1800px] space-y-4 p-4" :style="{ '--chrome': filesOpen ? '19rem' : '12rem' }">
        <Collapsible v-model:open="filesOpen" as-child>
        <Card class="gap-0 py-0 shadow-sm">
          <CardContent class="grid p-4">
            <CollapsibleContent class="collapse-anim">
              <div class="grid items-end gap-3 pb-4 md:grid-cols-[1fr_auto_1fr]">
                <FileDrop v-model="oldFile" label="Original (old)" :accept="ACCEPT" tone="old" />
                <ArrowRight class="mb-6 hidden size-4 text-primary md:block" aria-hidden="true" />
                <FileDrop v-model="newFile" label="Revised (new)" :accept="ACCEPT" tone="new" />
              </div>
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
                <Badge v-else-if="changes !== null" :variant="changes ? 'default' : 'outline'">
                  {{ changes ? `${changes} change${changes > 1 ? 's' : ''}` : 'No differences' }}
                </Badge>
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
              <p v-if="!oldFile" class="empty">Add the original document above</p>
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
              <p v-if="!newFile" class="empty">Add the revised document above</p>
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
