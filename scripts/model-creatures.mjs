// Bake original articulated models to transparent sprite sheets. Node 22+ and
// FFmpeg with libwebp are the only authoring dependencies. No runtime mesh work.
import { mkdirSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { sculpt, species } from './creature-meshes.mjs'

const inspect=process.argv.includes('--inspect')
const albedo=process.argv.includes('--albedo')||inspect
const materials=process.argv.includes('--materials')
if(albedo && materials)throw Error('Select one texture output per bake')
const canvasBake=!materials && !albedo
const cell=canvasBake ? 128 : 64, samples=2, edge=cell*samples, phases=8, directions=8
const output=fileURLToPath(new URL(canvasBake ? '../Art/creatures/' : '../Art/materials/',import.meta.url))
mkdirSync(output,{recursive:true})
const {sin,cos,min,max}=Math
const unit=(a,b,c)=>{const n=Math.hypot(a,b,c)||1;return [a/n,b/n,c/n]}
const key=unit(-.52,.69,.61), half=unit(key[0],key[1],key[2]+1)
const rotate=(x,y,z,cs,sn)=>[x*cs-y*sn, z*.82-(x*sn+y*cs)*.57236352,(x*sn+y*cs)*.82+z*.57236352]
function surface(mesh){
  const normals=mesh.points.map(()=>[0,0,0]),faceNormals=[]
  for(const f of mesh.faces){
    const [a,b,c]=f.map(i=>mesh.points[i])
    const bx=b[0]-a[0],by=b[1]-a[1],bz=b[2]-a[2],cx=c[0]-a[0],cy=c[1]-a[1],cz=c[2]-a[2]
    const n=[by*cz-bz*cy,bz*cx-bx*cz,bx*cy-by*cx]
    for(const i of f)for(let k=0;k<3;k++)normals[i][k]+=n[k]
    faceNormals.push(unit(...n))
  }
  return {...mesh,normals:normals.map(v=>unit(...v)),faceNormals}
}

// Surface coordinates travel with each rig. The same pigment, fine relief and
// roughness field is sampled in both bakes, including at the wrap of a ring.
const TAU=2*Math.PI, mapSize=256, finishes=new Map()
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const fract=x=>x-Math.floor(x)
function paint(finish,u,v){
  const a=v*TAU
  const wash=.28*sin(19*u+3*a+1.3*sin(7*u-a))+.21*cos(33*u-4*a)+.17*sin(71*u+9*a)
  const grain=sin(153*u+17*a+2*sin(42*u-3*a))*cos(117*u-23*a)
  const stain=.55*wash+.12*grain
  if(finish==='web'){
    const rib=Math.pow(.5+.5*cos(12*a+.8*sin(4*u)),7)
    return [.85+.29*rib+.16*wash,.88+.22*rib+.13*wash,.91+.15*rib,.055*rib+.009*grain,.13-.23*rib]
  }
  if(finish==='opal'){
    const canal=Math.pow(.5+.5*cos(9*a+.74*sin(9*u+2*a)),6)
    const chambers=sin(15*u+a+sin(6*u+2*a))*cos(3*a)
    return [.89+.08*chambers+.17*canal,.95+.12*chambers+.15*canal,1+.04*chambers+.16*canal,.047*canal+.009*wash,-.14+.10*canal+.05*wash]
  }
  if(finish==='shell'){
    const stria=.5+.5*cos(TAU*(8*u+.24*sin(2*a)+.21*sin(19*u-3*a)))
    const rim=Math.pow(stria,4),pit=Math.max(0,(grain-.64)*2)
    return [.92+.22*stain+.16*rim-.25*pit,.94+.15*stain+.14*rim-.27*pit,.92+.1*stain+.1*rim-.24*pit,.043*rim-.032*pit,.06-.22*rim+.2*pit]
  }
  if(finish==='eel'){
    const bars=Math.pow(.5+.5*sin(42*u+2*a+sin(3*a)),5)
    return [.97+.16*wash-.09*bars,.95+.10*wash-.07*bars,.94+.07*wash+.03*bars,.018*bars+.014*wash,-.16+.16*bars]
  }
  // Overlapping rows of cycloid scales. The lip and recess are deliberately
  // wider on the Eater's hide, which reads as thick, weathered denticles.
  const armored=finish==='hide', rows=armored?12:18
  const ring=v*rows+.115*sin(11*u+2*a)
  const row=Math.floor(ring),t=fract(ring)-.5
  const tile=fract(u*(armored?12:18)+.5*(row%2)+.43*(1-4*t*t)+.045*sin(7*a+11*u))
  const lip=Math.pow(tile,5),groove=Math.pow(1-tile,7),mottling=.28*wash+.055*grain
  const dapples=Math.pow(.5+.5*cos(38*u+2.2*sin(2*a)+sin(15*u)),4)*(.65+.35*sin(a))
  const dye=1+mottling+.21*lip-.19*groove-(armored?.23:.32)*dapples
  return [dye+.09*stain,dye+.045*lip,dye-.055*lip,.065*lip-.031*groove+.012*grain,.09+.17*groove-.32*lip+.11*dapples]
}
function swatch(finish){
  if(finish==='plain')return null
  if(finishes.has(finish))return finishes.get(finish)
  const size=mapSize, field=new Float32Array(size*size*6),heights=new Float32Array(size*size)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x, [r,g,b,height,rough]=paint(finish,(x+.5)/size,(y+.5)/size)
    field.set([r,g,b,0,0,rough],i*6)
    heights[i]=height
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x
    field[i*6+3]=clamp((heights[y*size+min(x+1,size-1)]-heights[y*size+max(0,x-1)])*2.4,-.2,.2)
    field[i*6+4]=clamp((heights[((y+1)%size)*size+x]-heights[((y+size-1)%size)*size+x])*2.4,-.2,.2)
  }
  finishes.set(finish,field)
  return field
}

