// Original swim rigs. X points towards the mouth, Y across the fins, Z up.
// A fin membrane, a tapering feeler and an armored scale all retain real depth
// when the animal swims toward the camera.
const TAU = 2*Math.PI
const {sin, cos, max, min} = Math
const mix = (a,b,t) => a+(b-a)*t
const sub = (a,b) => a.map((n,i)=>n-b[i])
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit = v => { const n=Math.hypot(...v)||1; return v.map(x=>x/n) }
const ramp = (a,b,t) => a.map((c,i)=>mix(c,b[i],min(1,max(0,t))))
const rgb = hex => [hex>>16, (hex>>8)&255, hex&255]

class Sculpture {
  constructor(skin){ this.meshes=[]; this.skin=skin }
  grid(rows,sides,vertex,color,faceted=false,shine=.3,glow=0,finish="plain") {
    const points=[], colors=[], faces=[]
    for(let i=0;i<rows;i++) for(let j=0;j<sides;j++){
      const a=TAU*j/sides
      points.push(vertex(i,j,a)); colors.push(typeof color==='function' ? color(i,j,a) : rgb(color))
    }
    for(let i=0;i<rows-1;i++) for(let j=0;j<sides;j++){
      const a=i*sides+j,b=i*sides+(j+1)%sides,c=a+sides,d=b+sides
      faces.push([a,c,b],[b,c,d])
    }
    const uv=points.map((_,i)=>[Math.floor(i/sides)/(rows-1),(i%sides)/sides])
    this.meshes.push({points,colors,faces,uv,faceted,shine,glow,finish})
  }
  // Each section is [x, lateral radius, vertical radius, centre z].
  hull(sections,back,belly,{sides=18,faceted=false,pattern,shine=.38,glow=0,offset=[0,0,0],finish=this.skin}={}) {
    // Interpolate the silhouette AND its pigment, preserving each sculpted landmark.
    const subdivide=faceted ? 1 : 3
    const rings=[]
    for(let i=0;i<sections.length-1;i++){
      const a=sections[max(0,i-1)],b=sections[i],c=sections[i+1],d=sections[min(i+2,sections.length-1)]
      for(let j=0;j<subdivide;j++){
        const t=j/subdivide
        rings.push([mix(b[0],c[0],t),...[1,2,3].map(k=>{
          const [v0,v1,v2,v3]=[a,b,c,d].map(v=>v[k]??0)
          const value=v1+.5*t*((v2-v0)+t*((2*v0-5*v1+4*v2-v3)+t*(3*v1-3*v2+v3-v0)))
          return k===3?value:max(0,value)
        })])
      }
    }
    rings.push(sections.at(-1))
    this.grid(rings.length,sides,(i,j,a)=>{
      const [x,w,h,z=0] = rings[i]
      return [x+offset[0],w*cos(a)+offset[1],z+h*sin(a)+offset[2]]
    },(i,j,a)=>{
      const base=ramp(rgb(belly),rgb(back),min(1,max(0,sin(a)*.75+.64)))
      if(!pattern)return base
      const u=i/subdivide,k=Math.floor(u)
      return ramp(pattern(k,a,base),pattern(min(k+1,sections.length-1),a,base),u-k)
    },faceted,shine,glow,finish)
  }
  orb(center,radii,back,belly=back,shine=.45,glow=0,finish="plain") {
    const sections=Array.from({length:10},(_,i)=>{
      const a=Math.PI*i/9
      return [-radii[0]*cos(a),radii[1]*sin(a),radii[2]*sin(a),0]
    })
    this.hull(sections,back,belly,{offset:center,sides:16,shine,glow,finish})
  }
  // Tubes have a closed cross-section, including the broad root of each tooth.
  tube(path,radii,color,{sides=7,tip=color,faceted=false,shine=.3,glow=0,finish="plain"}={}) {
    const axes=path.map((p,i)=>{
      const tangent=unit(sub(path[min(path.length-1,i+1)],path[max(0,i-1)]))
      const side=unit(cross(tangent,Math.abs(tangent[2])<.85?[0,0,1]:[0,1,0]))
      return [side,cross(tangent,side)]
    })
    this.grid(path.length,sides,(i,j,a)=>path[i].map((p,k)=>p+radii[i]*(cos(a)*axes[i][0][k]+sin(a)*axes[i][1][k])),
      i=>ramp(rgb(color),rgb(tip),i/(path.length-1)),faceted,shine,glow,finish)
  }
  // Fluted membrane with a raised root and opaque sculpted leading edge.
  fin(root,outline,color,edge,thickness=.045) {
    // Radial folds catch different amounts of light along one continuous web.
    // Outer membrane transmits water colour between the opaque supporting rays.
    const rows=6,count=outline.length,points=[],colors=[],faces=[],uv=[],opacity=[]
    for(let i=0;i<rows;i++){
      const t=i/(rows-1)
      for(let j=0;j<count;j++){
        const end=outline[j],rib=j%2===0
        const fold=sin(t*Math.PI)*thickness*(rib?1:-.4)
        points.push(end.map((v,k)=>mix(root[k],v,t)+(k===2?fold:0)))
        colors.push(ramp(rgb(color),rgb(edge),(.12+.47*t)*(rib?.95:.38)))
        uv.push([t,j/count])
        opacity.push(mix(.93,.63+.19*(rib?1:0),t))
        if(i===0)continue
        const a=(i-1)*count+j,b=(i-1)*count+(j+1)%count,c=i*count+j,d=i*count+(j+1)%count
        faces.push([a,c,b],[b,c,d])
      }
    }
    this.meshes.push({points,colors,faces,uv,opacity,faceted:false,shine:.43,glow:0,finish:'web'})
  }
}

