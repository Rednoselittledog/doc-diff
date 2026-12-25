<script setup lang="ts">
import { FileText, GripVertical, X } from 'lucide-vue-next'

defineProps<{ files: File[], oldFile?: File, newFile?: File }>()
const emit = defineEmits<{ use: [file: File, side: 'old' | 'new'], remove: [file: File], drag: [file: File | undefined] }>()

function onDragStart(e: DragEvent, f: File) {
  e.dataTransfer!.setData('text/plain', f.name) // Firefox needs data to start a drag
  e.dataTransfer!.effectAllowed = 'move'
  emit('drag', f)
}
</script>

<template>
  <section class="pb-4" aria-labelledby="tray-title">
    <h2 id="tray-title" class="mb-1.5 text-sm font-medium">
      Your files <span class="font-normal text-muted-foreground">· drag onto Original or Revised, or pick a side</span>
    </h2>
    <ul class="flex max-h-32 flex-wrap gap-2 overflow-y-auto">
      <li
        v-for="f in files" :key="`${f.name}-${f.size}-${f.lastModified}`" draggable="true"
        class="flex min-w-0 max-w-full cursor-grab items-center gap-1.5 rounded-lg border bg-background py-1 pl-1.5 pr-1 active:cursor-grabbing"
        @dragstart="onDragStart($event, f)" @dragend="emit('drag', undefined)"
      >
        <GripVertical class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <FileText class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span class="max-w-[16rem] truncate text-sm" :title="f.name">{{ f.name }}</span>
        <Button
          size="xs" variant="outline" :aria-pressed="f === oldFile" :aria-label="`Use ${f.name} as original`"
          :class="f === oldFile && 'border-red-600 bg-red-600 text-white hover:bg-red-600 hover:text-white dark:bg-red-600'"
          @click="emit('use', f, 'old')"
        >
          Original
        </Button>
        <Button
          size="xs" variant="outline" :aria-pressed="f === newFile" :aria-label="`Use ${f.name} as revised`"
          :class="f === newFile && 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-700 hover:text-white dark:bg-emerald-700'"
          @click="emit('use', f, 'new')"
        >
          Revised
        </Button>
        <Button size="icon-xs" variant="ghost" :aria-label="`Remove ${f.name}`" @click="emit('remove', f)">
          <X />
        </Button>
      </li>
    </ul>
  </section>
</template>