function render(meshes,row,scale,centerZ) {
  const yaw=row*Math.PI/4,cs=cos(yaw),sn=sin(yaw)
  const rgba=new Uint8ClampedArray(edge*edge*4),depth=new Float32Array(edge*edge).fill(-Infinity)
  // Keep physical coverage independent from emission until after antialiasing.
  const emission=albedo ? new Float32Array(edge*edge) : null
  // Opaque anatomy establishes the depth buffer beneath the translucent fins.
  for(const mesh of meshes){
    const verts=mesh.points.map(([x,y,z])=>{
      const [sx,sy,d]=rotate(x,y,z,cs,sn)
      return [edge*.5+sx*scale,edge*.5-(sy-centerZ)*scale,d]
    })
    const normals=mesh.normals.map(n=>rotate(...n,cs,sn))
    const field=swatch(mesh.finish)
    const roughBase=clamp(.79-mesh.shine*.64+(mesh.faceted ? .09 : 0),.17,.91)
    for(let fi=0;fi<mesh.faces.length;fi++){
      const indices=mesh.faces[fi],[a,b,c]=indices.map(i=>verts[i])
      const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],area=bx*cy-by*cx
      if(Math.abs(area)<.002) continue
      const x0=max(0,Math.floor(min(a[0],b[0],c[0]))),x1=min(edge-1,Math.ceil(max(a[0],b[0],c[0])))
      const y0=max(0,Math.floor(min(a[1],b[1],c[1]))),y1=min(edge-1,Math.ceil(max(a[1],b[1],c[1])))
      const flat=mesh.faceted&&rotate(...mesh.faceNormals[fi],cs,sn)
      const [na,nb,nc]=indices.map(i=>flat||normals[i])
      const [ca,cb,cc]=indices.map(i=>mesh.colors[i])
      const [ta,tb,tc]=indices.map(i=>mesh.uv[i])
      const across=[ta[1],tb[1],tc[1]]
      if(max(...across)-min(...across)>.5)for(let j=0;j<3;j++)if(across[j]<.5)across[j]++
      // Tangents for the normal relief are projected in the pose's actual view.
      const du1=tb[0]-ta[0],du2=tc[0]-ta[0],dv1=across[1]-across[0],dv2=across[2]-across[0]
      const sign=du1*dv2-du2*dv1<0?-1:1
      const tz=b[2]-a[2],sz=c[2]-a[2]
      const U=unit(sign*(bx*dv2-cx*dv1),sign*(-by*dv2+cy*dv1),sign*(tz*dv2-sz*dv1)*scale)
      const V=unit(sign*(cx*du1-bx*du2),sign*(-cy*du1+by*du2),sign*(sz*du1-tz*du2)*scale)
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const dx=x+.5-a[0],dy=y+.5-a[1],u=(dx*cy-dy*cx)/area,v=(bx*dy-by*dx)/area,w=1-u-v
        if(min(u,v,w)<-.00001) continue
        const index=y*edge+x,z=w*a[2]+u*b[2]+v*c[2]
        if(z<=depth[index])continue
        const o=index*4
        let nx=w*na[0]+u*nb[0]+v*nc[0],ny=w*na[1]+u*nb[1]+v*nc[1],nz=w*na[2]+u*nb[2]+v*nc[2]
        const facing=nz<0?-1:1
        nx*=facing;ny*=facing;nz*=facing
        let cr=w*ca[0]+u*cb[0]+v*cc[0],cg=w*ca[1]+u*cb[1]+v*cc[1],cbv=w*ca[2]+u*cb[2]+v*cc[2],rough=roughBase
        if(field){
          const s=clamp(Math.floor((ta[0]+u*du1+v*du2)*mapSize),0,mapSize-1)
          const t=Math.floor(fract(across[0]+u*dv1+v*dv2)*mapSize)
          const ix=(t*mapSize+s)*6,pu=field[ix+3],pv=field[ix+4]
          cr*=field[ix];cg*=field[ix+1];cbv*=field[ix+2];rough=clamp(rough+field[ix+5],.16,.95)
          nx-=pu*U[0]+pv*V[0];ny-=pu*U[1]+pv*V[1];nz=max(.005,nz-pu*U[2]-pv*V[2])
        }
        const length=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1)
        nx*=length;ny*=length;nz*=length
        let r,g,blue
        if(materials){
          r=(.5+.5*nx)*255;g=(.5+.5*ny)*255;blue=rough*255
        }else if(albedo){
          r=cr;g=cg;blue=cbv
        }else{
          const incidence=max(0,nx*key[0]+ny*key[1]+nz*key[2])
          const spec=Math.pow(max(0,nx*half[0]+ny*half[1]+nz*half[2]),16+45*(1-rough))*(1-rough)**2
          const rim=(1-nz)**3*(.34+.66*max(0,ny))
          const bright=.48+.62*incidence+.36*mesh.glow
          r=cr*bright+89*spec+22*rim+3*(1-incidence)
          g=cg*bright+104*spec+37*rim+7*(1-incidence)
          blue=cbv*bright+97*spec+37*rim+9*(1-incidence)
        }
        const alpha=mesh.opacity ? w*mesh.opacity[indices[0]]+u*mesh.opacity[indices[1]]+v*mesh.opacity[indices[2]] : 1
        const under=(1-alpha)*rgba[o+3]/255,coverage=alpha+under
        rgba[o]=(alpha*r+under*rgba[o])/coverage
        rgba[o+1]=(alpha*g+under*rgba[o+1])/coverage
        rgba[o+2]=(alpha*blue+under*rgba[o+2])/coverage
        if(emission)emission[index]=(alpha*mesh.glow+under*emission[index])/coverage
        rgba[o+3]=255*coverage
        depth[index]=z
      }
    }
  }
  // Deep contact seams and an ink edge keep appendages distinct at phone size.
  const image=rgba.slice()
  for(let y=1;canvasBake && y<edge-1;y++)for(let x=1;x<edge-1;x++){
    const i=y*edge+x,o=i*4,z=depth[i]
    const nearest=max(depth[i-1],depth[i+1],depth[i-edge],depth[i+edge])
    if(!Number.isFinite(z)){
      if(Number.isFinite(nearest))image.set([33,42,44,225],o)
    }else if(nearest-z>.075){
      for(let k=0;k<3;k++)image[o+k]*=.72
    }
  }
  const out=Buffer.alloc(cell*cell*4)
  for(let y=0;y<cell;y++)for(let x=0;x<cell;x++){
    let r=0,g=0,b=0,a=0,emitted=0
    for(let dy=0;dy<samples;dy++)for(let dx=0;dx<samples;dx++){
      const q=4*((y*samples+dy)*edge+x*samples+dx),alpha=image[q+3]
      a+=alpha;r+=image[q]*alpha;g+=image[q+1]*alpha;b+=image[q+2]*alpha
      if(emission)emitted+=emission[q/4]*alpha
    }
    const q=(y*cell+x)*4
    if(a){
      const packedAlpha=albedo ? 255*(.25+.75*emitted/a) : a/(samples*samples)
      out.set([r/a,g/a,b/a,Math.round(packedAlpha)],q)
    }
  }
  return out
}
// Run --inspect after baking both 64px maps. A flat swatch catches accidental
// diffuse/specular light baked into pigment, including at the antialiased edge.
function inspectUnlitSwatch(){
  const pigment=[121,83,47]
  const triangle={points:[[-.6,0,-.5],[.6,0,-.5],[0,0,.5]],faces:[[0,1,2]],uv:[[0,0],[1,0],[.5,.4]],
    colors:[pigment,pigment,pigment],faceted:false,shine:1,glow:.4,finish:'plain'}
  for(const row of [0,1,4,7]){
    const sprite=render([surface(triangle)],row,edge*.6,0)
    let covered=0
    for(let i=0;i<sprite.length;i+=4){
      if(!sprite[i+3])continue
      assert.deepEqual([...sprite.subarray(i,i+4)],[...pigment,140],'unlit pigment and authored emission')
      covered++
    }
    assert.ok(covered>100,'unlit diagnostic swatch rasterized')
  }
}
function decodeAtlas(path){
  const result=spawnSync('ffmpeg',['-loglevel','error','-i',path,'-frames:v','1','-pix_fmt','rgba','-f','rawvideo','pipe:1'],
    {maxBuffer:cell*cell*phases*directions*4+65536})
  assert.equal(result.status,0,result.stderr?.toString()||String(result.error))
  assert.equal(result.stdout.length,cell*cell*phases*directions*4,path+' dimensions')
  return result.stdout
}
function inspectAtlases(id){
  const pigment=decodeAtlas(output+id+'-albedo.webp'),normal=decodeAtlas(output+id+'-material.webp')
  const size=cell*phases
  let brightest=0,dimmest=255,emissive=0,covered=0
  for(let frame=0;frame<phases*directions;frame++){
    const x0=(frame%phases)*cell,y0=Math.floor(frame/phases)*cell
    let solid=0
    for(let y=y0;y<y0+cell;y++)for(let x=x0;x<x0+cell;x++){
      const q=4*(y*size+x),alpha=pigment[q+3]
      assert.equal(alpha>0,normal[q+3]>0,id+' silhouette at '+x+','+y)
      if(alpha===0)continue
      assert.ok(alpha>=64,id+' alpha encoding')
      brightest=max(brightest,alpha);dimmest=min(dimmest,alpha)
      if(alpha>65)emissive++
      solid++
    }
    assert.ok(solid>25&&solid<cell*cell*.85,id+' frame '+frame+' coverage')
    covered+=solid
  }
  assert.ok(brightest>70 && dimmest<brightest,id+' has visible emission contrast')
  console.log(id+' · 64 aligned poses · emission codes '+dimmest+'–'+brightest+' · '+(100*emissive/covered).toFixed(1)+'% emissive texels')
}
const selected=process.argv.slice(2).filter(arg=>!['--materials','--albedo','--inspect'].includes(arg))
if(inspect)inspectUnlitSwatch()
for(const id of selected.length?selected:species){
  if(!species.includes(id))throw Error('Unknown creature '+id)
  if(inspect){inspectAtlases(id);continue}
  const poses=Array.from({length:phases},(_,i)=>sculpt(id,Math.PI*2*i/phases).map(surface).sort((a,b)=>Number(!!a.opacity)-Number(!!b.opacity)))
  let maxX=0,low=Infinity,high=-Infinity
  for(let row=0;row<directions;row++){
    const cs=cos(row*Math.PI/4),sn=sin(row*Math.PI/4)
    for(const pose of poses)for(const mesh of pose)for(const point of mesh.points){
      const [x,y]=rotate(...point,cs,sn)
      maxX=max(maxX,Math.abs(x));low=min(low,y);high=max(high,y)
    }
  }
  const scale=edge*.466/max(maxX,(high-low)/2),centerZ=(high+low)/2
  const size=cell*phases,sheet=Buffer.alloc(size*cell*directions*4)
  for(let row=0;row<directions;row++)for(let col=0;col<phases;col++){
    const sprite=render(poses[col],row,scale,centerZ)
    for(let y=0;y<cell;y++)sprite.copy(sheet,4*((row*cell+y)*size+col*cell),y*cell*4,(y+1)*cell*4)
  }
  const staged=output+'.'+id+'.'+process.pid+'.webp'
  const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba',
    '-s',size+'x'+cell*directions,'-i','pipe:0','-frames:v','1','-c:v','libwebp','-lossless','1',
    '-compression_level','5',staged],{input:sheet})
  if(result.status!==0)throw Error(result.stderr?.toString()||String(result.error))
  const suffix=materials?'-material':albedo?'-albedo':''
  renameSync(staged,output+id+suffix+'.webp')
  console.log(id+' · 8 headings × 8 phases')
}
