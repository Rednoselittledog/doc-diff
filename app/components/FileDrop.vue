<script setup lang="ts">
import { FileText, Upload, X } from 'lucide-vue-next'

const file = defineModel<File | undefined>()
const props = defineProps<{ label: string, accept: string, tone: 'old' | 'new' }>()
const toneCls = computed(() => props.tone === 'old'
  ? 'bg-red-500/15 text-red-600 dark:text-red-300'
  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300')
const id = useId()
const over = ref(false)
const input = ref<HTMLInputElement>()

function onDrop(e: DragEvent) {
  over.value = false
  const f = e.dataTransfer?.files[0]
  if (f) file.value = f
}
function onPick(e: Event) {
  file.value = (e.target as HTMLInputElement).files?.[0]
}
function clear() {
  file.value = undefined
  if (input.value) input.value.value = ''
}
const size = computed(() => {
  const b = file.value?.size ?? 0
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`
})
</script>

<template>
  <div class="grid min-w-0 gap-1.5">
    <Label :for="id">{{ props.label }}</Label>
    <label
      :for="id"
      class="group relative flex h-16 cursor-pointer items-center gap-3 rounded-lg border border-dashed px-3 transition-colors
             hover:border-ring hover:bg-muted/50 has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/50"
      :class="over ? 'border-primary bg-muted' : file ? 'border-solid bg-muted/30' : ''"
      @dragover.prevent="over = true"
      @dragleave="over = false"
      @drop.prevent="onDrop"
    >
      <input :id="id" ref="input" type="file" class="sr-only" :accept="accept" @change="onPick">
      <div class="flex size-9 shrink-0 items-center justify-center rounded-md" :class="toneCls">
        <FileText v-if="file" class="size-4" />
        <Upload v-else class="size-4" />
      </div>
      <div class="min-w-0 flex-1 leading-tight">
        <template v-if="file">
          <p class="truncate text-sm font-medium">{{ file.name }}</p>
          <p class="text-xs text-muted-foreground">{{ size }} · drop or click to replace</p>
        </template>
        <template v-else>
          <p class="text-sm font-medium">{{ over ? 'Drop to upload' : 'Drop a file here' }}</p>
          <p class="text-xs text-muted-foreground">or click to browse · .docx, .pdf, .txt</p>
        </template>
      </div>
      <Button
        v-if="file" variant="ghost" size="icon-xs" :aria-label="`Remove ${file.name}`"
        @click.prevent.stop="clear"
      >
        <X />
      </Button>
    </label>
  </div>
</template>
