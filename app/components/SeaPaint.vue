<script setup lang="ts">
// Slow sea-coloured paint behind the start screen, one fragment shader. The pointer stirs it.
// Without WebGL the canvas hides and the parent's CSS gradient shows instead.
const canvas = ref<HTMLCanvasElement>()
const ok = ref(true)
let scale = 0.6 // the picture is soft, so fewer pixels look the same and cost a third; a slow computer gets fewer still

const FRAG = `precision highp float;
uniform vec2 r; uniform float t; uniform vec2 m;
vec2 g(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453)*2.-1.;}
float n(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  return .5+.8*mix(mix(dot(g(i),f),dot(g(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(g(i+vec2(0,1)),f-vec2(0,1)),dot(g(i+1.),f-1.),u.x),u.y);}
float fbm(vec2 p){float a=.5,v=0.;for(int i=0;i<4;i++){v+=a*n(p);p=p*1.9+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*r)/min(r.x,r.y);
  vec2 d=m-uv, p=uv*.9+.35*d*exp(-2.5*dot(d,d));
  vec2 q=vec2(fbm(p+t),fbm(p+vec2(5.2,1.3)-t));
  vec2 w=vec2(fbm(p+2.4*q+vec2(1.7,9.2)+t*1.4),fbm(p+2.4*q+vec2(8.3,2.8)-t*1.1));
  float f=fbm(p+2.6*w);
  vec3 c=mix(vec3(.008,.07,.15),vec3(.02,.30,.52),smoothstep(.34,.6,f));
  c=mix(c,vec3(.016,.70,.72),smoothstep(.46,.64,w.x));
  c=mix(c,vec3(.36,.94,.72),smoothstep(.48,.62,q.y)*smoothstep(.42,.6,f));
  c=mix(c,vec3(.0,.03,.10),smoothstep(.46,.32,f)*.8);
  c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.03;
  gl_FragColor=vec4(c,1.);
}`

onMounted(() => {
  const el = canvas.value!
  const gl = el.getContext('webgl', { antialias: false })
  if (!gl) { ok.value = false; return }
  const program = gl.createProgram()!
  for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, src)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.bindAttribLocation(program, 0, 'a')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { ok.value = false; return }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const size = gl.getUniformLocation(program, 'r')
  const time = gl.getUniformLocation(program, 't')
  const pointer = gl.getUniformLocation(program, 'm')

  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const goal = { x: 0, y: 0.2 }, at = { x: 0, y: 0.2 }
  let clock = 12, last = 0, frame = 0
  // Slow frames, counted 40 at a time once the page has settled: first the picture gets coarser, then it holds still.
  let prev = 0, seen = -60, late = 0, tired = false
  function pace(now: number) {
    const gap = now - prev
    prev = now
    if (gap > 250 || ++seen < 1) return // the tab was away, or the page is still starting
    if (gap > 25) late++
    if (seen < 40) return
    if (late > 20) {
      if (scale > 0.25) { scale *= 0.6; resize() }
      else tired = true
    }
    seen = late = 0
  }
  function tick(now: number) {
    pace(now)
    if (tired) return
    if (now - last > 30) draw(now) // the paint moves slowly: 30 frames a second look the same as 60
    frame = requestAnimationFrame(tick)
  }
  function draw(now: number) {
    clock += Math.min(Math.max(now - last, 0) / 1000, 0.05)
    last = now
    at.x += (goal.x - at.x) * 0.1
    at.y += (goal.y - at.y) * 0.1
    gl!.uniform2f(size, el.width, el.height)
    gl!.uniform1f(time, clock * 0.03)
    gl!.uniform2f(pointer, at.x, at.y)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
  }
  function restart() {
    cancelAnimationFrame(frame)
    draw(last)
    if (!still.matches) frame = requestAnimationFrame(tick)
  }
  function resize() {
    el.width = Math.max(1, el.clientWidth * scale)
    el.height = Math.max(1, el.clientHeight * scale)
    gl!.viewport(0, 0, el.width, el.height)
    draw(last)
  }
  const ro = new ResizeObserver(() => { resize(); restart() })
  ro.observe(el)
  still.addEventListener('change', restart)
  const stir = (e: PointerEvent) => {
    const box = el.getBoundingClientRect(), k = Math.min(box.width, box.height)
    goal.x = (e.clientX - box.left - box.width / 2) / k
    goal.y = (box.top + box.height / 2 - e.clientY) / k
  }
  addEventListener('pointermove', stir)
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    ro.disconnect()
    still.removeEventListener('change', restart)
    removeEventListener('pointermove', stir)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  })
})
</script>

<template>
  <canvas v-show="ok" ref="canvas" class="absolute inset-0 -z-20 size-full" aria-hidden="true" />
</template>
