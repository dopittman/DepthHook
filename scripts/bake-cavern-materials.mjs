// Bake the local submerged radiance probe and packed surface maps. Radiance is
// linear, relative to a unit white reflector; RGBE preserves luminous apertures.
import {mkdirSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const folder='Art/materials/'
mkdirSync(folder,{recursive:true})
function ffmpeg(args,input,maxBuffer=16*1024*1024){
  const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{input,maxBuffer})
  if(result.status!==0) throw Error(result.stderr?.toString()||String(result.error))
  return result.stdout
}
function pixels(path,width,height) {
  return ffmpeg(['-i',path,'-vf','scale='+width+':'+height,'-f','rawvideo','-pix_fmt','rgba','pipe:1'])
}
function map(name,width,height,bytes) {
  ffmpeg(['-f','rawvideo','-pix_fmt','rgba','-s',width+'x'+height,'-i','pipe:0','-frames:v','1','-c:v','libwebp','-lossless','1',folder+name+'.webp'],bytes)
}
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n))
function normal(buffer,i,x,y,z,rough,coverage){
  const len=Math.hypot(x,y,z)
  buffer[i]=Math.round(255*(.5+.5*x/len));buffer[i+1]=Math.round(255*(.5+.5*y/len))
  buffer[i+2]=Math.round(255*rough);buffer[i+3]=coverage
}
function generateProbe(){
  const sources=[
    {direction:[-.28,.83,.48],size:.032,color:[7,23,27]},
    {direction:[-.29,.85,.48],size:.005,color:[31,51,48]},
    {direction:[.76,-.22,.56],size:.009,color:[15.5,5.4,.9]},
    {direction:[-.85,-.28,-.37],size:.024,color:[.62,4.4,3.1]},
  ]
  for(const s of sources){ const len=Math.hypot(...s.direction); s.direction=s.direction.map(x=>x/len) }
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  function radiance(dir) {
    const upper=Math.max(0,dir[1]),color=[.042+.11*upper,.064+.37*upper,.073+.40*upper]
    for(const source of sources){
      const beam=Math.exp((dot(dir,source.direction)-1)/source.size)
      for(let k=0;k<3;k++)color[k]+=source.color[k]*beam
    }
    return color
  }
  const N=192
  function radicalInverse(index){
    let x=0,c=.5
    while(index){x+=(index%2)*c;c*=.5;index>>>=1}
    return x
  }
  function integrate(n,roughness,diffuse){
    if(roughness===0 && !diffuse)return radiance(n)
    const len=Math.max(1e-8,Math.hypot(n[0],n[2])),u=[-n[2]/len,0,n[0]/len]
    const v=[n[1]*u[2],n[2]*u[0]-n[0]*u[2],-n[1]*u[0]]
    const sum=[0,0,0], a=roughness**4
    let weights=0
    for(let i=0;i<N;i++){
      const s=(i+.5)/N,longitude=2*Math.PI*radicalInverse(i)
      const cosine=diffuse ? Math.sqrt(1-s) : Math.sqrt((1-s)/(1+(a-1)*s))
      const sine=Math.sqrt(1-cosine*cosine)
      const x=sine*Math.cos(longitude),y=sine*Math.sin(longitude)
      let l=n.map((d,k)=>u[k]*x+v[k]*y+d*cosine)
      if(!diffuse)l=l.map((d,k)=>2*cosine*d-n[k])
      const w=diffuse?1:Math.max(0,dot(n,l))
      if(w>0){const c=radiance(l);for(let k=0;k<3;k++)sum[k]+=c[k]*w; weights+=w}
    }
    return sum.map(c=>c*(diffuse ? Math.PI : 1)/weights)
  }
  function level(width,height,roughness,diffuse=false){
    const out=Buffer.alloc(width*height*4)
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const phi=2*Math.PI*((x+.5)/width-.5),theta=Math.PI*(y+.5)/height
      const n=[Math.sin(theta)*Math.cos(phi),Math.cos(theta),Math.sin(theta)*Math.sin(phi)]
      const color=integrate(n,roughness,diffuse)
      const e=Math.ceil(Math.log2(Math.max(...color))),i=(y*width+x)*4
      for(let k=0;k<3;k++)out[i+k]=Math.min(255,Math.round(color[k]*2**(-e)*256))
      out[i+3]=e+128
    }
    return out
  }
  const specular=Array.from({length:9},(_,i)=>level(256>>i,Math.max(1,128>>i),i/8))
  writeFileSync(folder+'cavern-env.rgbe',Buffer.concat(specular))
  writeFileSync(folder+'cavern-diffuse.rgbe',level(32,16,1,true))
}
function generateStone(){
  const side=768,source=pixels(folder+'shale-albedo.webp',side,side),out=Buffer.alloc(source.length)
  const h=(x,y)=>{
    const i=((y+side)%side*side+(x+side)%side)*4
    return Math.log1p((.24*source[i]+.62*source[i+1]+.14*source[i+2])/40)
  }
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const i=(y*side+x)*4
    const derivative=(dx,dy)=>(h(x+dx,y+dy)-h(x-dx,y-dy))*.9+
      (h(x+3*dx,y+3*dy)-h(x-3*dx,y-3*dy))*.7+(h(x+8*dx,y+8*dy)-h(x-8*dx,y-8*dy))*.35
    const wetness=clamp(h(x,y)*.65,0,1)
    normal(out,i,-derivative(1,0),derivative(0,1),1,.87-.53*wetness,255)
  }
  map('shale-material',side,side,out)
}
// Silhouette bevel captures the outside curvature; broad and fine relief
// follow the artwork so panel seams, rivets and the wet patina catch light.
function generateProp(name,path,w,h,baseRoughness){
  const source=pixels(path,w,h),out=Buffer.alloc(source.length)
  const depth=new Float32Array(w*h),luma=new Float32Array(w*h)
  for(let i=0;i<depth.length;i++){
    depth[i]=source[4*i+3]>30 ? 32 : 0
    luma[i]=(.22*source[i*4]+.68*source[i*4+1]+.1*source[i*4+2])/255
  }
  for(const direction of [1,-1]) for(let row=1;row<h-1;row++)for(let col=1;col<w-1;col++){
    const x=direction===1?col:w-1-col,y=direction===1?row:h-1-row,i=y*w+x
    depth[i]=Math.min(depth[i],depth[i-direction]+1,depth[i-direction*w]+1,
      depth[i-direction*w-direction]+Math.SQRT2,depth[i-direction*w+direction]+Math.SQRT2)
  }
  const level=(x,y)=>{
    const i=clamp(y,0,h-1)*w+clamp(x,0,w-1)
    return Math.sqrt(depth[i]+.5)*1.8+2.6*luma[i]
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,coverage=source[4*i+3]
    if(!coverage)continue
    const slope=(dx,dy)=>(level(x-dx,y-dy)-level(x+dx,y+dy))*.76+
      (level(x-3*dx,y-3*dy)-level(x+3*dx,y+3*dy))*.24
    const roughness=clamp(baseRoughness-.37*luma[i],.15,.85)
    normal(out,i*4,slope(1,0),-slope(0,1),2.5,roughness,coverage)
  }
  map(name+'-material',w,h,out)
}
function generateLink(){
  const w=64,h=96,b=Buffer.alloc(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const X=(x+.5-w/2)/w,Y=(y+.5-h/2)/w
    const bodyY=clamp(Y,-.28,.28),dx=X,dy=Y-bodyY,d=Math.hypot(dx,dy)
    const across=(d-.305)/.12,coverage=clamp((1-Math.abs(across))*12,0,1)
    const z=Math.sqrt(Math.max(0,1-across*across))
    normal(b,(y*w+x)*4,across*dx/Math.max(.001,d),-across*dy/Math.max(.001,d),Math.max(.001,z),.26+.23*Math.abs(across),Math.round(coverage*255))
  }
  map('link-material',w,h,b)
}
generateProp('hook','brass-hook.webp',128,160,.51)
for(const [name,w,h,roughness] of [
  ['bell',175,200,.53],['landing',240,67,.69],['reliquary',240,143,.5],['winch',240,87,.62],
  ['mussels',300,86,.60],['anchor',300,78,.58],['hydroids',300,94,.81]
]) generateProp('prop-'+name,'Art/lighting/prop-'+name+'.webp',w,h,roughness)
generateProbe()
generateLink()
generateStone()
