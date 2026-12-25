type Backends = { AUTO: number, CANVAS: number, WEBGL: number }
let preferCanvas: boolean | undefined

function softwareGraphics() {
  const probe = document.createElement('canvas')
  probe.width = probe.height = 1
  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null
  try {
    const options = { failIfMajorPerformanceCaveat: true }
    gl = (probe.getContext('webgl2', options) ?? probe.getContext('webgl', options)) as WebGL2RenderingContext | WebGLRenderingContext | null
    if (!gl) return true
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const name = gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
    return /swiftshader|llvmpipe|softpipe|software (rasterizer|renderer)|microsoft basic render/i.test(String(name))
  } catch {
    return true
  } finally {
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

export function choosePhaserRenderer(backends: Backends) {
  const forced = new URLSearchParams(location.search).get('graphics')
  if (forced === 'canvas') return backends.CANVAS
  if (forced === 'webgl') return backends.WEBGL
  preferCanvas ??= softwareGraphics()
  return preferCanvas ? backends.CANVAS : backends.AUTO
}