function eyes(m,x,y,z,r,color=0xffcc53) {
  for(const side of [-1,1]) {
    m.orb([x,y*side,z],[r*1.4,r*.63,r*1.25],0x202d33)
    m.orb([x+.014,(y+r*.35)*side,z+.004],[r*1.04,r*.49,r*.97],color,color,.64,.28)
    m.orb([x+.034,(y+r*.67)*side,z+.006],[r*.28,r*.2,r*.64],0x231e23)
    m.orb([x+.04,(y+r*.81)*side,z+r*.34],[r*.17,r*.13,r*.16],0xfff4ce,0xfff4ce,.8,.4)
  }
}
function pairedFins(m,x,w,z,span,length,phase,col,edge) {
  for(const side of [-1,1]){
    const y=(n)=>side*(w+n*span)
    const flap=sin(phase)*span*.40
    const root=[x,y(.02),z+.06]
    const wing=[[x+.08,y(0),z+.04],[x-.04,y(.29),z+.02+flap*.3],
      [x-.23*length,y(.61),z-.05+flap*.6],[x-.61*length,y(1.06),z-.10+flap],
      [x-.72*length,y(.78),z-.14+flap*.82],[x-.95*length,y(.76),z-.17+flap*.76],
      [x-.85*length,y(.50),z-.18+flap*.55],[x-length,y(.35),z-.17+flap*.39],
      [x-.22,y(.10),z-.11+flap*.1],[x-.16,y(0),z-.045]]
    m.fin(root,wing,col,edge)
    for(const j of [3,5,7]){
      const end=wing[j],bend=end.map((v,k)=>mix(root[k],v,.48)+(k===2?.037:0))
      m.tube([root,bend,end],[.017,.011,.002],col,{sides:6,tip:edge})
    }
  }
}
function flickTail(m,x,z,size,phase,col,edge){
  const y=.055*sin(phase)
  m.fin([x-.16,y,z],[[x+.09,0,z+.075],[x-.16,y,z+size*.76],[x-.38,y*2,z+size],
    [x-.33,y*1.5,z+size*.35],[x-.26,y,z],[x-.43,y*2,z-size*.75],[x-.29,y,z-size*.79],
    [x-.07,0,z-size*.27],[x+.09,0,z-.06]],col,edge)
}
function barb(m,base,tip,r,color,accent){
  const mid=base.map((n,i)=>mix(n,tip[i],.39))
  m.tube([base,mid,tip],[r,r*.71,0],color,{sides:5,tip:accent,faceted:true})
}
function gill(m,x,y,z,size,side,col) {
  m.tube([[x,y*side,z+size],[x-size*.28,(y+.022)*side,z+size*.2],[x-size*.08,(y+.01)*side,z-size*.70]],
    [.012,.025,.006],col,{sides:5})
}

