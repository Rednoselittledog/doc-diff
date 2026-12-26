<script setup lang="ts">
defineProps<{ step: string, percent: number }>()
const emit = defineEmits<{ cancel: [] }>()
</script>

<template>
  <div class="mt-3 flex items-center gap-4 rounded-2xl bg-muted px-4 py-3">
    <div class="min-w-0 flex-1">
      <p class="flex justify-between gap-3 text-sm">
        <span role="status" class="truncate">{{ step }}</span><span class="font-mono tabular-nums">{{ percent }}%</span>
      </p>
      <div class="trail" role="progressbar" aria-label="Comparing" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100">
        <div class="walked" :style="{ width: `${percent}%` }" />
      </div>
    </div>
    <Button variant="outline" @click="emit('cancel')">Cancel</Button>
  </div>
</template>

<style scoped>
.trail { position: relative; height: 8px; margin: 0.6rem 0 0.25rem; border-radius: 99px; background: color-mix(in oklch, var(--foreground) 14%, transparent); }
.walked { height: 100%; border-radius: inherit; background: linear-gradient(90deg, #04b3b8, #5cf0b8); transition: width 0.3s ease-out; }
</style>
