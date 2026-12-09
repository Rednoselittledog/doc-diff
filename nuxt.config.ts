import tailwindcss from '@tailwindcss/vite'

// Pure client-side app: files never leave the browser, so no SSR needed.
export default defineNuxtConfig({
  ssr: false,
  devtools: { enabled: false },
  modules: ['shadcn-nuxt'],
  shadcn: { prefix: '', componentDir: './app/components/ui' },
  css: ['~/assets/tailwind.css', 'diff2html/bundles/css/diff2html.min.css', 'pdfjs-dist/web/pdf_viewer.css', '~/assets/main.css'],
  vite: { plugins: [tailwindcss()] },
  app: { head: { title: 'Docs Diff', htmlAttrs: { lang: 'en' } } },
})
