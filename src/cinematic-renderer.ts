import { cavernRelief } from './cavern-surface.js'
import { steelLinks, type Link } from './chain-art.js'
import type { Point } from './domain.js'
import { createCinematicFallback } from './cinematic-fallback.js'
import { screenVertex, terrainFragment, objectVertex, objectFragment, chainVertex, chainFragment,
  lightingFragment, temporalFragment, bloomFragment, outputFragment } from './cinematic-shaders.js'

export interface CinematicActor extends Point {
  id:string
  radius:number
  tint?:number
  material?:string
  frame?:number
  width?:number
  height?:number
  pivotX?:number
  pivotY?:number
  rotation?:number
}
export interface CinematicFrame {
  tick:number
  reducedMotion:boolean
  origin:Point
  view:{width:number,height:number}
  light:Point
  opening?:Point
  region?:'verge'|'hollow'|'ossuary'|'veil'|'shaft'
  actors?:readonly CinematicActor[]
  chain?:readonly Point[]
  terrain?:{rows:readonly string[],tileSize:number}
}
export interface CinematicRenderer {render(frame:CinematicFrame):void, dispose():void}
type GL = WebGL2RenderingContext
type Texture = WebGLTexture
interface Target {buffer:WebGLFramebuffer, textures:Texture[],width:number,height:number}
const waterColors = {
  verge:[.045,.29,.33], hollow:[.15,.19,.34], ossuary:[.20,.22,.27], veil:[.065,.26,.39], shaft:[.051,.26,.30],
}
const keyColors = {
  verge:[1.,.91,.70], hollow:[.86,.81,1.], ossuary:[1.,.85,.67], veil:[.77,.90,1.], shaft:[.96,.91,.75],
}
const linkCorners=[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]
const modelIds=new Set(['wisp','ember-wisp','gutfin','shardback','chain-eater','white-eel',
  'bell-jellies','brood','mawspawn','salt-witness','ossuary-saint','hollow-leviathan'])
// Centered Halton (2,3) in output-pixel units.
const offsets=[[0,-1/6],[-.25,1/6],[.25,-7/18],[-.375,-1/18],[.125,5/18],[-.125,-5/18],[.375,1/18],[-.4375,7/18]]
const noEffects:CinematicRenderer={render(){},dispose(){}}

function buildProgram(gl:GL, vertex:string,fragment:string) {
  const shaders=[vertex,fragment].map((s,i)=>{
    const shader=gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!
    gl.shaderSource(shader,s);gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
      const message=gl.getShaderInfoLog(shader);gl.deleteShader(shader)
      throw new Error('Cinematic shader compilation: '+message)
    }
    return shader
  })
  const program=gl.createProgram()!
  for(const s of shaders)gl.attachShader(program,s)
  gl.linkProgram(program)
  for(const s of shaders)gl.deleteShader(s)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    const message=gl.getProgramInfoLog(program);gl.deleteProgram(program)
    throw new Error('Cinematic program link: '+message)
  }
  const locations = new Map<string,WebGLUniformLocation>()
  const count=gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS)
  for(let i=0;i<count;i++){
    const info=gl.getActiveUniform(program,i)!
    const loc=gl.getUniformLocation(program,info.name)
    if(loc)locations.set(info.name,loc)
  }
  return {
    program,use:()=>gl.useProgram(program),
    f:(k:string,v:number)=>gl.uniform1f(locations.get(k)??null,v),
    v2:(k:string,x:number,y:number)=>gl.uniform2f(locations.get(k)??null,x,y),
    v3:(k:string,v:number[])=>gl.uniform3f(locations.get(k)??null,v[0],v[1],v[2]),
    tex:(k:string,unit:number,t:Texture)=>{
      gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t)
      gl.uniform1i(locations.get(k)??null,unit)
    }
  }
}

