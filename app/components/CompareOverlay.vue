<script setup lang="ts">
defineProps<{ title: string, step: string, percent: number }>()
const emit = defineEmits<{ cancel: [] }>()
</script>

<template>
  <!-- Only the card takes the pointer: the pages underneath can be read and scrolled while they wait. -->
  <div class="scrim">
    <div class="box panel">
      <div class="stage" aria-hidden="true">
        <div class="sheet before"><i /><i class="hit" /><i /><i class="hit late" /><i /></div>
        <div class="sheet after"><i /><i class="hit" /><i /><i class="hit late" /><i /></div>
      </div>
      <p class="font-heading text-xl font-semibold">{{ title }}</p>
      <p class="mt-1 flex justify-center gap-2 text-sm text-muted-foreground">
        <span role="status" class="truncate">{{ step }}</span>
        <span role="progressbar" aria-label="Progress" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100" class="font-mono tabular-nums">{{ percent }}%</span>
      </p>
      <Button variant="outline" size="sm" class="mt-4" :disabled="percent === 100" @click="emit('cancel')">Cancel</Button>
    </div>
  </div>
</template>

<style scoped>
.scrim {
  position: absolute; inset: 0; z-index: 20; display: grid; align-items: center; justify-items: center; padding: 1rem;
  border-radius: var(--radius-3xl); pointer-events: none;
  background: radial-gradient(closest-side, color-mix(in oklch, var(--background) 60%, transparent), color-mix(in oklch, var(--background) 20%, transparent));
}
/* Sticky both ways: on a tall phone page the card stays on screen. */
.box { position: sticky; top: 5rem; bottom: 1rem; width: min(20rem, 100%); padding: 1.5rem; border-radius: var(--radius-3xl); text-align: center; pointer-events: auto; }

/* Two sheets slide over each other while their changed lines light up, red on the old one and green on the new.
   Only transform and opacity move, so it stays smooth while pages are being drawn. */
.stage { display: flex; justify-content: center; gap: 0.75rem; height: 8.5rem; perspective: 700px; }
.sheet {
  display: grid; align-content: start; gap: 0.6rem; width: 5.25rem; height: 7rem; padding: 0.9rem 0.7rem; border-radius: 8px;
  background: linear-gradient(160deg, #fff, #e3eff2); box-shadow: 0 18px 24px -12px rgb(0 8 24 / 0.55);
  animation: 3.2s cubic-bezier(0.6, 0, 0.3, 1) infinite alternate;
}
.before { transform: rotateY(24deg) rotateZ(-5deg); animation-name: meet-old; }
.after { transform: rotateY(-24deg) rotateZ(5deg); animation-name: meet-new; }
.sheet i { position: relative; height: 0.45rem; border-radius: 99px; background: #c3d3da; }
.sheet i:nth-child(3) { width: 75%; }
.sheet i:last-child { width: 55%; }
.hit::after { content: ''; position: absolute; inset: -0.12rem -0.2rem; border-radius: inherit; background: #f2777a; animation: light 1.6s ease-in-out infinite alternate both; }
.after .hit::after { background: #35b573; animation-delay: 0.35s; }
.late::after { animation-delay: 0.8s; }
.after .late::after { animation-delay: 1.15s; }
@keyframes meet-old { to { transform: translate3d(1.9rem, 4px, 0) rotateY(6deg) rotateZ(-2deg); } }
@keyframes meet-new { to { transform: translate3d(-1.9rem, -4px, 40px) rotateY(-6deg) rotateZ(2deg); } }
@keyframes light { from { opacity: 0; } }

.overlay-enter-active { transition: opacity 0.15s ease-out; }
.overlay-leave-active { transition: opacity 0.5s ease-in; }
.overlay-enter-from, .overlay-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
</style>
