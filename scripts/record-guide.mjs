// Records the clips in public/guide and the GIFs in docs from the running app, once in English and once in Thai.
// Needs Chrome (or CHROME=path) and ffmpeg. Usage: npm run dev, then: node scripts/record-guide.mjs [url] [clip…]
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { lang, t } from '../app/utils/i18n.ts'

const [url = 'http://localhost:3000/', ...only] = process.argv.slice(2)
const PORT = 9391, W = 1110, H = 740
const chromePath = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(p => p && existsSync(p))
const work = mkdtempSync(join(tmpdir(), 'guide-'))
const chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(work, 'profile')}`, 'about:blank'])
const wait = ms => new Promise(r => setTimeout(r, ms))

let page
for (let i = 0; i < 80 && !page; i++) {
  await wait(250)
  page = await fetch(`http://127.0.0.1:${PORT}/json`).then(r => r.json()).then(l => l.find(x => x.type === 'page')).catch(() => {})
}
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => { ws.onopen = r })
let id = 0, frames = null
const replies = new Map()
const send = (method, params = {}) => new Promise((r) => { replies.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
ws.onmessage = (e) => {
  const m = JSON.parse(e.data)
  if (m.id) return replies.get(m.id)?.(m.result)
  if (m.method !== 'Page.screencastFrame') return
  send('Page.screencastFrameAck', { sessionId: m.params.sessionId })
  frames?.push([m.params.metadata.timestamp, m.params.data])
}
const run = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
  return r.result.value
}
const until = async (x) => { for (let i = 0; i < 100; i++) { if (await run(x)) return; await wait(100) } throw new Error(`timeout: ${x}`) }

// In the page: a visible pointer, and drags made of the same events a real drag fires.
const HELPERS = `(() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms))
  const c = document.createElement('div')
  c.innerHTML = '<svg width="34" height="34" viewBox="0 0 24 24"><path d="M4 2l16 11-7 1.2 4 7-3 1.6-4-7L5 21z" fill="#08202e" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  c.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;pointer-events:none;filter:drop-shadow(0 3px 4px rgb(0 0 0/.35))'
  document.body.append(c)
  let at = [${W} * 0.5, ${H} * 0.92]
  const put = () => { c.style.translate = at[0] + 'px ' + at[1] + 'px' }
  put()
  const under = () => document.elementFromPoint(...at)
  const mid = e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }
  async function move(to, ms = 800, tick) {
    const from = at, t0 = performance.now()
    for (let k = 0; k < 1;) {
      await new Promise(requestAnimationFrame)
      k = Math.min(1, (performance.now() - t0) / ms)
      const s = k * k * (3 - 2 * k)
      at = [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s]
      put(); tick?.()
    }
  }
  const press = async () => { c.animate({ scale: [1, .8, 1] }, 220); await sleep(120) }
  const btn = t => [...document.querySelectorAll('button')].find(b => b.offsetHeight && (b.textContent.trim().startsWith(t) || b.ariaLabel === t))
  async function click(t) { const b = typeof t === 'string' ? btn(t) : t; await move(mid(b)); await sleep(150); await press(); b.click() }
  const fire = (el, type, dataTransfer) => el.dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }))
  async function drag(dt, ghost, target, ms) {
    ghost.style.cssText += ';position:fixed;left:0;top:0;margin:0;z-index:99998;pointer-events:none;opacity:.95'
    document.body.append(ghost)
    const follow = () => { ghost.style.translate = (at[0] - 30) + 'px ' + (at[1] + 14) + 'px'; fire(under() ?? document.body, 'dragover', dt) }
    follow(); await sleep(450)
    const beat = setInterval(follow, 60)
    const t = target(); await move(mid(t), ms, follow); await sleep(650)
    clearInterval(beat); fire(under(), 'drop', dt); ghost.remove()
  }
  window.G = { sleep, move, click, btn, mid, press, fire, drag }
})()`

const L = (key, values) => JSON.stringify(t(key, values)) // a label as the page shows it, quoted for its script
const example = label => `G.btn(${L(label)}).click()`
const settled = `/\\d+ (changes?|จุด)/.test(document.querySelector('main').innerText) && !document.querySelector('.veil')`
const clips = () => ({
  add: {
    play: `(async () => {
      const names = ['contract-before.docx', 'contract-after.docx'], dt = new DataTransfer()
      for (const [i, n] of names.entries()) dt.items.add(new File([await (await fetch('examples/' + n)).blob()], n, { lastModified: Date.UTC(2026, i * 3, 12, 3) }))
      const g = document.createElement('div')
      g.innerHTML = names.map((n, i) => '<div style="padding:12px 18px;border-radius:14px;background:#fff;color:#08202e;font:500 15px var(--font-sans);box-shadow:0 12px 24px -8px rgb(0 8 24/.6);margin-top:' + (i ? 6 : 0) + 'px;translate:' + i * 14 + 'px">' + n + '</div>').join('')
      await G.sleep(900)
      await G.drag(dt, g, () => document.querySelector('.headline'), 1300)
      await G.sleep(3800)
    })()`,
    gif: 'home',
  },
  pick: {
    before: example('Four drafts'),
    play: `(async () => {
      const li = [...document.querySelectorAll('li[draggable]')].find(l => l.textContent.includes('draft-2'))
      await G.sleep(500); await G.move([li.getBoundingClientRect().x + 60, G.mid(li)[1]]); await G.sleep(200); await G.press()
      const g = li.cloneNode(true); g.style.width = li.offsetWidth + 'px'
      const dt = new DataTransfer(); G.fire(li, 'dragstart', dt); await G.sleep(60)
      await G.drag(dt, g, () => [...document.querySelectorAll('.fixed p')].find(p => p.textContent === ${L('Drop here for {name}', { name: t('Before') })}).parentElement, 1200)
      G.fire(li, 'dragend', dt); await G.sleep(1900)
      await G.click(${L('Use {name} as after', { name: 'policy-draft-3.docx' })}); await G.sleep(2400)
    })()`,
  },
  read: {
    before: example('Long PDF'),
    play: `(async () => {
      await G.sleep(700); await G.click(${L('Next change')}); await G.sleep(1300)
      for (let i = 0; i < 2; i++) { await G.press(); G.btn(${L('Next change')}).click(); await G.sleep(1300) }
      const pane = document.querySelectorAll('.doc-body')[1]; await G.move(G.mid(pane), 700)
      const from = pane.scrollTop, t0 = performance.now()
      for (let k = 0; k < 1;) { await new Promise(requestAnimationFrame); k = Math.min(1, (performance.now() - t0) / 2600); pane.scrollTop = from + 1500 * k * k * (3 - 2 * k) }
      await G.sleep(1200)
    })()`,
    gif: 'compare',
  },
  view: {
    before: example('Contract'),
    play: `(async () => {
      await G.sleep(700); await G.click(${L('Text, two columns')}); await G.sleep(2100)
      await G.click(${L('Text, one column')}); await G.sleep(2100)
      await G.click(${L('Document')}); await G.sleep(1800)
    })()`,
  },
})

const ffmpeg = (...a) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a])
try {
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false })
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] })
  const list = ['en', 'th'].flatMap((l) => {
    lang.value = l
    return Object.entries(clips()).filter(([n]) => !only.length || only.includes(n)).map(([n, clip]) => [l === 'th' ? `${n}-th` : n, clip, l])
  })
  for (const [name, clip, l] of list) {
    await send('Page.navigate', { url })
    await wait(500)
    await run(`localStorage.setItem('lang', '${l}')`)
    await send('Page.reload')
    await wait(500)
    await until(`document.querySelector('.start') && document.fonts.status === 'loaded'`)
    await wait(1200)
    await run(HELPERS)
    if (clip.before) { await run(clip.before); await until(settled); await wait(700) }
    frames = []
    await send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H })
    await run(clip.play)
    const end = Date.now() / 1000 // a page at rest sends no frames, so the last one is held until here
    await send('Page.stopScreencast')
    const shots = frames.map(([t, data], i) => {
      const file = join(work, `${name}-${i}.jpg`)
      writeFileSync(file, Buffer.from(data, 'base64'))
      return `file '${file.replaceAll('\\', '/')}'\nduration ${Math.max(0.01, (frames[i + 1]?.[0] ?? end) - t).toFixed(4)}`
    })
    const txt = join(work, `${name}.txt`), mp4 = `public/guide/${name}.mp4`
    writeFileSync(txt, [...shots, shots.at(-1).split('\n')[0]].join('\n')) // ffmpeg drops the last duration unless its file is named again
    const input = ['-f', 'concat', '-safe', '0', '-i', txt]
    ffmpeg(...input, '-vf', 'fps=24,format=yuv420p', '-c:v', 'libx264', '-crf', '27', '-preset', 'slow', '-movflags', '+faststart', '-an', mp4)
    ffmpeg('-i', mp4, '-frames:v', '1', '-q:v', '5', `public/guide/${name}.jpg`)
    if (clip.gif) ffmpeg(...input, '-vf', 'fps=10,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', `docs/${clip.gif}${l === 'th' ? '-th' : ''}.gif`)
    console.log(name, frames.length, 'frames')
    frames = null
  }
}
finally { send('Browser.close'); await wait(500); chrome.kill(); process.exit() }