const softwareRenderer=/swiftshader|llvmpipe|softpipe|microsoft basic render|software/i
function deviceName(gl:GL){
  const info=gl.getExtension('WEBGL_debug_renderer_info')
  return String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER))
}

// Use the source's containing block, including when its parent is static.
export function alignCinematicOverlay(source:HTMLCanvasElement,shell:HTMLElement){
  function sync(){
    shell.style.left=source.offsetLeft+'px';shell.style.top=source.offsetTop+'px'
    shell.style.width=source.offsetWidth+'px';shell.style.height=source.offsetHeight+'px'
  }
  sync()
  const observer=new ResizeObserver(sync)
  observer.observe(source)
  if(source.parentElement)observer.observe(source.parentElement)
  return ()=>observer.disconnect()
}

function makeOverlay(source:HTMLCanvasElement) {
  const shell=document.createElement('div')
  shell.setAttribute('aria-hidden','true')
  shell.dataset.cinematic='gpu'
  shell.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0'
  const canvas=document.createElement('canvas')
  canvas.style.cssText='display:block;width:100%;height:100%;pointer-events:none'
  // Keep renderer-owned DOM out of input hit testing and Phaser's canvas queries.
  shell.attachShadow({mode:'closed'}).appendChild(canvas)
  source.after(shell)
  return {shell,canvas,disconnect:alignCinematicOverlay(source,shell)}
}

