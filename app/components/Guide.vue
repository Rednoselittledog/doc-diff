<script setup lang="ts">
import { Pause, Play, X } from 'lucide-vue-next'
import type { Example } from '~/utils/examples'

const emit = defineEmits<{ example: [name: Example] }>()

// Clips are recordings of the app itself: scripts/record-guide.mjs makes them again after the interface changes.
const TOPICS = [
  { id: 'add', title: 'Add your files', text: 'Drag both versions onto the page, or press Choose files. The older file goes to Before, the newer one to After.', try: 'contract' },
  { id: 'pick', title: 'Choose which two to compare', text: 'With more than two files, drag one onto Before or After. You can also press Before or After on the file itself.', try: 'drafts' },
  { id: 'read', title: 'Read the changes', text: 'Red was removed, green was added. The arrows jump from one change to the next, and both sides move together.', try: 'handbook' },
  { id: 'view', title: 'Change the view', text: 'See the edits on the document pages, or as plain text in one or two columns.', try: 'contract' },
] as const
export type Topic = typeof TOPICS[number]['id']

const dialog = ref<HTMLDialogElement>()
const video = ref<HTMLVideoElement>()
const topic = ref<Topic>('add')
const now = computed(() => TOPICS.find(x => x.id === topic.value)!)
const clip = computed(() => lang.value === 'th' ? `${topic.value}-th` : topic.value) // the clips show the app in the same language
const opened = ref(false)
const playing = ref(false)

function open(at: Topic) {
  topic.value = at
  opened.value = true
  dialog.value!.showModal()
}
defineExpose({ open })

// Moves by itself unless the system asks for less motion; then the first frame waits for Play.
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
function toggle() {
  const v = video.value!
  if (v.paused) v.play()
  else v.pause()
}
function tryIt() {
  dialog.value!.close()
  emit('example', now.value.try)
}
</script>

<template>
  <dialog ref="dialog" class="guide panel" aria-labelledby="guide-title" @close="opened = false" @click.self="dialog!.close()">
    <div v-if="opened" class="p-4 sm:p-6">
      <div class="mb-4 flex items-center justify-between gap-3">
        <h2 id="guide-title" class="font-heading text-2xl font-semibold">{{ t('How to use Docs Diff') }}</h2>
        <Button variant="ghost" size="icon" :aria-label="t('Close')" @click="dialog!.close()"><X /></Button>
      </div>
      <div class="grid gap-4 md:grid-cols-[15rem_1fr] md:gap-6">
        <div class="flex flex-wrap content-start gap-1.5 md:flex-col" role="group" :aria-label="t('Topics')">
          <button
            v-for="x in TOPICS" :key="x.id" type="button" :aria-pressed="x.id === topic"
            class="cursor-pointer rounded-2xl px-3.5 py-2 text-left text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 md:py-3 md:text-base"
            :class="x.id === topic ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-accent'"
            @click="topic = x.id"
          >
            {{ t(x.title) }}
          </button>
        </div>
        <div class="min-w-0">
          <div class="relative overflow-hidden rounded-2xl bg-muted">
            <video
              :key="clip" ref="video" class="block aspect-[3/2] w-full" :src="`/guide/${clip}.mp4`" :poster="`/guide/${clip}.jpg`"
              loop muted playsinline :autoplay="!still()" :aria-label="t('Recording: {title}', { title: t(now.title) })" @play="playing = true" @pause="playing = false" @emptied="playing = false"
            />
            <Button size="icon" class="absolute bottom-3 right-3" :aria-label="t(playing ? 'Pause the recording' : 'Play the recording')" @click="toggle">
              <Pause v-if="playing" /><Play v-else />
            </Button>
          </div>
          <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p class="min-w-0 flex-[1_1_18rem] text-base text-pretty">{{ t(now.text) }}</p>
            <Button @click="tryIt">{{ t('Try it with example files') }}</Button>
          </div>
        </div>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.guide {
  width: min(60rem, calc(100vw - 1.5rem)); max-height: calc(100dvh - 1.5rem); margin: auto; padding: 0; overflow: auto;
  color: var(--foreground); border: 0; border-radius: var(--radius-3xl);
}
.guide::backdrop { background: rgb(2 14 32 / 0.6); backdrop-filter: blur(3px); }
.guide[open] { animation: come 0.25s cubic-bezier(0.2, 0.8, 0.2, 1); }
@keyframes come { from { opacity: 0; translate: 0 16px; } }
@media (prefers-reduced-motion: reduce) { .guide[open] { animation: none; } }
</style>
