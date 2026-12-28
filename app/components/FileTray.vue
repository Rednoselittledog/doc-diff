<script setup lang="ts">
import { FileText, X } from 'lucide-vue-next'

defineProps<{ files: File[], oldFile?: File, newFile?: File, dragging?: File }>()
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
      {{ t('Choose which two files to compare') }}
      <span class="font-normal text-muted-foreground">· {{ t('press Before or After on a file, or drag it') }}</span>
    </h2>
    <ul class="flex max-h-32 flex-wrap gap-2 overflow-y-auto max-sm:pr-2.5">
      <li
        v-for="f in files" :key="`${f.name}-${f.size}-${f.lastModified}`" draggable="true"
        class="flex min-w-0 max-w-full cursor-grab items-center gap-1.5 rounded-full bg-muted py-1.5 pl-3 pr-1.5 transition-[background-color,opacity] duration-200 hover:bg-accent active:cursor-grabbing"
        :class="f === dragging && 'opacity-50'"
        @dragstart="onDragStart($event, f)" @dragend="emit('drag', undefined)"
      >
        <FileText class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span class="max-w-[16rem] truncate text-sm" :title="f.name">{{ f.name }}</span>
        <span class="shrink-0 whitespace-nowrap font-mono text-xs text-muted-foreground">{{ fileSize(f) }}</span>
        <Button
          size="xs" variant="outline" :aria-pressed="f === oldFile" :aria-label="t('Use {name} as before', { name: f.name })"
          :class="f === oldFile ? 'bg-before text-before-foreground hover:bg-before hover:text-before-foreground' : 'bg-card hover:bg-card/60'"
          @click="emit('use', f, 'old')"
        >
          {{ t('Before') }}
        </Button>
        <Button
          size="xs" variant="outline" :aria-pressed="f === newFile" :aria-label="t('Use {name} as after', { name: f.name })"
          :class="f === newFile ? 'bg-after text-after-foreground hover:bg-after hover:text-after-foreground' : 'bg-card hover:bg-card/60'"
          @click="emit('use', f, 'new')"
        >
          {{ t('After') }}
        </Button>
        <Button size="icon-xs" variant="ghost" class="hover:bg-card/60 dark:hover:bg-card/60" :aria-label="t('Remove {name}', { name: f.name })" @click="emit('remove', f)">
          <X />
        </Button>
      </li>
    </ul>
  </section>
</template>