function makePipeline(gl:GL, source:HTMLCanvasElement, canvas:HTMLCanvasElement) {
  const shaders = {terrain:buildProgram(gl,screenVertex,terrainFragment), actor:buildProgram(gl,objectVertex,objectFragment),
    chain:buildProgram(gl,chainVertex,chainFragment), light:buildProgram(gl,screenVertex,lightingFragment),
    temporal:buildProgram(gl,screenVertex,temporalFragment),bloom:buildProgram(gl,screenVertex,bloomFragment),
    output:buildProgram(gl,screenVertex,outputFragment)}
  const textures=new Set<Texture>()
  const makeTexture=(filter:number=gl.LINEAR)=>{
    const t=gl.createTexture()!;textures.add(t);gl.bindTexture(gl.TEXTURE_2D,t)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    return t
  }
  function pixel(r:number,g:number,b:number,a:number) {
    const t=makeTexture()
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([r,g,b,a]))
    return t
  }
  const scene=makeTexture(), tiles=pixel(0,0,0,255),flat=pixel(128,128,180,255)
  const environment=pixel(80,97,105,255), diffuse=pixel(172,181,185,255)
  const abort=new AbortController()
  let envLod=0,coreReady=0,loadedMaterials=0,disposed=false
  const maps=new Map<string,Texture|null>()
  function ready() {
    coreReady++
    if(coreReady===3)source.dataset.lightingReady='true'
  }
  let pendingMaterials=0
  function trackLoad(delta:number){source.dataset.lightingPending=String(pendingMaterials+=delta)}
  function loadMap(name:string) {
    if(maps.has(name))return maps.get(name)
    maps.set(name,null);trackLoad(1)
    const img=new Image()
    img.onload=()=>{
      if(disposed)return
      trackLoad(-1)
      const t=makeTexture()
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,img)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
      if(name==='shale'){
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT)
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT)
        ready()
      }
      maps.set(name,t)
      source.dataset.lightingMaterials=String(++loadedMaterials)
    }
    img.onerror=()=>{if(!disposed){trackLoad(-1);source.dataset.lightingAssetError=name}}
    img.src='./'+name+(name.endsWith('-albedo')?'.webp':'-material.webp')
    return null
  }
  async function loadProbe(name:string,t:Texture,width:number,height:number,levels:number) {
    const response=await fetch('./'+name+'.rgbe',{signal:abort.signal})
    if(!response.ok)throw new Error(name+' '+response.status)
    const raw=new Uint8Array(await response.arrayBuffer())
    if(disposed)return
    let at=0
    gl.bindTexture(gl.TEXTURE_2D,t)
    for(let level=0;level<levels;level++){
      const count=width*height*4,out=new Float32Array(count)
      if(at+count>raw.length)throw new Error('Incomplete '+name+' mip '+level)
      for(let i=0;i<count;i+=4){
        const exponent=raw[at+i+3],factor=exponent ? Math.pow(2,exponent-136) : 0
        out[i]=raw[at+i]*factor;out[i+1]=raw[at+i+1]*factor;out[i+2]=raw[at+i+2]*factor;out[i+3]=1
      }
      gl.texImage2D(gl.TEXTURE_2D,level,gl.RGBA16F,width,height,0,gl.RGBA,gl.FLOAT,out)
      at+=count;width=Math.max(1,width>>1);height=Math.max(1,height>>1)
    }
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,levels-1)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,levels>1?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT)
    if(levels>1)envLod=levels-1
    ready()
  }
  const reportAsset=(e:unknown)=>{if(!disposed)source.dataset.lightingAssetError=String(e)}
  void loadProbe('cavern-env',environment,256,128,9).catch(reportAsset)
  void loadProbe('cavern-diffuse',diffuse,32,16,1).catch(reportAsset)
  loadMap('shale');loadMap('hook');loadMap('link')
  const vao=gl.createVertexArray(), chainVao=gl.createVertexArray(), chainBuffer=gl.createBuffer()
  gl.bindVertexArray(chainVao);gl.bindBuffer(gl.ARRAY_BUFFER,chainBuffer)
  for(let i=0;i<4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,2,gl.FLOAT,false,32,i*8)}
  gl.bindVertexArray(vao)
  let targets:Target[]=[]
  const holdsFloat=Boolean(gl.getExtension('EXT_color_buffer_float'))
  source.dataset.lightingPrecision=holdsFloat?'rgba16f':'rgba8-packed-hdr'
  function target(w:number,h:number,count:number,hdr=false):Target{
    const buffer=gl.createFramebuffer()!;gl.bindFramebuffer(gl.FRAMEBUFFER,buffer)
    const bound=Array.from({length:count},(_,i)=>{
      const t=makeTexture()
      gl.texImage2D(gl.TEXTURE_2D,0,hdr&&holdsFloat ? gl.RGBA16F : gl.RGBA8,w,h,0,gl.RGBA,
        hdr&&holdsFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,null)
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0)
      return t
    })
    gl.drawBuffers(bound.map((_,i)=>gl.COLOR_ATTACHMENT0+i))
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Cinematic framebuffer unsupported')
    const result={buffer,textures:bound,width:w,height:h};targets.push(result);return result
  }
  function releaseTargets(){for(const t of targets){
    gl.deleteFramebuffer(t.buffer)
    for(const texture of t.textures){gl.deleteTexture(texture);textures.delete(texture)}
  }targets=[]}
  let fields:Target,light:Target,history:Target[],blur:Target[]
  function resize(w:number,h:number){
    releaseTargets();canvas.width=w;canvas.height=h
    source.dataset.lightingResolution=w+'x'+h
    fields=target(w,h,3);light=target(w,h,1,true)
    history=[target(w,h,1,true),target(w,h,1,true)]
    blur=[target(Math.max(1,w>>2),Math.max(1,h>>2),1),target(Math.max(1,w>>2),Math.max(1,h>>2),1)]
  }
  function bind(t?:Target){gl.bindFramebuffer(gl.FRAMEBUFFER,t?.buffer??null);gl.viewport(0,0,t?.width??canvas.width,t?.height??canvas.height)}
  const fullscreen=()=>gl.drawArrays(gl.TRIANGLES,0,3)
  let lastFrame:CinematicFrame|undefined,actorsBefore=new Map<string,CinematicActor>(),serial=0,index=0
  let tileKey:readonly string[]|undefined
  let sourceWidth=0,sourceHeight=0,lastPresentation=0
  let chainData=new Float32Array(96*48), lastLinks:Link[]=[]
  const software=softwareRenderer.test(deviceName(gl))
  return {
    render(f:CinematicFrame) {
      if(!source.width || !source.height || !f.view.width || !f.view.height || gl.isContextLost())return
      // Limit HDR bandwidth rather than the resolution of the playable source.
      const scale=Math.min(1,Math.sqrt((software?145000:880000)/(source.width*source.height)))
      const w=Math.max(1,Math.round(source.width*scale)),h=Math.max(1,Math.round(source.height*scale))
      const resized=!fields || canvas.width!==w || canvas.height!==h
      if(resized)resize(w,h)
      const last=lastFrame??f
      const now=performance.now(),elapsed=now-lastPresentation
      lastPresentation=now
      const reset=elapsed>180 || resized || !lastFrame || last.region!==f.region || last.reducedMotion!==f.reducedMotion ||
        last.tick>f.tick || f.tick-last.tick>5 || Math.abs(last.origin.x-f.origin.x)>f.view.width*.2 ||
        Math.abs(last.origin.y-f.origin.y)>f.view.height*.2 || Math.abs(last.view.width-f.view.width)>1
      if(reset)serial=0
      else serial++
      const sample=f.reducedMotion ? [0,0] : offsets[serial%offsets.length]
      if(f.terrain?.rows!==tileKey && f.terrain){
        const {rows,tileSize}=f.terrain,field=cavernRelief(rows,tileSize)
        gl.bindTexture(gl.TEXTURE_2D,tiles);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,field.width,field.height,0,gl.RED,gl.UNSIGNED_BYTE,field.bytes)
        tileKey=rows
      }
      gl.bindTexture(gl.TEXTURE_2D,scene);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true)
      if(source.width!==sourceWidth || source.height!==sourceHeight){
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)
        sourceWidth=source.width;sourceHeight=source.height
      }else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,source)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
      const group=f.region??'verge'
      function common(p:ReturnType<typeof buildProgram>){
        p.use();p.v2('size',w,h);p.v2('origin',f.origin.x,f.origin.y);p.v2('view',f.view.width,f.view.height)
        p.v2('lastOrigin',last.origin.x,last.origin.y);p.v2('lastView',last.view.width,last.view.height)
        p.v2('jitter',sample[0],sample[1])
      }
      gl.bindVertexArray(vao);bind(fields)
      const terrain=shaders.terrain;common(terrain);terrain.tex('sceneColor',0,scene);terrain.tex('tiles',1,tiles)
      terrain.tex('relief',2,maps.get('shale')??flat);terrain.f('useRelief',maps.get('shale')?1:0)
      terrain.v2('worldExtent',f.terrain?f.terrain.rows[0].length*f.terrain.tileSize:1,f.terrain?f.terrain.rows.length*f.terrain.tileSize:1);terrain.f('scrollFactor',f.reducedMotion||!f.terrain?1:.94);terrain.f('useTiles',f.terrain?1:0);fullscreen()
      const obj=shaders.actor
      common(obj)
      const nowActors=new Map<string,CinematicActor>()
      function drawActor(a:CinematicActor){
        const model=a.material??a.id,old=actorsBefore.get(a.id)??a
        nowActors.set(a.id,{...a})
        const extentX=a.width??a.radius*2,extentY=a.height??extentX
        if(a.x<f.origin.x-extentX || a.x>f.origin.x+f.view.width+extentX || a.y<f.origin.y-extentY || a.y>f.origin.y+f.view.height+extentY)return
        const atlas=modelIds.has(model),prop=model.startsWith('prop-'),mapped=atlas || model==='hook' || prop
        const map=mapped?loadMap(model):undefined
        if(mapped && !map)return
        const pigment=atlas?loadMap(model+'-albedo'):undefined,tint=a.tint??0xffffff
        obj.tex('pigmentMap',4,pigment??flat)
        obj.f('featherFoot',['prop-mussels','prop-hydroids','prop-anchor'].includes(model)?1:0)
        obj.f('pigmentMode',pigment?(model.endsWith('wisp')?2:1):0)
        obj.v3('tint',[((tint>>16)&255)/255,((tint>>8)&255)/255,(tint&255)/255])
        obj.tex('normalMap',3,map??flat)
        obj.v2('center',a.x,a.y);obj.v2('previousCenter',old.x,old.y)
        obj.v2('extent',extentX,extentY);obj.v2('pivot',a.pivotX??.5,a.pivotY??.5)
        obj.f('rotation',a.rotation??0);obj.f('previousRotation',old.rotation??0)
        const frame=Math.max(0,Math.min(63,a.frame??0))
        obj.v2('atlasTile',atlas?frame%8:0,atlas?Math.floor(frame/8):0)
        obj.f('atlasSide',atlas?8:1);obj.f('hasMap',map?1:0)
        obj.f('metalness',model==='hook'?.84:model==='prop-bell'||model==='metal'||model==='bell'?.76:model==='prop-anchor'?.68:model==='prop-winch'?.64:model==='prop-landing'?.35:model==='prop-reliquary'?.51:model==='ossuary-saint'?.17:.025)
        obj.f('roughness',model==='metal'?.35:.57);obj.f('depth',model==='hook'?.87:prop?.65:.72)
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
      }
      const actors=f.actors??[]
      const surface=(actor:CinematicActor)=>actor.material??actor.id
      for(const actor of actors)if(surface(actor).startsWith('prop-'))drawActor(actor)
      for(const actor of actors)if(!surface(actor).startsWith('prop-') && surface(actor)!=='hook')drawActor(actor)
      const rings=f.chain?steelLinks(f.chain):[]
      const linkMap=maps.get('link')
      if(rings.length && linkMap){
        if(chainData.length<rings.length*48)chainData=new Float32Array(rings.length*48)
        let at=0
        for(let i=0;i<rings.length;i++){
          const ring=rings[i],old=reset ? ring : lastLinks[i]??ring
          const wide=i%2 ? 5.2 : 3.1, tall=8.6
          // Arc length is measured from the shackle, so the material identity
          // and previous pose of each ring survive winch payout and take-up.
          for(const [u,v] of linkCorners){
            const sx=(u-.5)*wide,sy=(v-.5)*tall
            chainData[at++]=ring.x+ring.dy*sx+ring.dx*sy;chainData[at++]=ring.y-ring.dx*sx+ring.dy*sy
            chainData[at++]=old.x+old.dy*sx+old.dx*sy;chainData[at++]=old.y-old.dx*sx+old.dy*sy
            chainData[at++]=u;chainData[at++]=v;chainData[at++]=ring.dy;chainData[at++]=ring.dx
          }
        }
        common(shaders.chain);shaders.chain.tex('normalMap',3,linkMap)
        gl.bindVertexArray(chainVao);gl.bindBuffer(gl.ARRAY_BUFFER,chainBuffer)
        gl.bufferData(gl.ARRAY_BUFFER,chainData.subarray(0,at),gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,rings.length*6);gl.bindVertexArray(vao)
      }
      lastLinks=rings
      common(obj)
      for(const actor of actors)if(surface(actor)==='hook')drawActor(actor)
      const lit=shaders.light;common(lit);bind(light)
      lit.tex('pigments',5,fields.textures[2]);lit.tex('sceneColor',0,scene);lit.tex('material',1,fields.textures[0]);lit.tex('movement',2,fields.textures[1]);lit.tex('environment',3,environment);lit.tex('irradiance',4,diffuse)
      lit.f('envLod',envLod);lit.f('environmentScale',1);lit.v3('water',waterColors[group]);lit.v3('keyColor',keyColors[group])
      const opening=f.opening??{x:180,y:30}
      lit.v2('opening',opening.x,opening.y)
      lit.v2('lightWorld',f.light.x,f.light.y);lit.f('clockTime',f.reducedMotion?0:f.tick/30)
      lit.f('regionDepth',group==='veil'?2:group==='verge'?0:1);fullscreen()
      const temp=shaders.temporal;common(temp);bind(history[index])
      temp.tex('lit',0,light.textures[0]);temp.tex('history',1,history[1-index].textures[0]);temp.tex('movement',2,fields.textures[1])
      temp.f('historyWeight',reset||f.reducedMotion?0:Math.pow(.74,Math.max(1,elapsed)*.030));fullscreen()
      const b=shaders.bloom;common(b);bind(blur[0]);b.tex('source',0,history[index].textures[0])
      b.f('extractBright',1);b.v2('direction',3/w,0);fullscreen()
      bind(blur[1]);b.tex('source',0,blur[0].textures[0]);b.f('extractBright',0);b.v2('direction',0,1/blur[1].height);fullscreen()
      const output=shaders.output;common(output);bind()
      output.tex('resolved',0,history[index].textures[0]);output.tex('bloom',1,blur[1].textures[0]);output.tex('movement',2,fields.textures[1])
      output.tex('sourceColor',3,scene);output.f('shaftSignals',group==='shaft'?1:0)
      output.f('shutter',reset||f.reducedMotion?0:Math.min(.8,8.3/Math.max(1,elapsed)));fullscreen()
      lastFrame={...f,origin:{...f.origin},view:{...f.view},chain:undefined};actorsBefore=nowActors;index=1-index
    },
    dispose(){
      disposed=true;abort.abort();releaseTargets()
      for(const t of textures)gl.deleteTexture(t)
      for(const p of Object.values(shaders))gl.deleteProgram(p.program)
      gl.deleteVertexArray(vao);gl.deleteVertexArray(chainVao);gl.deleteBuffer(chainBuffer)
    }
  }
}

