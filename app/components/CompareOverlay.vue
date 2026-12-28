<script setup lang="ts">
import { ScanLine } from 'lucide-vue-next'

defineProps<{ on: boolean }>()
</script>

<template>
  <!-- Takes no pointer: the pages underneath can still be read and scrolled. -->
  <Transition name="veil">
    <div v-if="on" class="veil" aria-hidden="true">
      <ScanLine class="size-12 text-primary" />
      <p class="text-base font-medium text-foreground">{{ t('Processing…') }}</p>
    </div>
  </Transition>
</template>

<style scoped>
.veil {
  position: absolute; inset: 0; z-index: 10; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.75rem;
  pointer-events: none; background: color-mix(in srgb, var(--background) 62%, transparent); backdrop-filter: blur(1.5px);
}
/* The scan line runs up and down inside its corners. */
.veil :deep(path:last-child) { animation: scan 0.9s ease-in-out infinite alternate; }
@keyframes scan { from { transform: translateY(-5px); } to { transform: translateY(5px); } }

.veil-enter-active { transition: opacity 0.15s ease-out; }
.veil-leave-active { transition: opacity 0.5s ease-in; }
.veil-enter-from, .veil-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .veil :deep(path:last-child) { animation: dim 1.4s ease-in-out infinite alternate; }
  @keyframes dim { to { opacity: 0.25; } }
}
</style>
