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
  constructor(){ this.meshes=[] }
  grid(rows,sides,vertex,color,faceted=false,shine=.3,glow=0) {
    const points=[], colors=[], faces=[]
    for(let i=0;i<rows;i++) for(let j=0;j<sides;j++){
      const a=TAU*j/sides
      points.push(vertex(i,j,a)); colors.push(typeof color==='function' ? color(i,j,a) : rgb(color))
    }
    for(let i=0;i<rows-1;i++) for(let j=0;j<sides;j++){
      const a=i*sides+j,b=i*sides+(j+1)%sides,c=a+sides,d=b+sides
      faces.push([a,c,b],[b,c,d])
    }
    this.meshes.push({points,colors,faces,faceted,shine,glow})
  }
  // Each section is [x, lateral radius, vertical radius, centre z].
  hull(sections,back,belly,{sides=18,faceted=false,pattern,shine=.38,glow=0,offset=[0,0,0]}={}) {
    this.grid(sections.length,sides,(i,j,a)=>{
      const [x,w,h,z=0] = sections[i]
      return [x+offset[0],w*cos(a)+offset[1],z+h*sin(a)+offset[2]]
    },(i,j,a)=>{
      const base=ramp(rgb(belly),rgb(back),min(1,max(0,sin(a)*.75+.64)))
      return pattern ? pattern(i,a,base) : base
    },faceted,shine,glow)
  }
  orb(center,radii,back,belly=back,shine=.45,glow=0) {
    const sections=Array.from({length:10},(_,i)=>{
      const a=Math.PI*i/9
      return [-radii[0]*cos(a),radii[1]*sin(a),radii[2]*sin(a),0]
    })
    this.hull(sections,back,belly,{offset:center,sides:14,shine,glow})
  }
  // Tubes have a closed cross-section, including the broad root of each tooth.
  tube(path,radii,color,{sides=7,tip=color,faceted=false,shine=.3,glow=0}={}) {
    const axes=path.map((p,i)=>{
      const tangent=unit(sub(path[min(path.length-1,i+1)],path[max(0,i-1)]))
      const side=unit(cross(tangent,Math.abs(tangent[2])<.85?[0,0,1]:[0,1,0]))
      return [side,cross(tangent,side)]
    })
    this.grid(path.length,sides,(i,j,a)=>path[i].map((p,k)=>p+radii[i]*(cos(a)*axes[i][0][k]+sin(a)*axes[i][1][k])),
      i=>ramp(rgb(color),rgb(tip),i/(path.length-1)),faceted,shine,glow)
  }
  // Fluted membrane with a raised root and opaque sculpted leading edge.
  fin(root,outline,color,edge,thickness=.045) {
    const points=[root,...outline,root.map((n,i)=>n+(i===2?-thickness:0))]
    const colors=[rgb(color),...outline.map((_,i)=>ramp(rgb(color),rgb(edge),i%2?.88:.5)),rgb(color)]
    const faces=[]
    for(let i=0;i<outline.length;i++){
      const a=i+1,b=(i+1)%outline.length+1
      faces.push([0,a,b],[points.length-1,b,a])
    }
    this.meshes.push({points,colors,faces,faceted:true,shine:.46,glow:0})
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
    m.fin([x-.05,y(.20),z+.035],[[x+.09,y(0),z+.055],[x+.04,y(.4),z+.02+flap*.3],
      [x-length*.48,y(1),z-.08+flap],[x-length*.74,y(.73),z-.15+flap*.78],
      [x-length,y(.56),z-.20+flap*.6],[x-.24,y(0),z-.08]],col,edge)
    for(const fraction of [.46,.77]) m.tube([[x,y(.04),z+.065],[x-length*fraction,y(fraction),z-.06+flap*fraction]],
      [.016,.005],edge,{sides:4})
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
    [.45,.29,.37],[.64,.21,.23],[.83,.075,.08],[.85,.01,.02]],0x427b74,0xb4bc91,{
    pattern:(i,a,c)=>i%2===0&&sin(a)>.03?ramp(c,rgb(0x2b5858),.38):c})
  flickTail(m,-.80,.01,.37,phase,0x438f88,0xb7d9ad)
  for(let i=0;i<5;i++){
    const x=.26-i*.15,h=.65-i*.034+.06*sin(phase+i*.28)
    m.fin([x-.045,0,.31],[[x+.075,0,.32],[x+.07,0,h-.07],[x-.042,0,h],[x-.07,0,.44],
      [x-.19,0,.33],[x-.15,.04,.27]],0x3d7776,0xcab978)
  }
  pairedFins(m,.39,.23,-.055,.41,.46,phase,0x4b9995,0xdab773)
  for(const side of [-1,1]){
    for(let i=0;i<3;i++)gill(m,.37-i*.09,.29,-.015,.15,side,0xb3c8a0)
    m.tube([[.78,.095*side,-.01],[.65,.21*side,-.044],[.52,.255*side,-.025]], [.014,.021,.006],0x263b37)
    for(let i=0;i<4;i++)m.orb([.13-i*.17,(.34-i*.043)*side,.075],[.025,.012,.021],0xe2c17e,0xe2c17e,.55,.12)
  }
  for(const s of [-1,1]){
    // A broken lateral line and copper operculum stay legible in silhouette.
    const flanks=[[.40,.303,.04],[.21,.333,.075],[.0,.31,.053],[-.22,.267,.037],[-.43,.20,.028],[-.65,.10,.022]]
    m.tube(flanks.map(([x,y,z])=>[x,(y+.012)*s,z]),[.015,.024,.015,.019,.012,.003],0xb2d4ae,{tip:0xdbb875,sides:5})
    m.tube([[.48,.225*s,.22],[.40,.296*s,.13],[.35,.314*s,-.04],[.41,.25*s,-.16]],
      [.007,.022,.026,.004],0xedd39a,{tip:0x87a88e,sides:5})
  }
  eyes(m,.55,.228,.11,.081)
}
function shardback(m,p){
  m.hull([[-.82,.045,.065],[-.65,.26,.15],[-.39,.39,.25],[-.04,.43,.28],[.35,.35,.23],[.65,.24,.18],[.84,.12,.1],[.88,.01,.02]],0x706983,0xb2927e)
  for(let i=0;i<4;i++){
    const x=.36-i*.285
    m.orb([x,0,.17],[.235,.405-.025*Math.abs(i-1),.21],i%2?0x8a82a4:0x8f98a7,0x574f68,.5)
    for(const s of [-1,1]){
      const h=.46+(i===1?.17:0)
      barb(m,[x,.17*s,.26],[x-.12,(.27+.04*(i%2))*s,h],.16,0x696781,0xd6c8e0)
      barb(m,[x-.04,.34*s,.08],[x-.245,.46*s,.20],.085,0x626470,0xc0b9ce)
    }
  }
  // Undershell flipper pairs paddle on opposite phases.
  for(const [x,lag] of [[.43,0],[-.48,Math.PI]])pairedFins(m,x,.21,-.085,.31,.34,p+lag,0x76738b,0xc8a792)
  m.tube([[-.63,0,0],[-.9,.05*sin(p),-.03],[-1.02,.09*sin(p),.03]],[.12,.065,.015],0x777284)
  eyes(m,.68,.20,.105,.055,0xffc76e)
}
function eater(m,p){
  const gape=.15+.13*sin(p)
  m.hull([[-.91,.08,.10],[-.7,.17,.19],[-.46,.26,.29],[-.22,.34,.35],[.06,.40,.39],
    [.29,.425,.33,.075],[.51,.38,.21,.17],[.7,.27,.14,.18],[.83,.13,.075,.20],[.86,.025,.03,.21]],0x884e48,0xc18968)
  m.hull([[.0,.22,.12,-.16],[.27,.34,.13,-.15-gape*.17],[.53,.33,.11,-.13-gape*.58],[.73,.24,.08,-.085-gape],[.87,.075,.04,-.03-gape*1.12]],0x88574f,0xd8aa83)
  m.orb([.46,0,-.025],[.17,.325,.112],0x321f2a)
  for(const s of [-1,1]){
    for(let i=0;i<5;i++){
      const x=.34+i*.104,y=(.36-.04*i)*s
      barb(m,[x,y,.01+i*.012],[x-.02,y*.97,-.105+i*.008],.037,0xc4ab87,0xffe2b7)
      const jawZ=-.115+.012*i-gape*(.33+.16*i)
      barb(m,[x+.05,y*.93,jawZ],[x+.063,y*.93,jawZ+.095],.039,0xc4ab87,0xf4d9aa)
    }
    for(let i=0;i<3;i++){
      const x=.01-i*.22
      barb(m,[x,.31*s,.22],[x-.24,.40*s,.42-i*.025],.125,0x744c4b,0xc2a291)
    }
    gill(m,.14,.395,.02,.18,s,0x432c37)
  }
  flickTail(m,-.87,0,.29,p,0x713f43,0xc79678)
  pairedFins(m,-.06,.28,-.10,.39,.35,p,0x975f55,0xd0a183)
  for(const s of [-1,1]){
    // A heavy, chain-scarred upper jaw recalls a worn pair of iron cutters.
    m.tube([[.22,.354*s,.235],[.43,.345*s,.285],[.57,.29*s,.27],[.73,.21*s,.225]],
      [.052,.090,.073,.020],0xa77866,{tip:0xc39d76,sides:7,faceted:true})
    for(let i=0;i<3;i++)m.tube([[.04-i*.20,.29*s,.268],[.00-i*.20,.353*s,.16],
      [-.04-i*.20,.362*s,.087]],[.011,.030,.005],0xe0b794,{tip:0x946b5a})
    m.orb([.72,.172*s,.24],[.038,.033,.030],0x3a2c32)
  }
  eyes(m,.43,.372,.204,.085,0xffa443)
  for(const s of [-1,1])m.tube([[.30,.31*s,.29],[.43,.35*s,.29],[.56,.33*s,.23]],[.055,.055,.013],0x884f46,{tip:0xc39477})
}
function wisp(m,p,ember=false){
  const b=sin(p), radius=1+.09*b
  const dark=ember?0xa44745:0x4e9999, light=ember?0xffbe7e:0xb5f2df, heart=ember?0xffe491:0xffbb56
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
  m.orb([.03,0,-.02],[.23,.26,.25],heart,0xda7a46,.65,.48)
  const sections=[[-.07,.26,.25],[.025,.34,.32],[.13,.39,.36],[.31,.34,.32],[.47,.24,.23],[.54,.11,.12],[.565,.01,.025]]
    .map(([x,w,h])=>[x*.95+.065*b,w*radius,h*radius,.075+x*.28])
  m.hull(sections,dark,light,{shine:.87,glow:.18,pattern:(i,a,c)=>ramp(c,rgb(light),.1+.25*(.5+.5*cos(a*6)))})
  for(let k=0;k<7;k++){
    const a=k*TAU/7
    const path=sections.map(([x,w,h,z])=>[x,w*cos(a)*1.008,z+h*sin(a)*1.008])
    m.tube(path,[.012,.014,.017,.018,.014,.009,.003],light,{sides:5,glow:.19})
  }
  for(const s of [-1,1]){
    m.orb([.13,.343*radius*s,.107],[.153,.068,.148],dark,light,.83,.22)
    m.orb([.13,.387*radius*s,.112],[.105,.050,.110],heart,heart,.55,.50)
    m.orb([.16,.423*radius*s,.139],[.039,.024,.040],0xffe8ad,0xffe8ad,.76,.58)
    for(let i=0;i<4;i++)m.orb([.095+i*.062,(.37-i*.01)*radius*s,.19+i*.033],
      [.016,.012,.017],light,light,.68,.35)
  }
}
function eel(m,p){
  const body=[[-1.08,.005,.007],[-.94,.048,.063],[-.69,.088,.10],[-.38,.115,.14],[-.05,.14,.17],[.25,.155,.18],[.50,.177,.19],[.67,.16,.14],[.86,.12,.089],[.94,.025,.035]]
  const smoothBody=body.flatMap((s,i)=>i===body.length-1?[s]:[s,s.map((v,k)=>mix(v,body[i+1][k],.5))])
  m.hull(smoothBody,0xb9c9c4,0xf1d5aa,{pattern:(i,a,c)=>ramp(c,rgb(0xe7e9d8),.35*(sin(a*2+i*1.2)*.5+.5)),shine:.72})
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
    m.tube(path,path.map((_,i)=>.034*(1-i/11)),0x9ddac3,{tip:0x7cb3a8,glow:.16})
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
  const back=juvenile?0x577b93:0x7e658e,belly=juvenile?0xb4d7c0:0xc6a5ae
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
    m.tube(path,r,back,{tip:juvenile?0xb7d1b4:0xd1a8ae,sides:9})
    for(const j of [2,4])m.orb(path[j].map((v,i)=>i?v*.90:v+.026),[.037,.046,.041],0xdfb1b1,0xbf8e99,.4)
  }
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const along=-.48+i*.145
      m.tube([[along-.07,.02*s,.32+i*.054],[along-.02,(.21+i*.047)*s,.26+i*.04],
        [along+.02,(.33+i*.049)*s,.07],[along+.05,(.31+i*.050)*s,-.11]],[.012,.032,.036,.009],
        juvenile?0x8fabb6:0xb296ac,{tip:belly,sides:7})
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
  m.hull(hood,0x806c6a,0xb09583,{pattern:(i,a,c)=>ramp(c,rgb(0xd5c5a9),.3*(.5+.5*cos(a*7))),shine:.23})
  for(let k=0;k<7;k++){
    const a=TAU*k/7, path=[]
    for(let i=0;i<=8;i++){
      const t=i/8
      path.push([-.12-.74*t,(.32+.09*t)*cos(a)+.065*t*sin(p+a-3*t),
        .34*sin(a)-t*.18+.085*t*cos(p+a-3*t)])
    }
    m.tube(path,path.map((_,i)=>.072*(1-i/9)),0x9c8477,{tip:0xc9ad85,sides:6})
  }
  m.orb([.375,0,.08],[.18,.265,.35],0xdcd2b7,0xb39d82,.48)
  for(const s of [-1,1]){
    m.tube([[.45,.203*s,.28],[.505,.15*s,.249],[.543,.066*s,.211]], [.026,.036,.016],0xc4b68f,{tip:0xe6d6ac})
    m.tube([[.44,.188*s,-.10],[.50,.13*s,-.09],[.537,.083*s,-.05]], [.014,.020,.006],0x9d8f7a)
    m.orb([.529,.098*s,.156],[.038,.070,.030],0x544d52)
    m.orb([.542,.101*s,.159],[.025,.025,.015],0xaadbd3,0xaadbd3,.6,.54)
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
    m.orb([x,0,.14],[.20,.20+.22*s,.12+.20*s],0xcbbfa6,0x8e8175,.40)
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
      m.tube(path,[.017,.041,.045,.014],0x98b7ad,{tip:0xc8c9ad,sides:7})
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
  const m=new Sculpture()
  model(m,phase)
  for(const mesh of m.meshes) for(const point of mesh.points){
    const [x,y,z]=point,tail=min(1.4,max(.02,(.58-x)/1.50))
    const amplitude=wave*tail*tail
    const offset=amplitude*sin(phase+x*rate)
    const slope=wave*(-2*tail/1.50*sin(phase+x*rate)+tail*tail*rate*cos(phase+x*rate))
    // Rotate each cross-section around its moving spine, keeping rings, eyes,
    // paired fins and stripes attached through the entire stroke.
    const angle=Math.atan(slope), c=cos(angle),s=sin(angle)
    point[0]=x-y*s
    point[1]=offset+y*c
    point[2]=z+amplitude*.13*cos(phase+x*rate-.4)
  }
  return m.meshes
}
