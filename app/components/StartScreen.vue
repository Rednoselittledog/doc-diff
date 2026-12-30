<script setup lang="ts">
import { ArrowRight, FolderOpen } from 'lucide-vue-next'
import type { Example } from '~/utils/examples'

defineProps<{ loading: boolean, files: number, dragging: boolean }>()
const emit = defineEmits<{ choose: [], example: [name: Example], back: [] }>()
const root = ref<HTMLElement>()

// The two sheets lean towards the pointer.
function lean(e: PointerEvent) {
  const el = root.value!, r = el.getBoundingClientRect()
  el.style.setProperty('--mx', String((e.clientX - r.left) / r.width - 0.5))
  el.style.setProperty('--my', String((e.clientY - r.top) / r.height - 0.5))
}
</script>

<template>
  <section ref="root" class="start" :class="{ dragging }" @pointermove="lean">
    <SeaPaint />

    <div class="copy">
      <h2 class="headline"><span>{{ t('See what') }}</span> <mark>{{ t('changed') }}</mark></h2>
      <p class="mx-auto mt-5 max-w-md text-base text-pretty sm:text-lg">
        {{ t('Add the old and new version of a document. Every edit is marked on the real page.') }}
      </p>
      <div class="glass mx-auto mt-6 max-w-lg rounded-[2.375rem] p-4 sm:p-5">
        <div class="flex flex-wrap justify-center gap-3">
          <Button v-if="files" class="h-13 bg-[#5cf0b8] px-7 text-base text-[#021226] hover:bg-[#5cf0b8]/90" @click="emit('back')">{{ t('Back to your files') }}<ArrowRight class="size-5" /></Button>
          <Button class="h-13 bg-white px-7 text-base text-[#021226] hover:bg-white/90" @click="emit('choose')"><FolderOpen class="size-5" />{{ t('Choose files') }}</Button>
        </div>
        <p class="mt-4 font-medium"><span class="pointer-coarse:hidden">{{ t('or drop both versions here') }}</span><span class="hidden pointer-coarse:inline">{{ t('Pick both versions at once') }}</span></p>
        <p class="mt-1 text-sm text-balance">{{ t('The older file becomes Before, the newer one After') }}</p>
      </div>
      <p class="mt-4 text-sm text-balance">Word, PDF, TXT, Markdown · {{ t('files stay on this device') }}</p>
      <p id="examples" class="mt-6 text-sm font-medium">{{ t('No files at hand? Try an example') }}</p>
      <div class="mt-3 flex flex-wrap justify-center gap-2" role="group" aria-labelledby="examples">
        <Button v-for="(x, name) in EXAMPLES" :key="name" variant="ghost" class="glass h-11 px-5" :disabled="loading" @click="emit('example', name)">
          {{ t(x.label) }}<span class="font-normal opacity-80">{{ t(x.hint) }}</span>
        </Button>
      </div>
    </div>

    <!-- The same rental agreement as the example files. -->
    <div class="sheets" aria-hidden="true">
      <div class="sheet before" lang="th">
        <span class="tag bg-before text-before-foreground">{{ t('Before') }}<template v-if="dragging"> · {{ t('older file') }}</template></span>
        <b>สัญญาเช่าห้องพัก</b>
        <p>ผู้เช่าชำระค่าเช่าเดือนละ <del>5,000</del> บาท ภายในวันที่ <del>5</del> ของทุกเดือน</p>
        <p>สัญญานี้มีระยะเวลา <del>หนึ่ง</del>ปี นับจากวันที่ลงนาม</p>
        <p>ผู้เช่าดูแลทรัพย์สินในห้องให้อยู่ในสภาพดี</p>
      </div>
      <div class="sheet after" lang="th">
        <span class="tag bg-after text-after-foreground">{{ t('After') }}<template v-if="dragging"> · {{ t('newer file') }}</template></span>
        <b>สัญญาเช่าห้องพัก</b>
        <p>ผู้เช่าชำระค่าเช่าเดือนละ <ins>5,500</ins> บาท ภายในวันที่ <ins>10</ins> ของทุกเดือน</p>
        <p>สัญญานี้มีระยะเวลา <ins>สอง</ins>ปี นับจากวันที่ลงนาม</p>
        <p><ins>ห้ามเลี้ยงสัตว์ทุกชนิดในห้องพัก</ins></p>
        <p>ผู้เช่าดูแลทรัพย์สินในห้องให้อยู่ในสภาพดี</p>
      </div>
    </div>

    <div class="drop-note" aria-hidden="true">
      <p class="font-heading text-4xl font-semibold tracking-tight sm:text-5xl">{{ t('Drop to compare') }}</p>
      <p class="mt-3 text-base">{{ t('Anywhere on this page. File dates decide which is older.') }}</p>
    </div>

    <p class="credit">
      <img src="/credit/page.svg" alt=""><img src="/credit/admin.svg" alt="" class="admin">
      <span class="text-left max-sm:grid"><span>{{ t('Page') }} <a href="https://www.facebook.com/1459073940633487" target="_blank" rel="noopener">ติดบัฟ AI ขึ้นแรงค์ S+</a></span><span><span class="max-sm:hidden">&nbsp;· </span>{{ t('made by') }} แอดปลานิล</span></span>
    </p>
  </section>
