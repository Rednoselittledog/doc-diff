<script setup lang="ts">
import { FileUp } from 'lucide-vue-next'

defineProps<{ tone: 'old' | 'new', over: boolean }>()
</script>

<template>
  <button
    type="button" class="absolute inset-4 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl p-4 text-center
                         outline-none transition-[background-color] duration-200 focus-visible:ring-3 focus-visible:ring-ring/50"
    :class="tone === 'old'
      ? ['hover:bg-before/35', over ? 'bg-before/50' : 'bg-before/15']
      : ['hover:bg-after/35', over ? 'bg-after/50' : 'bg-after/15']"
  >
    <span class="mb-3 grid size-14 place-items-center rounded-2xl" :class="tone === 'old' ? 'bg-before text-before-foreground' : 'bg-after text-after-foreground'">
      <FileUp class="size-6" />
    </span>
    <span class="font-heading text-xl font-semibold">{{ over ? 'Drop' : 'Add' }} the {{ tone === 'old' ? 'old' : 'new' }} version here</span>
    <span class="text-sm">Drop a file or click to choose · .docx, .pdf, .txt</span>
  </button>
</template>
