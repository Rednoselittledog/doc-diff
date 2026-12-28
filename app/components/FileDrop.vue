<script setup lang="ts">
import { FileText, Upload, X } from 'lucide-vue-next'
import type { Key } from '~/utils/i18n'

const props = defineProps<{ file?: File, label: Key, accept: string, tone: 'old' | 'new' }>()
const emit = defineEmits<{ add: [files: File[]], dropped: [e: DragEvent], clear: [], drag: [file: File | undefined] }>()
const toneCls = computed(() => props.tone === 'old'
  ? 'bg-before text-before-foreground'
  : 'bg-after text-after-foreground')
const id = useId()
const over = ref(false)

function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  emit('add', [...input.files ?? []])
  input.value = '' // picking the same file again must fire change
}
function onDragStart(e: DragEvent) {
  e.dataTransfer!.setData('text/plain', props.file!.name) // Firefox needs data to start a drag
  e.dataTransfer!.effectAllowed = 'move'
  emit('drag', props.file)
}
</script>

<template>
  <div class="grid min-w-0 gap-1.5">
    <Label :for="id">{{ t(props.label) }}</Label>
    <label
      :for="id"
      class="group relative flex h-16 cursor-pointer items-center gap-3 rounded-2xl bg-muted px-3.5 transition-[background-color,scale]
             hover:bg-accent has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/50"
      :class="over ? 'scale-[1.02] bg-accent outline-2 outline-primary' : !file && 'outline-2 -outline-offset-2 outline-dashed outline-foreground/20'"
      :draggable="!!file"
      @dragstart="onDragStart"
      @dragend="over = false; emit('drag', undefined)"
      @dragover.prevent="over = true"
      @dragleave="over = false"
      @drop.prevent.stop="over = false; emit('dropped', $event)"
    >
      <input :id="id" type="file" multiple class="sr-only" :accept="accept" @change="onPick">
      <div class="flex size-9 shrink-0 items-center justify-center rounded-[calc(var(--radius-2xl)-0.875rem)]" :class="toneCls">
        <FileText v-if="file" class="size-4" />
        <Upload v-else class="size-4" />
      </div>
      <div class="min-w-0 flex-1 leading-tight">
        <template v-if="file">
          <p class="truncate text-sm font-medium">{{ file.name }}</p>
          <p class="text-xs text-muted-foreground">{{ fileSize(file) }} · {{ t('click to choose another file') }}</p>
        </template>
        <template v-else>
          <p class="text-sm font-medium">{{ t(over ? 'Drop to use here' : 'Drop one or more files') }}</p>
          <p class="text-xs text-muted-foreground">{{ t('or click to browse') }} · {{ FILE_TYPES }}</p>
        </template>
      </div>
      <Button
        v-if="file" variant="ghost" size="icon-xs" class="hover:bg-card/60 dark:hover:bg-card/60" :aria-label="t('Take {name} out of the comparison', { name: file.name })"
        @click.prevent.stop="emit('clear')"
      >
        <X />
      </Button>
    </label>
  </div>
</template>