export function createCinematicRenderer(source:HTMLCanvasElement):CinematicRenderer {
  const mode=new URLSearchParams(location.search).get('lighting')
  if(mode==='off'){source.dataset.lighting='off';return noEffects}
  function fallback(){
    source.dataset.lighting='canvas-relit'
    return createCinematicFallback(source)
  }
  if(mode==='canvas')return fallback()
  const {shell,canvas,disconnect}=makeOverlay(source)
  let gl:GL|null=null
  try{
    gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,
      failIfMajorPerformanceCaveat:!(mode==='gpu'||mode==='webgl'),powerPreference:'high-performance',preserveDrawingBuffer:false})
    if(!gl){disconnect();shell.remove();return fallback()}
    source.dataset.lightingDevice=deviceName(gl)
    if(mode!=='gpu' && mode!=='webgl' && softwareRenderer.test(source.dataset.lightingDevice)){
      gl.getExtension('WEBGL_lose_context')?.loseContext();disconnect();shell.remove();return fallback()
    }
    const pipeline=makePipeline(gl,source,canvas)
    let recovery:CinematicRenderer|undefined
    const recover=()=>{
      pipeline.dispose();disconnect();shell.remove();recovery=fallback()
    }
    const lost=(event:Event)=>{event.preventDefault();if(!recovery)recover()}
    canvas.addEventListener('webglcontextlost',lost)
    source.dataset.lighting='webgl2-hdr'
    return {
      render(frame){
        if(recovery){recovery.render(frame);return}
        try{pipeline.render(frame)}catch(error){
          source.dataset.lightingError=String(error)
          recover()
          recovery!.render(frame)
        }
      },
      dispose(){canvas.removeEventListener('webglcontextlost',lost);if(recovery)recovery.dispose();else pipeline.dispose()
        disconnect();shell.remove();gl?.getExtension('WEBGL_lose_context')?.loseContext()}
    }
  }catch(error){
    source.dataset.lightingError=String(error);disconnect();shell.remove()
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return fallback()
  }
}