function gutfin(m,phase){
  m.hull([[-.87,.045,.06],[-.68,.10,.14],[-.45,.20,.28],[-.16,.29,.39],[.17,.34,.43],
    [.45,.29,.37],[.64,.21,.23],[.83,.075,.08],[.85,.01,.02]],0x518781,0xd7be7c,{
    pattern:(i,a,c)=>i%2===0&&sin(a)>.03?ramp(c,rgb(0x2b5858),.38):c})
  // The fork stays open even when viewed along the stroke. Two falcate
  // lobes share a narrow peduncle and bend behind the head independently.
  const tailSweep=.13*sin(phase-.3),peduncle=[-.74,.012,.012]
  for(const sign of [-1,1]){
    const y=tailSweep-sign*.055
    const tip=[sign>0?-1.37:-1.43,y*1.15,sign*(sign>0?.57:.39)]
    const outer=[-1.03,y*.76,sign*(sign>0?.39:.31)],inner=[-1.18,y,sign*.12]
    const notch=[-.942,y*.7,sign*.047]
    m.fin(peduncle,[[peduncle[0]+.035,0,sign*.056],outer,tip,inner,notch],0x739d8d,0xd6b874,.04)
    m.tube([peduncle,outer,tip],[.03,.019,.002],0x71958a,{tip:0xd7c586,sides:7})
    m.tube([peduncle,inner],[.019,.002],0xa39e68,{sides:6})
  }
  // The first two rays rise together on the warning stroke. The troughs
  // between rays keep the serrated comb visible in three-quarter view.
  const roots=[],tips=[]
  for(let i=0;i<7;i++){
    const x=.34-i*.13
    const h=.39-.11*(i/6)**2
    const lift=(.31-.031*i)*(.76+.24*sin(phase))
    roots.push([x,0,h-.05])
    tips.push([x-.11-i*.01,.012*sin(i),h+lift])
  }
  for(let i=0;i<6;i++){
    const a=roots[i],b=roots[i+1],peak=tips[i],next=tips[i+1]
    const notch=[mix(peak[0],next[0],.72),0,mix(peak[2],b[2],.45)]
    m.fin(a,[peak,notch,next,b],0x366569,0xc9ab67,.018)
    m.tube([a,peak.map((v,k)=>mix(a[k],v,.65)),peak],[.023,.012,.003],0x7b967d,{tip:0xdcbd76})
  }
  for(const s of [-1,1]){
    const root=[.36,.25*s,-.04],flap=.12*sin(phase)
    const shoulder=[.27,.47*s,-.085+flap*.36],tip=[-.33,.72*s,-.23+flap]
    const split=[-.135,.52*s,-.16+flap*.75],finger=[-.23,.48*s,-.205+flap*.69]
    m.fin(root,[[.43,.24*s,-.01],shoulder,tip,split,finger,[.14,.27*s,-.17]],0x46746e,0xa6a66d,.038)
    m.tube([root,shoulder,tip],[.027,.018,.003],0x80978c,{tip:0xcbbc77,sides:7})
    m.tube([root,[.14,.40*s,-.12+flap*.38],finger],[.018,.011,.002],0x768b77,{tip:0xb3a971})
  }
  for(const side of [-1,1]){
    for(let i=0;i<3;i++)gill(m,.37-i*.09,.29,-.015,.15,side,0xb3c8a0)
    m.tube([[.78,.095*side,-.01],[.65,.21*side,-.044],[.52,.255*side,-.025]], [.014,.021,.006],0x263b37)
    for(let i=0;i<4;i++)m.orb([.13-i*.17,(.34-i*.043)*side,.075],[.025,.012,.021],0xe2c17e,0xe2c17e,.55,.12)
  }
  for(const s of [-1,1]){
    // A broken lateral line and copper operculum stay legible in silhouette.
    // A luminous copper stripe tapers away from the plate over the gills.
    const flanks=[[.40,.303,.04],[.21,.333,.075],[.0,.31,.053],[-.22,.267,.037],[-.43,.20,.028],[-.65,.10,.022]]
    m.tube(flanks.map(([x,y,z])=>[x,(y+.012)*s,z]),[.015,.024,.015,.019,.012,.003],0xf5d486,{tip:0xc1b87a,sides:5})
    // The iridescent gill cover forms the principal flash on the flank.
    m.hull([[-.12,.002,.025],[-.065,.036,.126],[.016,.050,.15],[.09,.024,.10],[.12,.003,.035]],
      0x8eb6a5,0x987e50,{offset:[.39,.277*s,.018],sides:16,shine:.78,finish:'shell'})
    m.tube([[.49,.225*s,.22],[.38,.296*s,.14],[.32,.337*s,-.04],[.38,.278*s,-.145]],
      [.009,.028,.028,.005],0xe0c382,{tip:0x7e9c85,sides:7})
  }
  eyes(m,.55,.228,.11,.081)
}
function shardback(m,p){
  m.hull([[-.82,.045,.065],[-.65,.26,.15],[-.39,.39,.25],[-.04,.43,.28],[.35,.35,.23],[.65,.24,.18],[.84,.12,.1],[.88,.01,.02]],0x706983,0xb2927e)
  for(let i=0;i<4;i++){
    const x=.36-i*.285
    m.orb([x,0,.17],[.235,.405-.025*Math.abs(i-1),.21],i%2?0x797d94:0x8999a1,0x4a5263,.5,0,"shell")
    for(const s of [-1,1]){
      const h=.46+(i===1?.17:0)
      barb(m,[x,.17*s,.26],[x-.12,(.27+.04*(i%2))*s,h],.16,0x575e73,0xbbbbc5)
      barb(m,[x-.04,.34*s,.08],[x-.245,.46*s,.20],.085,0x515d67,0x9da4ac)
    }
  }
  // Undershell flipper pairs paddle on opposite phases.
  for(const [x,lag] of [[.43,0],[-.48,Math.PI]])pairedFins(m,x,.21,-.085,.31,.34,p+lag,0x76738b,0xc8a792)
  for(const s of [-1,1]){
    // Short seams of pearl beneath the armored skirt mark the vulnerable flesh.
    for(let i=0;i<4;i++){
      const x=.31-i*.268
      m.tube([[x+.05,.367*s,.085],[x,.397*s,.105],[x-.075,.382*s,.07]],
        [.007,.020,.003],0x7dada6,{tip:0xc3c4a4,sides:6,glow:.12})
    }
  }
  m.tube([[-.63,0,0],[-.9,.05*sin(p),-.03],[-1.02,.09*sin(p),.03]],[.12,.065,.015],0x777284)
  eyes(m,.68,.20,.105,.055,0xffc76e)
}
function eater(m,p){
  const gape=.255+.145*sin(p)
  m.hull([[-.91,.08,.10],[-.7,.17,.19],[-.46,.26,.29],[-.22,.34,.35],[.06,.40,.39],
    [.29,.425,.33,.075],[.51,.38,.185,.18],[.72,.25,.115,.20],[.90,.12,.082,.18],[.98,.019,.025,.132]],0x536b6d,0x9f8a70)
  m.hull([[.0,.22,.12,-.16],[.27,.34,.13,-.15-gape*.17],[.54,.28,.102,-.13-gape*.68],[.78,.205,.075,-.085-gape],[.95,.09,.058,-.028-gape*1.1],[1.01,.018,.023,.026-gape*1.1]],0x626b63,0xb09e7c)
  m.orb([.40,0,-.035],[.13,.286,.14],0x3a2b31)
  for(const s of [-1,1]){
    for(let i=0;i<5;i++){
      const x=.38+i*.115,y=(.348-.043*i)*s
      barb(m,[x,y,.024+i*.015],[x-.018,y*.97,-.099+i*.012],.040,0x927e63,0xfce9ba)
      const jawZ=-.125+.016*i-gape*(.38+.16*i)
      barb(m,[x+.05,y*.93,jawZ],[x+.063,y*.93,jawZ+.095],.039,0x82745e,0xe0c8a1)
    }
    // Large cutting tusks frame an open mouth. Their outer enamel is worn
    // palest along the tip, while the base disappears into a recessed gum.
    m.tube([[.78,.197*s,.17],[.803,.193*s,.072],[.795,.185*s,-.049],[.76,.177*s,-.155]],
      [.07,.056,.033,.005],0x9f8c6d,{tip:0xffeac1,sides:9,shine:.58,finish:'shell'})
    for(let i=0;i<4;i++){
      const x=.04-i*.195,f=1-i*.17
      m.tube([[x,.20*f*s,.27*f],[x-.05,.23*f*s,.36*f],[x-.14,.26*f*s,.52*f],
        [x-.24,.29*f*s,.57*f]],[.106*f,.093*f,.038*f,.004],0x303e44,
        {tip:i%2?0xaaa48b:0x84958b,sides:9,finish:'shell',shine:.44})
    }
    gill(m,.14,.395,.02,.18,s,0x432c37)
  }
  flickTail(m,-.87,0,.37,p,0x546a6b,0x90a49c)
  // Raised rays carry the carapace's cool reflection into the caudal lobes.
  const sweep=.055*sin(p)
  for(const side of [-1,1]){
    const root=[-.84,.055*side,.055]
    m.tube([root,[-1.035,sweep+.024*side,.19],[-1.18,2*sweep+.015*side,.31],[-1.25,2*sweep,.37]],
      [.027,.025,.014,.002],0x668985,{sides:7,tip:0xa9b7a3,shine:.72})
    m.tube([[root[0],root[1],-.025],[-1.055,sweep+.018*side,-.115],[-1.25,2*sweep+.005*side,-.25]],
      [.019,.013,.002],0x547370,{sides:7,tip:0x8c9b87,shine:.55})
  }
  pairedFins(m,-.06,.28,-.10,.49,.52,p,0x414f4e,0x8a8671)
  for(const s of [-1,1]){
    // A heavy, chain-scarred upper jaw recalls a worn pair of iron cutters.
    m.tube([[.22,.354*s,.235],[.43,.345*s,.285],[.57,.29*s,.27],[.73,.21*s,.225]],
      [.052,.090,.073,.020],0x687575,{tip:0xaaa286,sides:10,finish:'shell'})
    for(let i=0;i<3;i++)m.tube([[.04-i*.20,.29*s,.268],[.00-i*.20,.353*s,.16],
      [-.04-i*.20,.362*s,.087]],[.011,.030,.005],0x9a7864,{tip:0x5f6460})
    m.orb([.72,.172*s,.24],[.038,.033,.030],0x3a2c32)
  }
  // Interlocking shoulder scutes break the lamps into short wet highlights.
  for(let i=0;i<4;i++){
    const x=.15-i*.203, f=1-i*.135
    for(const s of [-1,1]){
      m.hull([[-.19,.013,.025],[-.10,.062,.118],[-.01,.089,.155],[.095,.056,.108],[.15,.014,.052]],
        i%2?0x626d68:0x586965,0x434a47,{offset:[x,.32*s*f,.105*f],sides:16,shine:.59,finish:'shell'})
      m.tube([[x+.06,.333*f*s,.236*f],[x+.097,.395*f*s,.14*f],[x+.05,.406*f*s,.070*f]],
        [.009,.021,.004],0x9a9277,{tip:0x646e64,sides:7})
    }
  }
  // A reinforced nasal ridge over the paired cutters directs the eye toward
  // the bite. Carved channels follow the plate's growth lines.
  for(const side of [-1,1]){
    m.tube([[.47,.16*side,.301],[.59,.18*side,.318],[.73,.145*side,.286],
      [.86,.105*side,.225],[.958,.037*side,.157]],[.015,.053,.051,.039,.008],
      0x718881,{tip:0xc0b192,sides:10,finish:'shell',shine:.65})
    for(let i=0;i<3;i++){
      const x=.39-i*.11
      m.tube([[x,.055*side,.379],[x-.04,.16*side,.342],[x-.046,.244*side,.285]],
        [.002,.011,.003],0xa2a68b,{tip:0x547273,sides:6})
    }
  }
  eyes(m,.46,.38,.205,.083,0xffac45)
  for(const s of [-1,1])m.tube([[.30,.31*s,.29],[.43,.35*s,.29],[.56,.33*s,.23]],[.055,.055,.013],0x4f6060,{tip:0x878e7a})
}
function wisp(m,p,ember=false){
  const b=sin(p), radius=1+.09*b
  const dark=ember?0xa44745:0x438684, light=ember?0xffbe7e:0xb7ead5, heart=ember?0xffe491:0xffbb56
  // Trailing filaments swell at the luminous bell, narrowing into tapered tips.
  for(let k=0;k<5;k++){
    const a=k*TAU/5, path=[],r=[]
    for(let i=0;i<=10;i++){
      const t=i/10
      path.push([.045-t*(.85+.23*cos(a)), (.26*(1-t*.38)*cos(a)+.16*t*sin(p-t*5+a)),
        -.07+.28*sin(a)-.24*t+.15*t*cos(p-t*5+a)])
      r.push((k%2?.039:.052)*(1-t*.87))
    }
    m.tube(path,r,dark,{tip:light,sides:7,shine:.72,glow:.10})
    if(k%2===0)m.orb(path.at(-1),[.027,.028,.028],heart,heart,.5,.48)
  }
  m.orb([.03,0,-.02],[.17,.20,.19],heart,ember?0xc66d48:0x848c61,.65,.42)
  const sections=[[-.07,.26,.25],[.025,.34,.32],[.13,.39,.36],[.31,.34,.32],[.47,.24,.23],[.54,.11,.12],[.565,.01,.025]]
    .map(([x,w,h])=>[x*.95+.065*b,w*radius,h*radius,.075+x*.28])
  m.hull(sections,dark,light,{shine:.78,glow:.21,pattern:(i,a,c)=>{
    const vein=.08+.18*(.5+.5*cos(a*6))
    const lamp=Math.exp(-((i-2.5)**2)*.52)*Math.pow(Math.abs(cos(a-.30)),7)
    return ramp(ramp(c,rgb(light),vein),rgb(heart),.73*lamp)
  }})
  // Scalloped peristome joins the trailing filaments to the lantern bell.
  const collar=[]
  for(let j=0;j<=32;j++){
    const a=TAU*j/32,lip=1+.105*cos(a*8)
    collar.push([-.078+.047*cos(8*a)+.065*b,.307*radius*lip*cos(a),.062+.279*radius*lip*sin(a)])
  }
  for(let i=0;i<8;i++){
    const a=i*TAU/8
    const root=[-.02,.185*cos(a),.04+.175*sin(a)]
    const edge=[-.16,.257*radius*cos(a+.17),.051+.256*radius*sin(a+.17)]
    const end=[-.36,.23*cos(a+.22)+.018*sin(p),.03+.22*sin(a+.22)]
    m.fin(root,[edge,end,[-.21,.164*cos(a-.18),.012+.17*sin(a-.18)]],dark,light,.019)
    m.tube([root,edge,end],[.014,.011,.003],light,{tip:heart,sides:6,glow:.3})
  }
  m.tube(collar,collar.map((_,i)=>.021+.007*cos(i*Math.PI/2)),dark,{tip:light,sides:6,shine:.75,glow:.16})
  for(let k=0;k<7;k++){
    const a=k*TAU/7
    const path=sections.map(([x,w,h,z])=>[x,w*cos(a)*1.008,z+h*sin(a)*1.008])
    m.tube(path,[.012,.014,.017,.018,.014,.009,.003],light,{sides:5,glow:.19})
  }
  for(const s of [-1,1]){
    m.orb([.15,.343*radius*s,.107],[.153,.054,.125],dark,light,.72,.19)
    m.orb([.145,.381*radius*s,.112],[.117,.040,.103],heart,heart,.55,.50)
    m.orb([.163,.408*radius*s,.122],[.062,.025,.058],0xffe8ad,0xffe8ad,.76,.58)
    for(let i=0;i<4;i++)m.orb([.095+i*.062,(.37-i*.01)*radius*s,.19+i*.033],
      [.016,.012,.017],light,light,.68,.35)
  }
}
function eel(m,p){
  const body=[[-1.08,.005,.007],[-.94,.048,.063],[-.69,.088,.10],[-.38,.115,.14],[-.05,.14,.17],[.25,.155,.18],[.50,.177,.19],[.67,.16,.14],[.86,.12,.089],[.94,.025,.035]]
  const smoothBody=body.flatMap((s,i)=>i===body.length-1?[s]:[s,s.map((v,k)=>mix(v,body[i+1][k],.5))])
  m.hull(smoothBody,0x9eb5b4,0xd8ccb0,{pattern:(i,a,c)=>ramp(c,rgb(0xe7e9d8),.35*(sin(a*2+i*1.2)*.5+.5)),shine:.72})
  for(let i=0;i<body.length-2;i++){
    const [x,w,h]=body[i],[xx,ww,hh]=body[i+1]
    m.fin([(x+xx)/2,0,(h+hh)/2],[[x,0,h*.74],[x,0,h+.09],[xx,0,hh+.105],[xx,0,hh*.74]],0xa1b4b7,0xf5e9ce,.035)
  }
  pairedFins(m,.46,.125,-.018,.19,.28,p,0xb4c5c0,0xeaddc3)
  for(const side of [-1,1]){
    const marks=body.slice(1,-1).map(([x,w,h])=>[x,(w+.003)*side,h*.05])
    m.tube(marks,marks.map((_,i)=>.011*(i<2?.6:1)),0xa9b8b3,{tip:0xbeac90,sides:5})
    for(let i=2;i<8;i++)m.orb([body[i][0],body[i][1]*.96*side,body[i][2]*.3],
      [.013,.014,.014],0xd9c2a3,0xe8ddbd,.65)
  }
  eyes(m,.71,.14,.079,.048,0xf1b586)
  for(const s of [-1,1])m.tube([[.89,.078*s,-.013],[.74,.13*s,-.047],[.61,.15*s,-.035]],[.008,.014,.004],0x775b62)
}
function jelly(m,p){
  const pulse=sin(p), widen=1+.11*pulse
  // Radial medusa swimming bell-first; a scalloped skirt leads into six arms.
  const ring=(x,r,z=0)=>[x,r*widen,r*widen*.91,z]
  m.hull([ring(-.12,.36),ring(-.07,.44),ring(.08,.45),ring(.23,.385),ring(.39,.22),ring(.43,.04)],0x4b8a90,0xaee8c8,{
    shine:.85,glow:.14, pattern:(i,a,c)=>ramp(c,rgb(0xacddd0),.34*(cos(a*8)*.5+.5))})
  for(let k=0;k<8;k++){
    const a=TAU*k/8, path=[]
    for(let i=0;i<=9;i++){
      const t=i/9, r=(.33*widen*(1-t*.43)),phase=p-t*5+a
      path.push([-.064-t*(.69+.14*(k%2)),r*cos(a)+sin(phase)*.085*t,r*sin(a)+cos(phase)*.105*t-.14*t])
    }
    m.tube(path,path.map((_,i)=>.034*(1-i/11)),0x8bc6b4,{tip:0x5c8a88,glow:.16,finish:'opal'})
    m.orb([.0,.43*widen*cos(a),.39*widen*sin(a)],[.049,.041,.041],0xe8efbb,0xe8efbb,.7,.29)
  }
  for(let k=0;k<8;k++){
    const angle=k*TAU/8
    m.tube([[-.105,.378*widen*cos(angle),.34*widen*sin(angle)],[.023,.448*widen*cos(angle),.408*widen*sin(angle)],
      [.18,.421*widen*cos(angle),.379*widen*sin(angle)],[.335,.279*widen*cos(angle),.253*widen*sin(angle)],
      [.412,.108*widen*cos(angle),.098*widen*sin(angle)]],[.019,.017,.011,.008,.002],0xbfdfb6,{tip:0x89c4ba,glow:.24,sides:5})
  }
  m.orb([-.12,0,0],[.14,.20,.18],0xf1cd7f,0xe1c886,.8,.45)
}
function maw(m,p,juvenile=false){
  const back=juvenile?0x496c80:0x55546d,belly=juvenile?0x9cbaaa:0x9b8e94
  m.hull([[-.78,.07,.085],[-.55,.26,.30],[-.26,.41,.43],[-.04,.48,.47],[.21,.47,.40],[.42,.34,.30],[.54,.23,.21]],back,belly,{
    pattern:(i,a,c)=>ramp(c,rgb(0x5b4869),.22*(.5+.5*cos(a*5+i))),shine:.66})
  // The dark oral funnel is ringed by a moving crown of heavy brachial arms.
  m.orb([.49,0,-.02],[.115,.26,.235],0x312c42)
  for(let k=0;k<8;k++){
    const a=TAU*k/8, path=[],r=[]
    for(let i=0;i<=7;i++){
      const t=i/7, spread=.28+.21*sin(t*Math.PI)+.10*t*sin(p+a)
      path.push([.31+t*(.56+.10*cos(a)),spread*cos(a)+.055*t*sin(p-3*t+a),
        spread*sin(a)-.13*t+.075*t*cos(p-3*t+a)])
      r.push(.104*(1-t*.94))
    }
    m.tube(path,r,back,{tip:juvenile?0x9cbdb3:0xaf9494,sides:11,finish:'eel'})
    for(const j of [2,4,5]){
      const pad=path[j].map((v,i)=>i?v*.89:v+.026)
      m.orb(pad,[.038,.048,.043],0xc7a89b,0x917d83,.60)
      m.orb(pad.map((v,i)=>i?v*.95:v+.02),[.026,.029,.022],0x604e61)
    }
  }
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const along=-.48+i*.145
      m.tube([[along-.07,.02*s,.32+i*.054],[along-.02,(.21+i*.047)*s,.26+i*.04],
        [along+.02,(.33+i*.049)*s,.07],[along+.05,(.31+i*.050)*s,-.11]],[.012,.032,.036,.009],
        juvenile?0x8babae:0x9e98aa,{tip:belly,sides:7})
    }
  }
  pairedFins(m,-.24,.28,.08,.44,.49,p,back,belly)
  for(const side of [-1,1]){
    m.orb([.07,.44*side,.07],[.145,.060,.073],0xaee5c7,0x68c4b5,.8,.4)
    m.orb([.099,.475*side,.08],[.023,.055,.054],0x37404a)
  }
  for(let i=0;i<4;i++)m.orb([-.47+i*.13,0,.34+i*.038],[.055,.051,.048],0xd8b9a0,0xebcca9,.7,.2)
}
function witness(m,p){
  // A veiled sedentary animal bearing an eroded salt mask, with ribbon fins.
  const hood=[[-.64,.045,.08],[-.44,.26,.27],[-.21,.39,.41],[.09,.42,.45],[.32,.36,.39],[.43,.25,.27]]
  m.hull(hood,0x696868,0x9f9683,{pattern:(i,a,c)=>ramp(c,rgb(0xd5c5a9),.3*(.5+.5*cos(a*7))),shine:.23})
  for(let k=0;k<7;k++){
    const a=TAU*k/7, path=[]
    for(let i=0;i<=8;i++){
      const t=i/8
      path.push([-.12-.74*t,(.32+.09*t)*cos(a)+.065*t*sin(p+a-3*t),
        .34*sin(a)-t*.18+.085*t*cos(p+a-3*t)])
    }
    m.tube(path,path.map((_,i)=>.072*(1-i/9)),0x897f70,{tip:0xb9a888,sides:8,finish:'shell'})
  }
  m.orb([.375,0,.08],[.18,.265,.35],0xdcd2b7,0xb39d82,.48,0,"shell")
  for(const s of [-1,1]){
    m.tube([[.45,.203*s,.28],[.505,.15*s,.249],[.543,.066*s,.211]], [.026,.036,.016],0xc4b68f,{tip:0xe6d6ac})
    m.tube([[.44,.188*s,-.10],[.50,.13*s,-.09],[.537,.083*s,-.05]], [.014,.020,.006],0x9d8f7a)
    m.orb([.529,.098*s,.156],[.038,.070,.030],0x544d52)
    m.orb([.568,.105*s,.169],[.020,.033,.017],0xaadbd3,0xaadbd3,.6,.54)
    barb(m,[.19,.24*s,.31],[.11,.31*s,.56],.066,0xb6a993,0xdfd9b9)
  }
  m.orb([.547,0,-.021],[.024,.024,.047],0x746966)
  pairedFins(m,.025,.34,-.015,.23,.49,p,0x917d78,0xc1a587)
}
function saint(m,p){
  m.hull([[-.85,.05,.085],[-.55,.25,.23],[-.23,.42,.32],[.11,.47,.34],[.42,.39,.27],[.66,.25,.22],[.76,.10,.14]],
    0x655965,0xa6978a,{shine:.27})
  for(let i=0;i<5;i++){
    const x=-.52+i*.208,s=Math.sin((i+1)*Math.PI/6)
    m.orb([x,0,.14],[.20,.20+.22*s,.12+.20*s],0xcbbfa6,0x8e8175,.40,0,"shell")
    for(const side of [-1,1]){
      const path=[[x+.02,.02*side,.31+.12*s],[x+.06,.26*s*side,.27+.10*s],
        [x+.015,(.2+.21*s)*side,.10],[x-.02,(.21+.15*s)*side,-.10]]
      m.tube(path,[.050,.054,.063,.031],0xcbb896,{tip:0xddd1b7,sides:6})
    }
  }
  // A dorsal crown of weathered bone, built around an amber living suture.
  for(const s of [-1,1])for(let i=0;i<3;i++){
    const x=.36-i*.23
    barb(m,[x,.12*s,.35],[x-.12,(.20+i*.018)*s,.61+.07*i],.060,0xc9ad86,0xf1d8aa)
  }
  pairedFins(m,.29,.31,-.11,.32,.45,p,0x84797b,0xb7a993)
  flickTail(m,-.68,0,.24,p,0x877981,0xbab29f)
  eyes(m,.62,.223,.11,.057,0x8cdcc7)
  for(const side of [-1,1]){
    m.tube([[.37,.302*side,.19],[.49,.285*side,.20],[.62,.247*side,.17],[.73,.16*side,.135]],
      [.038,.071,.054,.010],0xdbcab0,{tip:0xc6b78c,sides:7,faceted:true})
    m.tube([[.62,.206*side,-.095],[.70,.158*side,-.107],[.766,.070*side,-.069]],
      [.014,.026,.009],0x9cd5c1,{glow:.25})
  }
  m.orb([.69,0,-.105],[.104,.15,.074],0x69b8ac,0xb0e1bf,.78,.35)
}
function leviathan(m,p){
  const sec=[[-1.15,.036,.058],[-1.03,.085,.091],[-.84,.12,.14],[-.62,.165,.18],[-.37,.215,.235],[-.08,.27,.29],
    [.20,.30,.32],[.48,.32,.34],[.66,.31,.28],[.87,.20,.21],[1.04,.08,.10],[1.1,.02,.06]]
  m.hull(sec,0x385e6c,0x9db8ac,{pattern:(i,a,c)=>ramp(c,rgb(0x263e53),.22*(1+cos(3*a+i*.66))),shine:.52})
  for(let i=2;i<9;i++){
    const [x,w,h]=sec[i]
    for(const s of [-1,1]){
      const path=[[x+.035,0,h*1.01],[x+.01,w*.72*s,h*.78],[x-.055,w*1.015*s,h*.09],[x-.13,w*.80*s,-h*.54]]
      m.tube(path,[.017,.041,.045,.014],0x7c9c98,{tip:0xb1b4a0,sides:9,finish:'shell'})
    }
    barb(m,[x,0,h*.95],[x-.10,0,h+.105],.045,0x5c7982,0xb1c4b4)
  }
  pairedFins(m,.30,.24,-.045,.47,.51,p,0x497e86,0xa6c6b0)
  pairedFins(m,-.56,.10,-.07,.21,.30,p+.9,0x527985,0xa0b3a5)
  for(const s of [-1,1]){
    for(let i=0;i<3;i++)m.orb([.78-i*.119,(.247+i*.029)*s,.13+i*.029],
      [.045-i*.003,.032,.043],0xf4da9c,0xc3dfb8,.67,.5)
    m.tube([[1.025,.09*s,-.009],[.89,.18*s,-.051],[.7,.28*s,-.080]],[.014,.029,.009],0x223940)
  }
  for(const s of [-1,1]){
    m.tube([[.45,.20*s,.255],[.62,.25*s,.247],[.81,.212*s,.178],[1.02,.087*s,.083]],
      [.026,.062,.047,.009],0x91aaa1,{tip:0xd1c6a7,sides:7,faceted:true})
    // Sensory barbels stream freely under the Leviathan's bone prow.
    const path=[]
    for(let i=0;i<=7;i++){
      const t=i/7
      path.push([.73-.50*t,(.21+.22*Math.sin(t*Math.PI))*s+.04*t*sin(p-t*4),-.095-.28*t+.055*t*cos(p-t*4)])
    }
    m.tube(path,path.map((_,i)=>.034*(1-i/8)),0x80b5ae,{tip:0xc8c79d,shine:.58})
  }
  flickTail(m,-1.04,.015,.30,p,0x557d80,0xacc5ae)
}
const definitions = {
  'wisp':{model:wisp,wave:.035,rate:3.5},
  'ember-wisp':{model:(m,p)=>wisp(m,p,true),wave:.055,rate:4.2},
  'gutfin':{model:gutfin,wave:.22,rate:3.1},
  'shardback':{model:shardback,wave:.036,rate:2.8},
  'chain-eater':{model:eater,wave:.22,rate:3.2},
  'white-eel':{model:eel,wave:.32,rate:5.0},
  'bell-jellies':{model:jelly,wave:.045,rate:4.2},
  'salt-witness':{model:witness,wave:.04,rate:3.1},
  'mawspawn':{model:maw,wave:.08,rate:2.6},
  'ossuary-saint':{model:saint,wave:.080,rate:3.0},
  'hollow-leviathan':{model:leviathan,wave:.27,rate:4.1},
  'brood':{model:(m,p)=>maw(m,p,true),wave:.17,rate:3.8}
}
export const species = Object.keys(definitions)
export function sculpt(id,phase) {
  const {model,wave,rate}=definitions[id]
  const skins={wisp:'opal','ember-wisp':'opal','bell-jellies':'opal',gutfin:'scales',
    'white-eel':'eel',shardback:'shell','chain-eater':'hide','hollow-leviathan':'scales',
    mawspawn:'hide',brood:'hide','salt-witness':'shell','ossuary-saint':'shell'}
  const m=new Sculpture(skins[id])
  model(m,phase)
  for(const mesh of m.meshes) for(const point of mesh.points){
    const [x,y,z]=point
    // Gutfin's fork is a caudal fan on a flexible peduncle. Carry the blades
    // through the stroke together so opposite lobes never fold into one ray.
    const spineX=id==='gutfin'?max(x,-.80):x
    const tail=min(1.4,max(.02,(.58-spineX)/1.50))
    const amplitude=wave*tail*tail
    const offset=amplitude*sin(phase+spineX*rate)
    const slope=wave*(-2*tail/1.50*sin(phase+spineX*rate)+tail*tail*rate*cos(phase+spineX*rate))
    // Rotate each cross-section around its moving spine, keeping rings, eyes,
    // paired fins and stripes attached through the entire stroke.
    const angle=Math.atan(slope), c=cos(angle),s=sin(angle)
    point[0]=x-y*s
    point[1]=offset+y*c
    point[2]=z+amplitude*.13*cos(phase+spineX*rate-.4)
  }
  return m.meshes
}
