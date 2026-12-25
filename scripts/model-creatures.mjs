// Bake original articulated models to transparent sprite sheets. Node 22+ and
// FFmpeg with libwebp are the only authoring dependencies. No runtime mesh work.
import { mkdirSync, renameSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { sculpt, species } from './creature-meshes.mjs'

const cell=128, samples=2, edge=cell*samples, phases=8, directions=8
const output=fileURLToPath(new URL('../Art/creatures/',import.meta.url))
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

function illumination(n,color,shine,glow){
  const side=n[2]<0?-1:1, nx=n[0]*side, ny=n[1]*side, nz=n[2]*side
  const incidence=max(0,nx*key[0]+ny*key[1]+nz*key[2])
  const spec=Math.pow(max(0,nx*half[0]+ny*half[1]+nz*half[2]),22)*shine
  const rim=Math.pow(1-nz,3)*(.55+.45*max(0,ny))
  const value=.47+.66*incidence+.16*glow
  return color.map((c,k)=>min(255,c*value+[68,79,70][k]*spec+[34,52,49][k]*rim+[5,8,13][k]*(1-incidence)))
}
function render(meshes,row,scale,centerZ) {
  const yaw=row*Math.PI/4,cs=cos(yaw),sn=sin(yaw)
  const rgba=new Uint8ClampedArray(edge*edge*4),depth=new Float32Array(edge*edge).fill(-Infinity)
  for(const mesh of meshes){
    const verts=mesh.points.map(([x,y,z])=>{
      const [sx,sy,d]=rotate(x,y,z,cs,sn)
      return [edge*.5+sx*scale,edge*.5-(sy-centerZ)*scale,d]
    })
    const lit=mesh.normals.map((n,i)=>illumination(rotate(...n,cs,sn),mesh.colors[i],mesh.shine,mesh.glow))
    for(let fi=0;fi<mesh.faces.length;fi++){
      const indices=mesh.faces[fi],[a,b,c]=indices.map(i=>verts[i])
      const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],area=bx*cy-by*cx
      if(Math.abs(area)<.002) continue
      const x0=max(0,Math.floor(min(a[0],b[0],c[0]))),x1=min(edge-1,Math.ceil(max(a[0],b[0],c[0])))
      const y0=max(0,Math.floor(min(a[1],b[1],c[1]))),y1=min(edge-1,Math.ceil(max(a[1],b[1],c[1])))
      const normal=mesh.faceted&&rotate(...mesh.faceNormals[fi],cs,sn)
      const [ca,cb,cc]=indices.map(i=>normal?illumination(normal,mesh.colors[i],mesh.shine,mesh.glow):lit[i])
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const dx=x+.5-a[0],dy=y+.5-a[1],u=(dx*cy-dy*cx)/area,v=(bx*dy-by*dx)/area,w=1-u-v
        if(min(u,v,w)<-.00001) continue
        const index=y*edge+x,z=w*a[2]+u*b[2]+v*c[2]
        if(z<=depth[index])continue
        depth[index]=z
        const o=index*4
        for(let k=0;k<3;k++)rgba[o+k]=w*ca[k]+u*cb[k]+v*cc[k]
        rgba[o+3]=255
      }
    }
  }
  // Deep contact seams and an ink edge keep appendages distinct at phone size.
  const image=rgba.slice()
  for(let y=1;y<edge-1;y++)for(let x=1;x<edge-1;x++){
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
    let r=0,g=0,b=0,a=0
    for(let dy=0;dy<samples;dy++)for(let dx=0;dx<samples;dx++){
      const q=4*((y*samples+dy)*edge+x*samples+dx),alpha=image[q+3]
      a+=alpha;r+=image[q]*alpha;g+=image[q+1]*alpha;b+=image[q+2]*alpha
    }
    const q=(y*cell+x)*4
    if(a)out.set([r/a,g/a,b/a,Math.round(a/(samples*samples))],q)
  }
  return out
}
const selected=process.argv.slice(2)
for(const id of selected.length?selected:species){
  if(!species.includes(id))throw Error('Unknown creature '+id)
  const poses=Array.from({length:phases},(_,i)=>sculpt(id,Math.PI*2*i/phases).map(surface))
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
  renameSync(staged,output+id+'.webp')
  console.log(id+' · 8 headings × 8 phases')
}