</template>

<style scoped>
.start {
  --mx: 0; --my: 0; --w: clamp(200px, 19vw, 270px);
  position: relative; isolation: isolate; overflow: hidden;
  min-height: 100svh; margin-top: -3.5rem; /* the paint runs under the header */
  padding: clamp(5.5rem, 27vh - 6.5rem, 12rem) 1rem 4rem;
  text-align: center; color: #fff;
  background: radial-gradient(50% 60% at 85% 30%, #04b3b8, transparent), radial-gradient(50% 60% at 10% 70%, #0b7f86, transparent), #021226;
}
/* Dark water behind the words keeps them readable wherever the paint turns bright. */
.start::before {
  content: ''; position: absolute; inset: 0; z-index: -2;
  background: radial-gradient(44rem 30rem at 50% 42%, rgb(2 14 32 / 0.78) 45%, transparent);
}

.copy { position: relative; max-width: 44rem; margin: 0 auto; }
.headline {
  font: 600 clamp(3.4rem, min(10vw, 14vh), 7.5rem)/0.95 var(--font-heading); letter-spacing: -0.05em;
  animation: rise 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.headline mark {
  display: block; padding-bottom: 0.12em; font-family: 'Fraunces', var(--font-heading); letter-spacing: -0.04em;
  background: linear-gradient(95deg, #45d5ea, #5cf0b8 70%); background-clip: text; color: transparent;
}
/* Thai stacks vowels and tone marks above and below its letters, so it needs the room Latin doesn't. */
.headline:lang(th) { font-size: clamp(2.8rem, min(8.5vw, 11.5vh), 6rem); line-height: 1.28; letter-spacing: 0; }
.headline:lang(th) mark { padding-bottom: 0; font-family: 'Mali', var(--font-heading); letter-spacing: 0; }
/* Glass carries no colour of its own, only the blurred paint and a lit edge. */
.glass { color: #fff; backdrop-filter: blur(14px) saturate(1.4); box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.45), inset 0 0 0 1px rgb(255 255 255 / 0.16); }
button.glass:hover { color: #fff; background: rgb(255 255 255 / 0.14); }

.copy { transition: opacity 0.25s; }
.drop-note { position: fixed; inset: calc(20vh + 22rem) 1rem auto; opacity: 0; translate: 0 16px; pointer-events: none; transition: opacity 0.3s, translate 0.5s cubic-bezier(0.2, 0.8, 0.2, 1); }

.credit { position: absolute; inset: auto 1rem 0.75rem; display: flex; align-items: center; justify-content: center; font-size: 0.875rem; text-wrap: balance; text-shadow: 0 0 6px #021226, 0 0 14px #021226; transition: opacity 0.25s; }
.credit img { flex: none; width: 2rem; height: 2rem; border-radius: 50%; }
.credit img:first-child { position: relative; z-index: 1; margin-right: -0.4rem; } /* the front circle of the two */
.credit .admin { padding: 0.2rem; background: #fff; }
.credit > span { margin-left: 0.6rem; }
.credit a { display: inline-block; font-weight: 600; text-decoration: underline; text-underline-offset: 0.25em; }

.sheets { position: absolute; inset: 0; z-index: -1; perspective: 1100px; pointer-events: none; }
.sheet {
  position: absolute; top: 24%; width: var(--w); padding: 2rem 1.25rem 1.5rem; text-align: left;
  font: 400 0.8rem/1.75 var(--font-sans); color: #1d2b36; background: linear-gradient(160deg, #fff, #eaf3f5); border-radius: 10px;
  box-shadow: 0 40px 60px -24px rgb(0 8 24 / 0.7), 0 2px 0 #fff inset;
  transform-style: preserve-3d;
  transform: rotateY(calc(var(--ry) + var(--mx) * 22deg)) rotateX(calc(6deg - var(--my) * 18deg)) rotateZ(var(--rz));
  transition: transform 0.3s ease-out, left 0.6s cubic-bezier(0.2, 0.8, 0.2, 1), right 0.6s cubic-bezier(0.2, 0.8, 0.2, 1), scale 0.6s cubic-bezier(0.2, 0.8, 0.2, 1); animation: float 4.4s ease-in-out infinite alternate;
}
/* More pages behind the first, so each document has real depth when it turns. */
.sheet::before, .sheet::after {
  content: ''; position: absolute; inset: 0; border-radius: inherit; background: #d5e4e6; transform: translateZ(-14px);
  box-shadow: 0 0 0 1px rgb(2 18 38 / 0.12);
}
.sheet::after { background: #b4cdd2; transform: translateZ(-28px); }
.sheet.before { left: max(3rem, calc(50% - 38rem)); --ry: 24deg; --rz: -7deg; }
.sheet.after { right: max(3rem, calc(50% - 38rem)); --ry: -24deg; --rz: 6deg; animation-delay: -2.2s; }
.sheet b { display: block; margin-bottom: 0.5rem; font-size: 1.05rem; }
.sheet p { margin-top: 0.4rem; }
.sheet del, .sheet ins { padding: 0 0.15em; border-radius: 3px; text-decoration: none; }
.sheet del { background: var(--del-bg); }
.sheet ins { background: var(--ins-bg); }
.tag { position: absolute; transform: translateZ(18px); top: -0.8rem; left: 1rem; padding: 0.1rem 0.75rem; border-radius: 99px; font-weight: 600; }

/* No room beside the headline: the sheets move below it, overlapping. */
@media (max-width: 1080px) {
  .start { padding-top: 8rem; padding-bottom: 4rem; }
  .sheets { position: relative; display: flex; justify-content: center; margin-top: 3rem; }
  .sheet { position: relative; inset: auto !important; flex: 0 1 220px; min-width: 0; padding: 1.75rem 0.9rem 1rem; font-size: 0.72rem; }
  .sheet.before { margin-right: -1rem; }
}
/* Files over the page: the words step aside and the two sheets come together to receive them. */
.start.dragging :is(.copy, .credit) { opacity: 0; }
.start.dragging .drop-note { opacity: 1; translate: none; }
.start.dragging .sheets { position: fixed; inset: 0; margin: 0; }
.start.dragging .sheet { position: absolute; top: 20vh !important; width: var(--w); margin: 0; scale: 1.12; }
.start.dragging .sheet.before { left: calc(50% - var(--w) - 1.75rem) !important; --ry: 12deg; --rz: -4deg; }
.start.dragging .sheet.after { right: calc(50% - var(--w) - 1.75rem) !important; --ry: -12deg; --rz: 4deg; }
@keyframes float { to { translate: 0 -14px; } }
@keyframes rise { from { translate: 0 24px; } }
@media (prefers-reduced-motion: reduce) {
  .sheet, .headline { animation: none; }
  .sheet, .copy, .credit, .drop-note { transition: none; }
}
</style>
